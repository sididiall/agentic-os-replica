# Conception du pont — `agentic-os-replica`

Version 1.0, 2026-11-25. Source : fiches briques, `docs/prd.md`, `docs/trd.md`, `docs/securite.md`, contrat `docs/api/pont.yaml`.

## 1. But de la conception

Combler le manque mesuré dans les fiches briques : la donnée existe en base OpenCode (941 sessions, 67,1637 $, ventilation par agent et par modèle), aucun écran local ne la montre.

Fiche `kanban-mission-control.md` §3 : aucune colonne d'état, aucune transition horodatée, aucune assignation carte vers agent avec skill et budget dans `opencode.db`. Fiche `consommation.md` §3 : coût par agent, par modèle et par jour calculable par agrégat, jamais affiché. Fiche `agents-skills-cron-remote.md` §4 : hors v1 explicite (cron-UI, Telegram, graphe), seuls `carte.agent`, `carte.skill`, `carte.budget_tokens`, `carte.session_id` passent en B1.

Le pont ajoute la couche de lecture et la couche de décision sans toucher au runtime : lecture seule d'OpenCode, kanban local séparé, interface unique servie par le pont.

## 2. Contraintes reçues

Recopiées du TRD, avec numéro de section. Aucune n'est négociable.

| #   | Contrainte                                                                                                                                                                                                                                                | TRD    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| C1  | Lecture seule de `C:\Users\sidi\.local\share\opencode\opencode.db` (2 890 948 608 octets + WAL 17 Mo). Tables lues : `session`, `session_v2`, `todo`, `project`. Tables interdites : `part` (173 239 lignes), `message` (44 687 lignes).                  | §2.1   |
| C2  | Ouverture `new Database(dbPath, { readonly: true, fileMustExist: true })`. Repli sur instantané `VACUUM INTO` vers `%TEMP%\opencode-snapshot.db`, rafraîchi au plus toutes les 5 minutes, mention retard ≤ 5 minutes. Empreinte SHA-256 vérifiée en test. | §2.2   |
| C3  | Base kanban dédiée `agentic-os-replica/data/kanban.db`. Schéma `carte` + `transition` + index, graphe `NEXT`, 409 `transition_refusee` hors graphe.                                                                                                       | §2.3   |
| C4  | Base `http://127.0.0.1:7799`. Écoute boucle locale seule. Enveloppe `{ ok, data, errors }`. Codes 400, 404, 409, 429, 500 avec identifiant de corrélation seul.                                                                                           | §3     |
| C5  | Requêtes P1-P4 de §4 sont la vérité. L'écran affiche leur résultat. Le test compare les deux.                                                                                                                                                             | §4     |
| C6  | Sécurité M1-M10 de `docs/securite.md` : `readonly`, requêtes préparées, `127.0.0.1` forcé, Origin allow-list fail-closed 403, rate-limit 100/min global et 20/min POST, erreurs sans chemin ni SQL.                                                       | §6     |
| C7  | Performance : aucun parcours `part`/`message`, agrégats + `LIMIT`, cache mémoire 10 secondes sur `/api/conso`, objectif < 800 ms par écran.                                                                                                               | §7     |
| C8  | Tests `node --test`, 16 couples `canTransition`, parsing `model` 3 formes, P1-P4 égales aux références, empreinte identique, 409 avec cibles, 5 largeurs sans erreur console.                                                                             | §8     |
| C9  | Fichiers 200-400 lignes, fonctions < 50 lignes, immutabilité, secrets en variable d'environnement uniquement.                                                                                                                                             | PRD §6 |

## 3. Structure

Trois modules serveur + une page. Aucun framework front, aucun ORM, aucune dépendance nouvelle hors `better-sqlite3` et Fastify 5 (PRD §8).

