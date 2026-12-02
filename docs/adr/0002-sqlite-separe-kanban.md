# ADR 0002 : base SQLite dédiée au kanban

- Statut : accepté
- Date : 2026-11-25
- Portée : brique B1, pont Fastify, schéma de persistance
- Complète : `docs/trd.md` section 2.3

## Contexte

OpenCode ne porte pas d'état de carte : son schéma décrit des sessions, des messages et des todos, pas des unités de travail transférables entre états avec un historique de transition. Le kanban doit pourtant conserver quatre informations que la base OpenCode n'a pas : l'état d'une carte, sa priorité, l'agent et le skill assignés, et la trace horodatée de chaque changement d'état.

Le PRD impose par ailleurs une contrainte non négociable : aucune écriture dans `opencode.db`. Toute persistance du projet doit donc trouver un autre support.

## Décision

Un fichier SQLite dédié : `agentic-os-replica\data\kanban.db`, créé et migré par le pont au démarrage, sans aucune dépendance à `opencode.db`.

Deux tables seulement, conformes au TRD section 2.3 :

- `carte` : identifiant, titre, description, état, priorité, agent, skill, budget de jetons, `session_id` de rattachement, position, deux horodatages ;
- `transition` : identifiant auto-incrémenté, carte liée en clé étrangère avec `ON DELETE CASCADE`, état de départ, état d'arrivée, acteur (`humain` ou `agent`), motif, horodatage.

Les contraintes de validité sont dans le schéma, pas seulement dans le code : `etat` et `priorite` sont des `CHECK` sur des listes fermées, le titre est contraint entre 3 et 200 caractères, le budget de jetons doit être strictement positif s'il est présent. Les index `idx_carte_etat` et `idx_transition_carte` portent l'affichage par colonne et la lecture d'historique.

Le graphe de transitions vit dans le code, aligné sur le patron de `tickets/src/store.js` :

```js
export const NEXT = {
  backlog: ["running"],
  running: ["review", "backlog"],
  review: ["done", "running"],
  done: ["backlog"],
};
export const canTransition = (from, to) => Boolean(NEXT[from]?.includes(to));
```

Une transition non listée renvoie 409 `transition_refusee`, avec l'état de départ, l'état demandé et la liste des cibles autorisées. L'état final est relu après écriture, dans la même transaction que l'insertion de la ligne `transition`.

## Alternatives rejetées

### Réutiliser la base existante, `opencode.db`

Rejeté par la contrainte de l'ADR 0001 : ouvrir en écriture un fichier de 2,89 Go tenu par un autre processus pour y loger quelques dizaines de cartes expose l'historique à une corruption pour un gain nul. La migration du schéma d'OpenCode effacerait de toute façon les tables ajoutées.

### Index JSON, sur le patron de `tickets/src/store.js`

Le module `tickets/src/store.js` fonctionne bien pour son usage : un tableau sérialisé dans `data\tickets.json`, réécrit en entier à chaque modification via `writeFile` puis `rename`, avec un verrou en mémoire (`let queue = Promise.resolve()`) qui sérialise les écritures d'un même processus.

Rejeté pour trois raisons mesurables sur le kanban :

1. Le verrou est un verrou de processus. Le pont répond aux requêtes humaines et aux appels d'agents par le même endpoint ; deux instances du pont, ou un script de test lancé en parallèle, écrivent sans coordination et la dernière réécriture gagne en silence.
2. La réécriture complète du tableau à chaque déplacement de carte perd l'historique des transitions, à moins d'ajouter une seconde structure, ce qui revient à réimplémenter une table.
3. Les contraintes du schéma (liste fermée d'états, longueur de titre, budget positif) devraient être réécrites à la main dans le code, sans garantie au niveau du stockage.

SQLite apporte ces trois points par le schéma et par le verrou de fichier, sans code supplémentaire.

### Une table par état, ou une colonne d'ordre sans table d'historique

Rejeté : sans table `transition`, l'exigence US-1.3 du PRD (historique horodaté avec état précédent et suivant) ne peut pas être satisfaite, et le motif de refus d'une transition ne serait pas conservé.

## Conséquences

Deux sources de données coexistent donc dans le pont :

| Source           | Mode             | Contenu                        | Écriture        |
| ---------------- | ---------------- | ------------------------------ | --------------- |
| `opencode.db`    | `readonly`       | sessions, coûts, agents, todos | jamais          |
| `data\kanban.db` | lecture-écriture | cartes, transitions            | pont uniquement |

La conséquence assumée est qu'aucune transaction ne peut couvrir les deux bases. Un déplacement de carte et l'affichage du coût de la session liée sont deux lectures distinctes, à deux instants distincts. L'écran ne prétend donc jamais que les deux chiffres sont synchrones : l'horodatage de l'instantané OpenCode est affiché à côté des chiffres de consommation, et l'horodatage de dernière modification est affiché sur chaque carte.

Autres conséquences :

- Une sauvegarde du projet doit inclure `data\kanban.db` et `opencode.db` séparément, sans ordre imposé.
- Supprimer une carte supprime son historique par `ON DELETE CASCADE` : la trace disparaît avec la carte, ce qui est le comportement voulu pour une carte créée par erreur, mais interdit de présenter la table `transition` comme un journal d'audit complet.
- Le pont crée le fichier au premier démarrage si `data\` est absent, donc le dossier doit être accessible en écriture par l'utilisateur qui lance `node src\server.js`.

## Preuve

- Schéma créé par `CREATE TABLE IF NOT EXISTS` au démarrage, vérifiable par `sqlite3 data\kanban.db ".schema"` ou par une requête sur `sqlite_master`.
- Test d'intégration : créer une carte, tenter les 16 couples d'états, vérifier que seules les 5 transitions de `NEXT` passent et que les 11 autres renvoient 409 avec les cibles autorisées (US-1.2).
- Test d'intégration : après trois déplacements, `/api/cartes/:id/historique` renvoie trois lignes horodatées avec `de` et `vers` (US-1.3).
- Empreinte de `opencode.db` inchangée après ces écritures, ce qui rattache la preuve à l'ADR 0001.
