# Conception — kanban agentique (B1)

Brique PRD B1 (US-1.1 à US-1.4). Source fiche : `docs/briques/kanban-mission-control.md`.

## 1. But de la conception

Combler trois manques mesurés en `mode=ro` sur `opencode.db` (fiche §5 : 4 tables trouvées, `carte` et `transition` absentes, `todo` à 7 colonnes sans `agent`, `skill`, `budget_tokens`, `etat`) :

- B1-1 : aucune colonne d'état Backlog, Running, Review, Done dans `session`, `session_v2`, `todo`.
- B1-2 : aucune transition horodatée avec état précédent et suivant.
- B1-3 : aucune assignation carte vers agent avec skill et budget (`todo` ne porte pas ces colonnes).

La conception ajoute une base SQLite dédiée `data/kanban.db` et cinq routes HTTP. Elle ne modifie ni ne complète `opencode.db`.

## 2. Contraintes reçues

Recopiées du TRD, avec numéro de section :

- TRD §1 : le runtime reste OpenCode. Aucune écriture dans `opencode.db`. Toute fonctionnalité qui l'exigerait est refusée par conception.
- TRD §2.1 : lecture seule de `session`, `session_v2`, `todo`, `project`. Tables `part` et `message` interdites, jamais parcourues.
- TRD §2.2 : ouverture `new Database(dbPath, { readonly: true, fileMustExist: true })`. Repli instantané `VACUUM INTO` vers `%TEMP%\opencode-snapshot.db` si le WAL refuse, rafraîchi au plus toutes les 5 minutes.
- TRD §2.3 : schéma `carte` + `transition` ci-dessous, graphe `NEXT`, 409 `transition_refusee` pour toute transition hors graphe.
- TRD §3 : écoute `http://127.0.0.1:7799` uniquement. Enveloppe `{ ok, data?, errors? }`. Codes 400, 404, 409, 429, 500 sans fuite de chemin ni SQL.
- TRD §6 : requêtes préparées, Origin allow-list fail-closed (403 `forbidden_origin`), rate-limit 100/min global et 20/min sur POST, aucun secret en dépôt.
- TRD §7 : aucun parcours de `part` ni `message`, agrégats avec `LIMIT`, cache 10 s sur `/api/conso`, moins de 800 ms par écran sur la base réelle.
- PRD §6 : fichiers de 200 à 400 lignes, fonctions de moins de 50 lignes, immutabilité, pas de mutation en place.

## 3. Structure

Quatre modules, sans dépendance nouvelle (Fastify 5 + `better-sqlite3`, déjà utilisés dans `socle`, PRD §8).

| Fichier               | Responsabilité                                                                                                                                                                         | Taille cible     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `src/pont/server.js`  | câblage Fastify, rate-limit, Origin allow-list, enveloppe `{ok}`, montage des routes                                                                                                   | 200 à 300 lignes |
| `src/pont/kanban.js`  | DDL `carte`/`transition`, `NEXT` + `canTransition`, opérations créer / modifier / déplacer / historique, une transition = une ligne, création + transition initiale en une transaction | 200 à 400 lignes |
| `src/pont/valid.js`   | validation des corps (titre 3-200, `priorite` enum, `additionalProperties: false`, refus de `etat` dans PATCH)                                                                         | 200 lignes max   |
| `src/pont/lecture.js` | requêtes P1 à P4 en `mode=ro` sur `session` / `session_v2`, désérialisation de `model`, jamais `part` ni `message`                                                                     | 200 lignes max   |

Patrons réutilisés :