| Fichier          | Responsabilité                                                                                                                                          | Taille cible   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `src/pont.js`    | Fastify, écoute `127.0.0.1:7799`, rate-limit, Origin allow-list, enveloppe, `/health`, service statique `web/index.html`, journal une ligne par requête | 200-300 lignes |
| `src/lecture.js` | Ouverture `readonly`, repli instantané, requêtes P1-P4 + listes sessions, parsing `model`, cache 10 s sur conso                                         | 200-300 lignes |
| `src/kanban.js`  | Migration `kanban.db`, graphe `NEXT`, CRUD cartes + transitions en transaction, file d'écriture                                                         | 200-300 lignes |
| `web/index.html` | Bandeau, colonnes kanban, inspecteur, consommation, états vides, 320-1440 px sans débordement                                                           | 300-400 lignes |

Conventions reprises de `C:\Users\sidi\neotechlab\socle\src\server.js`, une par une :

- `Fastify({ logger: true })` : `socle/src/server.js:12`.
- `rateLimit` global `max: 100, timeWindow: 1 minute` : `socle/src/server.js:14`.
- `rateLimit` resserré `max: 20` sur POST : `socle/src/server.js:83`.
- Bornes `str(v, max)` + `emailRegex` : `socle/src/server.js:17-19`. Patron repris pour `titre` 3-200, `description` 5000, `agent`/`skill` 80, `motif` 500.
- Garde corps non-objet avant tout accès champ : `socle/src/server.js:24-27`.
- Test de type avant `.trim()` : `socle/src/server.js:31-32`.
- Origin allow-list fail-closed, `403 forbidden_origin` : `socle/src/server.js:91-95`.
- `400 { ok: false, errors }` sur validation : `socle/src/server.js:97-100`.
- Construction d'objet assaini par `trim().slice()` : `socle/src/server.js:103-112`.
- `201 { ok: true, ... }` après création : `socle/src/server.js:128-129`.
- Service statique fichier unique + `reply.type("text/html")` : `socle/src/server.js:133-140`.
- `GET /health` : `socle/src/server.js:142`.
- Durcissement : `app.listen` du socle lie `0.0.0.0` (`socle/src/server.js:144`) ; le pont lie `127.0.0.1` et refuse tout démarrage avec une adresse non locale (sécurité M3, test T-HTTP-07).

Graphe et écritures repris de `C:\Users\sidi\neotechlab\tickets\src\store.js` :

- Constantes `NEXT` + `canTransition(from, to)` : `tickets/src/store.js:14-18` et `:23-25`. Valeurs pont : TRD §2.3 (`backlog: [running]`, `running: [review, backlog]`, `review: [done, running]`, `done: [backlog]`).
- File d'écriture `locked` mono-processus : `tickets/src/store.js:28-29`. Reprise pour sérialiser les écritures kanban (sécurité M9).
- Écriture atomique `tmp` + `rename` : `tickets/src/store.js:39-44`. Reprise pour tout remplacement de fichier local (instantané).
- Relecture + re-test de la transition dans le verrou (anti-TOCTOU) : `tickets/src/store.js:92-98`.

## 4. Données

### 4.1 Base OpenCode, lecture seule

Colonnes lues (TRD §2.1) : `session(id, parent_id, slug, title, directory, agent, model, cost, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write, time_created, time_updated, time_archived)`, `session_v2` mêmes colonnes + `fork_session_id, time_busy, time_idle, idle_outcome, metadata`, `todo(session_id, content, status, priority, position, time_created, time_updated)`, `project(id, directory)`.

Parsing imposé : `model` est un JSON texte, désérialisé côté pont, jamais de recherche de sous-chaîne. `agent` chaîne simple parfois nulle, rendue `(inconnu)`. `cost` réel dollars. `tokens_*` entiers.

### 4.2 Base kanban, schéma exact

Reprise littérale de TRD §2.3. Fichier `agentic-os-replica/data/kanban.db`.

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

### 4.3 Requêtes exactes par route

Aucun nom de colonne construit depuis l'entrée (sécurité M2). `limite` bornée 1-200, défaut 50. Tri imposé côté serveur, jamais depuis le client.

