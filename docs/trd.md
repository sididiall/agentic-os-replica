# TRD — Réplique AGENT.OS sur OpenCode

Version 1.0, 2026-11-25. Projet : `agentic-os-replica`. Complète `docs/prd.md`.

## 1. Principe directeur

Le runtime reste OpenCode. On n'ajoute ni agent, ni orchestrateur, ni clé API. On ajoute une couche de lecture et une couche de décision :

1. un pont HTTP local qui lit les sources d'OpenCode sans jamais écrire ;
2. une base SQLite séparée pour ce qu'OpenCode ne porte pas, c'est-à-dire le kanban ;
3. une interface HTML unique, autonome, servie par le pont.

Toute fonctionnalité qui exigerait d'écrire dans `opencode.db` est refusée par conception.

## 2. Sources de données

### 2.1 Base OpenCode, lecture seule

Chemin : `C:\Users\sidi\.local\share\opencode\opencode.db` (2 890 948 608 octets, plus un journal WAL de 17 Mo).

Tables et colonnes réellement utilisées, vérifiées sur le schéma :

| Table        | Colonnes lues                                                                                                                                                                                                              | Usage                                            |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `session`    | `id`, `parent_id`, `slug`, `title`, `directory`, `agent`, `model`, `cost`, `tokens_input`, `tokens_output`, `tokens_reasoning`, `tokens_cache_read`, `tokens_cache_write`, `time_created`, `time_updated`, `time_archived` | liste des sessions, coûts, ventilation           |
| `session_v2` | mêmes colonnes, plus `fork_session_id`, `time_busy`, `time_idle`, `idle_outcome`, `metadata`                                                                                                                               | état des sessions récentes, activité             |
| `todo`       | `session_id`, `content`, `status`, `priority`, `position`, `time_created`, `time_updated`                                                                                                                                  | activités d'une session, colonne de rattachement |
| `project`    | `id`, `directory`                                                                                                                                                                                                          | regroupement                                     |

Formats constatés, à respecter dans le parsing :

- `model` est un JSON texte : `{"id":"deepseek-v4-flash-vision-exp","providerID":"deepseek","variant":null}`. Le pont le désérialise, il ne fait jamais de recherche de sous-chaîne.
- `agent` est une chaîne simple, parfois nulle.
- `cost` est un réel en dollars, `tokens_*` sont des entiers.

Tables interdites à l'analyse : `part` (173 239 lignes) et `message` (44 687). Elles ne sont jamais parcourues, sous aucun prétexte. Toute statistique se calcule par agrégat sur `session` et `session_v2`.

### 2.2 Ouverture

```js
// ponytail: readonly strict, aucun pragma d'écriture, upgrade si un besoin d'agrégat pré-calculé apparaît
new Database(dbPath, { readonly: true, fileMustExist: true });
```

Le mode WAL peut refuser une ouverture en lecture seule si le fichier `-shm` n'est pas accessible. Parade prévue, testée en test d'intégration : repli sur un instantané (`VACUUM INTO` vers `%TEMP%\opencode-snapshot.db`) rafraîchi au plus toutes les 5 minutes, avec mention explicite dans l'interface que les chiffres ont jusqu'à 5 minutes de retard.

Contrôle d'intégrité : empreinte SHA-256 de `opencode.db` calculée au démarrage du pont et comparée en fin de session de test. Écart non nul égale échec de test.

### 2.3 Base du kanban

Fichier dédié : `agentic-os-replica/data/kanban.db`, créé et migré par le pont. Aucune dépendance à `opencode.db`.

```sql
CREATE TABLE IF NOT EXISTS carte (
  id            TEXT PRIMARY KEY,
  titre         TEXT NOT NULL CHECK (length(titre) BETWEEN 3 AND 200),
  description   TEXT NOT NULL DEFAULT '',
  etat          TEXT NOT NULL CHECK (etat IN ('backlog','running','review','done')),
  priorite      TEXT NOT NULL CHECK (priorite IN ('low','normal','high','urgent')),
  agent         TEXT,
  skill         TEXT,
  budget_tokens INTEGER CHECK (budget_tokens IS NULL OR budget_tokens > 0),
  session_id    TEXT,
  position      INTEGER NOT NULL DEFAULT 0,
  cree_le       TEXT NOT NULL,
  maj_le        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transition (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  carte_id  TEXT NOT NULL REFERENCES carte(id) ON DELETE CASCADE,
  de        TEXT NOT NULL,
  vers      TEXT NOT NULL,
  acteur    TEXT NOT NULL CHECK (acteur IN ('humain','agent')),
  motif     TEXT,
  horodate  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_carte_etat ON carte(etat, position);
CREATE INDEX IF NOT EXISTS idx_transition_carte ON transition(carte_id, horodate);
```

