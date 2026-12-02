# ADR 0001 : lire la base OpenCode en lecture seule, ne jamais y écrire

- Statut : accepté
- Date : 2026-11-25
- Portée : pont Fastify, tous les écrans, tous les tests d'intégration
- Complète : `docs/trd.md` sections 2.1, 2.2 et 6

## Contexte

OpenCode stocke l'historique réel dans `C:\Users\sidi\.local\share\opencode\opencode.db`, un fichier SQLite de 2 890 948 608 octets accompagné d'un journal WAL d'environ 17 Mo. Ce fichier contient 941 sessions, 67,1637 $ de coût cumulé, la ventilation par agent et par modèle, et un historique qui n'est pas reconstructible : aucune sauvegarde antérieure n'est garantie.

Le projet a besoin de trois choses de cette base : l'état des agents, la liste des sessions et la consommation en jetons. Aucune de ces trois lectures ne demande d'écriture. Le kanban, lui, a besoin d'un état de carte modifiable, mais cet état n'existe pas dans le schéma d'OpenCode.

## Décision

La base OpenCode est ouverte exclusivement en lecture seule, avec le pilote `better-sqlite3` déjà présent dans `socle` :

```js
// ponytail: readonly strict, aucun pragma d'écriture, upgrade si un besoin d'agrégat pré-calculé apparaît
new Database(dbPath, { readonly: true, fileMustExist: true });
```

Trois règles en découlent :

1. Aucune requête d'écriture (`INSERT`, `UPDATE`, `DELETE`, `CREATE`, `PRAGMA` mutateur) n'apparaît dans le code du pont, même derrière un drapeau de configuration.
2. Aucune donnée du projet n'est stockée dans `opencode.db`, y compris les marqueurs d'état des cartes. Ce que le kanban doit persister vit dans `data\kanban.db` (voir ADR 0002).
3. Chaque exécution de la suite de tests compare l'empreinte SHA-256 du fichier avant et après. Un écart non nul fait échouer la suite, quelle que soit la cause.

Le mode WAL peut refuser une ouverture en lecture seule lorsque le fichier `-shm` n'est pas accessible. Dans ce cas seulement, le pont ouvre un instantané produit par `VACUUM INTO` vers `%TEMP%\opencode-snapshot.db`, rafraîchi au plus toutes les 5 minutes, et l'interface affiche l'âge de cet instantané.

## Alternatives rejetées

### Écrire un marqueur d'état dans la base OpenCode

Consisterait à ajouter une table ou une colonne pour porter l'état des cartes et le lien vers une session. Rejeté pour trois raisons factuelles. L'ouverture en lecture seule deviendrait une ouverture en écriture, donc le risque de corruption d'un fichier de 2,89 Go revient. Les écritures concurrentes avec OpenCode en cours d'exécution passeraient par le même WAL sans coordination de schéma. Et toute évolution du schéma d'OpenCode invaliderait la table ajoutée, sans moyen de la migrer proprement. Le gain attendu, éviter un second fichier, ne compense pas ce risque.

### Base Postgres locale

Consisterait à recopier les agrégats dans une instance Postgres et à interroger celle-ci. Rejeté : dépendance d'installation et de service pour un seul utilisateur sur un seul poste, alors que SQLite est déjà le moteur de toutes les autres briques du workspace. Le volume en jeu reste inférieur à mille lignes de sessions agrégées.

### Écrire dans une copie de la base

Consisterait à copier `opencode.db` et à écrire dans la copie. Rejeté : la copie de 2,89 Go serait périmée dès la première écriture d'OpenCode, la fraîcheur deviendrait un problème permanent, et la détection de péremption demanderait la même empreinte que la solution retenue, pour un coût disque sans bénéfice.

## Conséquences

Positives :

- Le risque d'altérer l'historique est ramené à zéro par construction, non par discipline.
- L'empreinte SHA-256 donne une preuve vérifiable à chaque exécution de test, et non une intention.
- Le pont peut être lancé pendant qu'OpenCode travaille, sans verrou gênant côté écriture.

Négatives :

- Deux sources de données coexistent, donc l'écran kanban et l'écran consommation ne peuvent pas partager une transaction. Assumé, détaillé dans l'ADR 0002.
- Un marqueur d'état de carte ne peut pas vivre dans la ligne de session : le lien carte vers session est une référence souple (`session_id` texte), non une clé étrangère.
- L'ouverture WAL en lecture seule peut échouer selon les droits sur `-shm`, d'où le repli sur instantané et le retard affiché explicitement.

## Preuve

Test d'intégration de la suite `npm test`, niveau intégration :

1. calcul de `Get-FileHash opencode.db -Algorithm SHA256` avant la suite ;
2. exécution de toutes les lectures du pont, y compris `/api/conso` et `/api/agents` ;
3. calcul de la même empreinte après la suite ;
4. comparaison stricte des deux valeurs, différence non nulle égale échec.

Le même contrôle est exigé au jalon J5 par `wf_gate_record`, avec la valeur d'empreinte consignée. Le KPI « écritures constatées dans opencode.db » du PRD section 7 vaut 0 et se mesure par ce test, pas par déclaration.