```sql
-- GET /health : aucun SQL. Compteurs mémoire + âge instantané.
-- GET /api/agents (P2, TRD §4)
SELECT COALESCE(agent,'(inconnu)') AS agent, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, MAX(time_updated) AS derniereActivite
FROM session GROUP BY 1 ORDER BY cout DESC;

-- GET /api/sessions?agent=&limite= (liste)
SELECT id, parent_id AS parentId, title AS titre, agent, model,
       cost AS cout, tokens_input AS tin, tokens_output AS tout,
       tokens_cache_read AS tcr, time_created AS debut, time_updated AS fin
FROM session
WHERE (? IS NULL OR COALESCE(agent,'(inconnu)') = ?)
ORDER BY time_updated DESC LIMIT ?;

-- GET /api/sessions/:id (détail + rattachement kanban)
SELECT id, parent_id AS parentId, title AS titre, agent, model,
       cost AS cout, tokens_input AS tin, tokens_output AS tout,
       tokens_cache_read AS tcr, time_created AS debut, time_updated AS fin
FROM session WHERE id = ?;
SELECT id, titre, etat FROM carte WHERE session_id = ?;

-- GET /api/conso : P1 + P2 + P3 + P4 (TRD §4, texte littéral)
-- P1 total
SELECT COUNT(*) AS sessions, ROUND(SUM(cost), 4) AS cout,
       SUM(tokens_input) AS tin, SUM(tokens_output) AS tout,
       SUM(tokens_cache_read) AS tcr
FROM session;
-- P2 par agent : voir GET /api/agents, avec tokens séparés
SELECT COALESCE(agent,'(inconnu)') AS cle, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, SUM(tokens_input) AS tin,
       SUM(tokens_output) AS tout, SUM(tokens_cache_read) AS tcr
FROM session GROUP BY 1 ORDER BY cout DESC;
-- P3 par modèle
SELECT json_extract(model,'$.providerID') AS fournisseur,
       json_extract(model,'$.id') AS modele,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
FROM session WHERE model IS NOT NULL GROUP BY 1,2 ORDER BY cout DESC;
-- P4 par jour
SELECT date(time_created/1000,'unixepoch','localtime') AS jour,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
FROM session GROUP BY 1 ORDER BY 1 DESC LIMIT 30;

-- GET /api/cartes : groupé par état côté pont
SELECT id, titre, description, etat, priorite, agent, skill,
       budget_tokens AS budgetTokens, session_id AS sessionId,
       position, cree_le AS creeLe, maj_le AS majLe
FROM carte ORDER BY etat, position;

-- POST /api/cartes : INSERT état initial backlog, puis ligne transition initiale
INSERT INTO carte(id, titre, description, etat, priorite, agent, skill,
  budget_tokens, session_id, position, cree_le, maj_le)
VALUES (?, ?, ?, 'backlog', ?, ?, ?, ?, ?, 0, ?, ?);

-- PATCH /api/cartes/:id : champs seuls, jamais etat (T-CARTE-10)
UPDATE carte SET titre = ?, description = ?, priorite = ?,
  agent = ?, skill = ?, budget_tokens = ?, maj_le = ? WHERE id = ?;

-- POST /api/cartes/:id/transition : transaction unique carte + historique
UPDATE carte SET etat = ?, maj_le = ? WHERE id = ?;
INSERT INTO transition(carte_id, de, vers, acteur, motif, horodate)
VALUES (?, ?, ?, ?, ?, ?);

-- GET /api/cartes/:id/historique
SELECT de, vers, acteur, motif, horodate
FROM transition WHERE carte_id = ? ORDER BY horodate;
```

Valeurs de référence à retrouver (TRD §4) : P1 941 / 67,1637 $ / 351 356 905 / 17 220 921 / 5 293 790 217 ; P2 tête `hermes-bridge` 98 / 35,4191 $, `build` 338 / 14,3857 $ ; P3 tête `deepseek/deepseek-flash` 111 / 22,3346 $ ; P4 tête 2026-11-15 / 1 / 0,0 $. Anomalie P4 connue : sessions post-2026-11-15 dans `session_v2` (fiche `consommation.md` §5). L'écran affiche la date du dernier instantané, jamais « aujourd'hui ».

## 5. Contrat

Aligné route par route sur `docs/api/pont.yaml`. Enveloppe constante.