Graphe de transitions autorisées, aligné sur le patron de `tickets/src/store.js` :

```js
export const NEXT = {
  backlog: ["running"],
  running: ["review", "backlog"],
  review: ["done", "running"],
  done: ["backlog"],
};
export const canTransition = (from, to) => Boolean(NEXT[from]?.includes(to));
```

Toute transition non listée renvoie 409 `transition_refusee` avec `de`, `vers` et la liste des cibles autorisées.

## 3. Contrat HTTP

Base : `http://127.0.0.1:7799`. Écoute strictement sur la boucle locale.

| Méthode | Route                          | Rôle                                                 | Écrit       |
| ------- | ------------------------------ | ---------------------------------------------------- | ----------- |
| GET     | `/health`                      | état du pont, âge de l'instantané, chemins résolus   | non         |
| GET     | `/api/agents`                  | agents connus, sessions, coût cumulé                 | non         |
| GET     | `/api/sessions?agent=&limite=` | sessions récentes, triées par `time_updated`         | non         |
| GET     | `/api/sessions/:id`            | détail d'une session                                 | non         |
| GET     | `/api/conso?depuis=&jusqu=`    | coût par agent, par modèle, par jour, tokens séparés | non         |
| GET     | `/api/cartes`                  | kanban complet, groupé par état                      | non         |
| POST    | `/api/cartes`                  | créer une carte                                      | oui, kanban |
| PATCH   | `/api/cartes/:id`              | modifier titre, description, priorité, assignation   | oui, kanban |
| POST    | `/api/cartes/:id/transition`   | déplacer une carte                                   | oui, kanban |
| GET     | `/api/cartes/:id/historique`   | transitions horodatées                               | non         |

Contrat complet dans `docs/api/pont.yaml`, format OpenAPI 3.1, validé par un parseur avant tout code client.

Réponses : enveloppe constante `{ ok: boolean, data?: T, errors?: string[] }`. Erreurs sans fuite de chemin ni de contenu SQL. Codes : 400 validation, 404 inconnu, 409 transition refusée, 429 limite atteinte, 500 interne avec identifiant de corrélation seulement.

## 4. Requêtes de contrôle

Ces requêtes sont la vérité. L'écran doit afficher leur résultat, et le test compare les deux.

```sql
-- P1 total
SELECT COUNT(*) AS sessions, ROUND(SUM(cost), 4) AS cout,
       SUM(tokens_input) AS tin, SUM(tokens_output) AS tout,
       SUM(tokens_cache_read) AS tcr
FROM session;

-- P2 par agent
SELECT COALESCE(agent,'(inconnu)') AS agent, COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
FROM session GROUP BY 1 ORDER BY cout DESC;

-- P3 par modèle, modèle désérialisé côté pont
SELECT json_extract(model,'$.providerID') AS fournisseur,
       json_extract(model,'$.id') AS modele,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
FROM session WHERE model IS NOT NULL GROUP BY 1,2 ORDER BY cout DESC;

-- P4 par jour
SELECT date(time_created/1000,'unixepoch','localtime') AS jour,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
FROM session GROUP BY 1 ORDER BY 1 DESC LIMIT 30;
```

Valeurs de référence, exécutées le 2026-11-25 en `mode=ro` et à retrouver à l'identique :

| Requête   | Résultat mesuré                                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1        | 941 sessions, 67,1637 $, 351 356 905 entrée, 17 220 921 sortie, 5 293 790 217 lus en cache                                                                    |
| P2 (tête) | `hermes-bridge` 98 / 35,4191 $ ; `build` 338 / 14,3857 $ ; `orchestrator` 105 / 5,9779 $ ; `brainstormer` 56 / 3,3078 $                                       |
| P3 (tête) | `deepseek/deepseek-flash` 111 / 22,3346 $ ; `deepseek/deepseek-v4-flash-vision-exp` 262 / 17,2931 $ ; `opencode-go/muse-spark-1.3-contributor` 111 / 9,6094 $ |
| P4 (tête) | dernier jour renvoyé 2026-11-15, 1 session, 0,0 $                                                                                                             |

Point à éclaircir au jalon J3 : P4 ne renvoie aucun jour postérieur au 2026-11-15 alors que des sessions existent après cette date. Deux hypothèses à départager par mesure, sans conclure d'avance : conversion d'horodatage fautive dans ma requête, ou base alimentée en parallèle par une autre instance. Tant que ce n'est pas tranché, l'écran consommation affiche la date du dernier instantané, jamais « aujourd'hui ».

## 5. Interface

Fichier unique `web/index.html`, servi par le pont, sans framework, sans build npm.