- Graphe de transitions : `tickets/src/store.js:23-25` (`export function canTransition(from, to) { return (NEXT[from] || []).includes(to); }`). Le graphe kanban reprend cette forme exacte, seules les clés changent. La garde TOCTOU de `store.js:86-104` (relecture + re-test à l'intérieur du verrou) est reprise pour `POST .../transition`.
- Conventions Fastify : `socle/src/server.js:14` (rate-limit global `max: 100`), `server.js:83` (20/min sur POST), `server.js:92-95` (403 origine hors allow-list), `server.js:97-99` (400 avec `{ ok: false, errors }`).

Fonctions de moins de 50 lignes. Retours par copie (`return { ...carte, etat: vers }`), jamais de mutation en place.

## 4. Données

Schéma retenu : TRD §2.3 à l'identique, car seul compatible avec `docs/api/pont.yaml` (priorités `low, normal, high, urgent`, champs `creeLe/majLe`, `sessionId`, `position`) et avec US-1.1 (PRD §4). Écart avec `docs/data-modele.md` §2 (priorités françaises, `time_created` INTEGER, colonne `consomme_tokens`) consigné en section 9.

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

Transitions autorisées (TRD §2.3) :

```js
export const NEXT = {
  backlog: ["running"],
  running: ["review", "backlog"],
  review: ["done", "running"],
  done: ["backlog"],
};
```

Requêtes prévues (requêtes préparées, aucune construction de nom de colonne depuis l'entrée) :

- créer : `INSERT INTO carte (...)` + `INSERT INTO transition (carte_id, de, vers, acteur, motif, horodate)` avec `de = vers = 'backlog'` dans la même transaction.
- lister : `SELECT ... FROM carte ORDER BY etat, position`, regroupé en mémoire en `{ backlog, running, review, done }`.
- modifier : `UPDATE carte SET titre=?, description=?, priorite=?, agent=?, skill=?, budget_tokens=?, session_id=?, maj_le=? WHERE id=?`, sans toucher `etat`.
- déplacer : lire `etat` courant dans la transaction, `canTransition(de, vers)`, puis `UPDATE carte SET etat=?, maj_le=?` + `INSERT INTO transition (...)`.
- historique : `SELECT de, vers, acteur, motif, horodate FROM transition WHERE carte_id=? ORDER BY horodate`.

## 5. Contrat

Base `http://127.0.0.1:7799`. Aligné sur `docs/api/pont.yaml` § `/api/cartes`. Enveloppe constante `{ ok, data?, errors? }`.

| Méthode | Route                        | Rôle                                                                    | Succès                                   | Écrit       |
| ------- | ---------------------------- | ----------------------------------------------------------------------- | ---------------------------------------- | ----------- |
| GET     | `/api/cartes`                | kanban groupé par état                                                  | 200 `{ backlog, running, review, done }` | non         |
| POST    | `/api/cartes`                | créer en Backlog (`titre` requis, `priorite` enum, `budgetTokens >= 1`) | 201 `Carte`                              | oui, kanban |
| PATCH   | `/api/cartes/:id`            | modifier sans changer l'état                                            | 200 `Carte`                              | oui, kanban |
| POST    | `/api/cartes/:id/transition` | déplacer (`vers` enum, `acteur` requis, `motif` max 500)                | 200 `Carte`                              | oui, kanban |
| GET     | `/api/cartes/:id/historique` | transitions horodatées                                                  | 200 `Transition[]`                       | non         |

Refus 409 (`pont.yaml:272-284`) : corps `{ ok: false, errors, code: "transition_refusee", de, autorisees }` où `autorisees = NEXT[de]`. L'état final est relu après écriture (US-1.2). Même endpoint pour l'humain et l'agent, aucun contrôle différencié, `acteur` déclaré par l'appelant (US-1.4).

## 6. Cas d'erreur

- titre de 5 caractères ou moins de 3 → 400 `titre` longueur minimale.
- titre vide → 400.
- titre de 201 caractères → 400 longueur maximale.
- priorité `critique` → 400 valeur hors énumération.
- champ inconnu `foo` → 400 `additionalProperties` faux.
- budget négatif ou nul → 400.
- PATCH avec `etat` dans le corps → 400, l'état ne change que par la route de transition.
- carte inconnue → 404 enveloppe `{ ok: false, errors }`.
- `backlog → review` → 409 `transition_refusee`, `de: backlog`, `autorisees: [running]`.
- `backlog → done` → 409.
- `running → done` → 409, passage par `review` obligatoire.
- `running → running` → 409.
- `review → backlog` → 409.
- `done → running` → 409.
- POST depuis une Origin hors allow-list → 403 `forbidden_origin`.
- 21e POST en une minute → 429.
- 101e GET en une minute → 429.
- 500 → identifiant de corrélation seul, sans chemin ni SQL.

## 7. Alternatives rejetées

- Écrire `etat` dans `todo` ou `session` : rejetée car risque de corruption d'un historique de 2,89 Go pour un gain nul (TRD §9).
- Base Postgres locale : rejetée car dépendance lourde pour un seul utilisateur, SQLite suffit (TRD §9).
- Écran 3D isométrique des cartes : rejeté car la leçon `carte-poles` a coûté 1 254 Ko pour un rendu jugé non propre, la lisibilité prime (TRD §9).
- Reproduire l'esthétique de la cible : rejetée car le besoin est la décision, pas le décor (TRD §9).
- Passer par l'API OpenCode plutôt que la base : rejeté car l'API ne rend pas l'historique de coût par agent, la base le porte déjà (TRD §9).
- Schéma `data-modele.md` §2 (priorités françaises, horodatages INTEGER, `consomme_tokens`) : rejeté car incompatible avec `pont.yaml` (`priorite` enum anglaise, `creeLe/majLe` date-time) ; le contrat existant prime sur la variante.

## 8. Tests attendus

Renvois vers `docs/plan-test.md`, aucun identifiant inventé :

- Transitions : T-KAN-01 (backlog→running), T-KAN-02, T-KAN-03, T-KAN-04 (done→backlog réouverture), T-KAN-05 (running→backlog), T-KAN-06 (review→running), T-KAN-07 à T-KAN-12 (six refus 409 dont backlog→review, backlog→done, done→running, running→running, running→done, review→backlog). Boucle sur les 16 couples : six acceptés, dix refusés.
- Cartes : T-CARTE-01 à T-CARTE-07 (validation création), T-CARTE-08 (trois lignes d'historique horodatées après trois transitions), T-CARTE-09 (`acteur: agent` accepté et consigné), T-CARTE-10 (PATCH avec `etat` → 400).
- Garde-fous lecture seule : T-LEC-07 (empreinte identique avant/après), T-LEC-08 (écriture impossible en `readonly`).
- Contrat : T-HTTP-01 (403 origine), T-HTTP-02 et T-HTTP-03 (429), T-HTTP-04 (404 enveloppe), T-HTTP-06 (`pont.yaml` parse et couvre les cinq routes), T-HTTP-07 (écoute locale seule).

## 9. Ce que la conception ne fait pas

- N'écrit jamais dans `opencode.db`. Si un besoin l'exige, la conception s'arrête et le besoin est signalé (brief `concevoir.md:36`).
- Ne couvre pas B2 ni B3 (mission control, consommation) : routes de lecture `/api/agents`, `/api/sessions`, `/api/conso` hors sujet, traitées dans `conception-mission-control.md`.
- N'ajoute ni authentification, ni multi-utilisateur, ni Telegram, ni graphe force-directed, ni cron dans l'interface, ni packaging VPS (hors périmètre v1, PRD §3).
- Ne dérive pas le budget consommé par carte depuis les sessions liées : donnée absente de la base, point ouvert TRD §11.3. La colonne `consomme_tokens` de `data-modele.md` §2 n'est pas reprise tant que la dérivation n'est pas tranchée.
- Ne supprime jamais une ligne d'historique, même si la carte est supprimée.
- N'aligne pas `pont.yaml` sur les noms français de `data-modele.md` : l'écart reste documenté ici en attendant une décision.