| Méthode + route                    | `operationId` YAML                       | Rôle                                                                | Donnée §4                         |
| ---------------------------------- | ---------------------------------------- | ------------------------------------------------------------------- | --------------------------------- |
| `GET /health`                      | `lireSante` (`pont.yaml:14-35`)          | état, `instantaneAgeSec`, `requetes`, `dureeMedianeMs`, `modeRepli` | compteurs, aucun SQL              |
| `GET /api/agents`                  | `listerAgents` (`pont.yaml:37-60`)       | agents, sessions, coût, dernière activité                           | P2                                |
| `GET /api/sessions?agent=&limite=` | `listerSessions` (`pont.yaml:62-86`)     | sessions récentes triées `time_updated`                             | liste sessions                    |
| `GET /api/sessions/:id`            | `lireSession` (`pont.yaml:88-108`)       | détail session                                                      | détail + cartes liées             |
| `GET /api/conso?depuis=&jusqu=`    | `lireConsommation` (`pont.yaml:110-145`) | totaux + par agent + par modèle + par jour                          | P1-P4                             |
| `GET /api/cartes`                  | `listerCartes` (`pont.yaml:148-168`)     | kanban groupé `backlog/running/review/done`                         | select cartes                     |
| `POST /api/cartes`                 | `creerCarte` (`pont.yaml:169-199`)       | crée en Backlog, `201`                                              | insert carte                      |
| `PATCH /api/cartes/:id`            | `modifierCarte` (`pont.yaml:201-236`)    | champs sans état                                                    | update champs                     |
| `POST /api/cartes/:id/transition`  | `deplacerCarte` (`pont.yaml:238-285`)    | déplace selon `NEXT`                                                | update + insert, même transaction |
| `GET /api/cartes/:id/historique`   | `lireHistorique` (`pont.yaml:287-309`)   | transitions horodatées                                              | select historique                 |

Schémas `Session`, `Totaux`, `LigneConso`, `Carte`, `Transition` : `pont.yaml:311-376`. Réponses `Validation`, `Introuvable`, `Limite` : `pont.yaml:378-408`.

## 6. Cas d'erreur

Un cas par ligne. Message français côté client, détail technique au journal local seul (sécurité M6).

- `POST /api/cartes` titre absent ou < 3 ou > 200 : `400 errors` (T-CARTE-01 à 03).
- `POST/PATCH /api/cartes` priorité hors `low/normal/high/urgent` : `400` (T-CARTE-05).
- `POST/PATCH /api/cartes` champ inconnu : `400 additionalProperties` (T-CARTE-06).
- `POST/PATCH /api/cartes` budget ≤ 0 : `400` (T-CARTE-07).
- `PATCH /api/cartes/:id` avec `etat` dans le corps : `400`, état réservé à la route transition (T-CARTE-10).
- `POST /api/cartes/:id/transition` hors graphe (`backlog→review`, `backlog→done`, `done→running`, `running→running`, `running→done`, `review→backlog`) : `409 { ok:false, code: transition_refusee, de, autorisees }` (T-KAN-07 à 12).
- Carte ou session inconnue : `404 { ok:false, errors }` (T-HTTP-04).
- Origin hors allow-list : `403 forbidden_origin`, même sur POST valide (T-HTTP-01).
- 21e POST en une minute : `429` (T-HTTP-02). 101e GET en une minute : `429` (T-HTTP-03).
- Erreur interne : `500` avec identifiant de corrélation seul, aucune pile, aucun chemin (T-HTTP-05).
- `limite` hors 1-200, `depuis/jusqu` non date : `400`.
- Base absente ou illisible : `/health` répond `500` message clair sans SQL (T-LEC-09).
- Période sans session : `200` tableaux vides + état vide explicite « période sans donnée », jamais zéro trompeur (T-LEC-11, T-UI-04).
- Route inconnue : `404 { ok:false, errors }` (T-HTTP-04).

## 7. Alternatives rejetées

Raison du rejet, pas de préférence (TRD §9).