Contrat de lecture, écrit avant la maquette : sur chaque écran, on doit pouvoir répondre en moins de cinq secondes à « quel agent, quel état, quelle action ». Un écran qui ne répond pas à ces trois questions est refusé, quel que soit son rendu.

| Zone            | Contenu                                                                  | État vide               |
| --------------- | ------------------------------------------------------------------------ | ----------------------- |
| Bandeau         | total sessions, coût cumulé, heure du dernier instantané                 | « aucune session »      |
| Colonnes kanban | Backlog, Running, Review, Done, avec compteur et budget consommé         | « aucune carte »        |
| Inspecteur      | agent sélectionné : sessions, coût, dernière activité, sessions récentes | « agent sans session »  |
| Consommation    | trois blocs : par agent, par modèle, par jour ; tokens séparés           | « période sans donnée » |

Responsive vérifié à 320, 390, 768, 1024 et 1440 px. Aucun tableau ne déborde sans conteneur défilant. Contrastes conformes, focus visible au clavier, aucune information portée par la seule couleur.

## 6. Sécurité

| Menace                               | Parade                                                                                   |
| ------------------------------------ | ---------------------------------------------------------------------------------------- |
| Écriture accidentelle en base        | ouverture `readonly`, aucune requête d'écriture dans le code, empreinte vérifiée en test |
| Injection SQL                        | requêtes préparées, aucun nom de colonne construit depuis l'entrée                       |
| Accès depuis le réseau               | écoute `127.0.0.1` uniquement, refus si l'adresse configurée n'est pas une boucle locale |
| Requête croisée depuis un site tiers | Origin allow-list fail-closed, refus 403 `forbidden_origin`                              |
| Déni de service local                | rate-limit 100 par minute global, 20 par minute sur POST                                 |
| Fuite d'information                  | messages d'erreur sans chemin, sans SQL, sans contenu de base                            |

Aucun secret n'est nécessaire. Si un secret devenait nécessaire, il passerait par le store `secret` et jamais dans le dépôt.

## 7. Performance

- Aucun parcours de `part` ni de `message`.
- Agrégats uniquement, avec `LIMIT` sur les listes.
- Cache mémoire de 10 secondes sur `/api/conso`, invalidé par le rafraîchissement de l'instantané.
- Objectif mesuré : moins de 800 ms par écran sur la base réelle.

## 8. Tests

| Niveau      | Cas                                                           | Outil                      |
| ----------- | ------------------------------------------------------------- | -------------------------- |
| Unitaire    | `canTransition` sur les 16 couples d'états possibles          | `node --test`              |
| Unitaire    | parsing du champ `model` sur trois formes, dont `variant` nul | `node --test`              |
| Intégration | requêtes de contrôle P1 à P4 égales aux valeurs de référence  | `node --test`              |
| Intégration | empreinte de `opencode.db` identique avant et après la suite  | `node --test`              |
| Intégration | transition interdite renvoie 409 avec les cibles autorisées   | requête HTTP réelle        |
| Interface   | cinq largeurs, zéro erreur console, aucune carte illisible    | capture et lecture console |

Le plan détaillé, cas par cas, est dans `docs/plan-test.md`.

## 9. Alternatives rejetées

| Alternative                                                | Raison du rejet                                                                                                  |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Écrire dans `opencode.db` pour marquer une carte `running` | risque de corruption d'un historique de 2,89 Go pour un gain nul                                                 |
| Base Postgres locale                                       | dépendance lourde pour un seul utilisateur ; SQLite suffit                                                       |
| Écran 3D isométrique des agents                            | leçon déjà apprise sur `carte-poles` : la lisibilité prime, la 3D a coûté 1 254 Ko pour un rendu jugé non propre |
| Reproduire l'esthétique de la cible                        | le besoin est la décision, pas le décor                                                                          |
| Passer par l'API OpenCode plutôt que la base               | l'API ne rend pas l'historique de coût par agent ; la base le porte déjà                                         |

## 10. Observabilité du pont

- Journal d'accès une ligne par requête : méthode, route, code, durée en millisecondes. Jamais de contenu de requête.
- Compteur exposé dans `/health` : nombre de requêtes, durée médiane, âge de l'instantané.
- Un écran de supervision qui ment est pire qu'aucun écran : toute valeur affichée doit être traçable jusqu'à sa requête.

## 11. Points ouverts

| #   | Question                                                                             | Décision attendue                                       |
| --- | ------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| 1   | Repli instantané WAL nécessaire sur ce poste ?                                       | Mesuré au premier test d'intégration                    |
| 2   | Ouverture d'une session depuis l'interface : lien vers OpenChamber ou simple fiche ? | À trancher au jalon J4                                  |
| 3   | Le kanban doit-il exposer le budget consommé par carte ?                             | Donnée absente de la base, à dériver des sessions liées |