| Alternative                                      | Raison du rejet                                                                  |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| Écrire dans `opencode.db` pour marquer `running` | Corrompt un historique de 2,89 Go pour un gain nul ; lecture seule imposée C1-C2 |
| Postgres locale                                  | Dépendance lourde pour un utilisateur ; SQLite suffit                            |
| Écran 3D isométrique des agents                  | Leçon `carte-poles` : 1 254 Ko pour un rendu jugé non propre, lisibilité perdue  |
| Reproduire l'esthétique de la cible              | Besoin = décision (quel agent, quel état, quelle action), pas décor              |
| Passer par l'API OpenCode plutôt que la base     | L'API ne rend pas l'historique de coût par agent ; la base le porte              |
| Construire colonnes SQL depuis les paramètres    | Injection SQL ; listes blanches et requêtes préparées imposées M2                |
| Cache global toutes routes                       | Seule `/api/conso` coûte les agrégats ; le reste reste temps réel                |

## 8. Tests attendus

Renvois seuls vers `docs/plan-test.md`, rien d'inventé.

- Graphe : T-KAN-01 à 12, 16 couples générés par boucle, 6 acceptés et 10 refusés.
- Cartes : T-CARTE-01 à 10, dont T-CARTE-08 (3 transitions, acteur conservé), T-CARTE-09 (`acteur: agent` consigné), T-CARTE-10 (PATCH avec `etat` = 400).
- Lecture : T-LEC-01 à 04 (P1-P4 égales aux références, somme lignes = P1 à 0,0001 $), T-LEC-05 à 06 (parsing `model`, `variant` nul, `model` nul), T-LEC-07 (empreinte identique), T-LEC-08 (`readonly`), T-LEC-09 à 11 (base absente, repli WAL, période vide).
- Contrat : T-HTTP-01 à 07 (403 origine, 429 POST et GET, 404, 500 sans fuite, YAML OpenAPI 3.1 valide, écoute `127.0.0.1`).
- Interface : T-UI-01 à 08 (5 largeurs, console zéro, débordement contenu, états vides, focus clavier, couleur jamais seule, date instantané, chiffres = T-LEC-01).
- Refus global : sortie d'exécution collée par cas vert, référence jamais modifiée, empreinte inchangée, chaque cas lié à un critère PRD, chaque capture avec sa largeur.

## 9. Ce que la conception ne fait pas

- N'écrit jamais dans `opencode.db`. Si un besoin l'exige, la conception s'arrête et le besoin est signalé (brief `concevoir.md:36`).
- Ne remplace ni le runtime ni les agents, n'ajoute aucune clé API tierce (PRD §5).
- N'expose rien sur internet : `127.0.0.1` seul, pas de TLS ni d'authentification, trafic local (sécurité §2).
- Ne construit ni graphe force-directed, ni cron-UI, ni Telegram, ni multiuser, ni packaging VPS en v1 (PRD §3, fiche `agents-skills-cron-remote.md` §4).
- Pas de 3D, pas de framework front, pas d'ORM (brief `concevoir.md:37`).
- Ne gère aucun secret : si un secret devient nécessaire, store `secret`, jamais le dépôt (TRD §6, sécurité §2).
- N'additionne jamais des unités différentes : tokens entrée, sortie, cache lu et cache écrit restent quatre colonnes (US-3.2).
- N'affiche jamais « aujourd'hui » : date du dernier instantané seule (T-UI-07).

## Annexe. Cache 10 s et repli instantané

- Cache : mémoire du processus, route `GET /api/conso` seule. Clé = couple `depuis/jusqu` normalisé. Durée 10 s. Invalidé par tout rafraîchissement de l'instantané. `GET /api/agents` et `/api/sessions` restent sans cache pour garder l'activité à jour.
- Repli : tentative `readonly` directe. Échec WAL (fichier `-shm` inaccessible) = bascule immédiate sur l'instantané `%TEMP%\opencode-snapshot.db` (`VACUUM INTO`, ≤ 5 minutes). `/health` porte `modeRepli: true` et `instantaneAgeSec`. Test T-LEC-10.
- Journal : une ligne par requête (méthode, route, code, durée ms). Jamais de contenu de requête, jamais de titre de session (sécurité M10).
