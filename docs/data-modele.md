# Modèle de données

Deux bases, deux rôles, aucune écriture croisée.

| Base              | Fichier                                           | Accès                        | Contenu                                 |
| ----------------- | ------------------------------------------------- | ---------------------------- | --------------------------------------- |
| OpenCode (source) | `C:\Users\sidi\.local\share\opencode\opencode.db` | lecture seule, jamais écrite | sessions, coûts, tokens, todos, projets |
| Kanban (produit)  | `agentic-os-replica\data\kanban.db`               | lecture et écriture          | cartes, transitions, historique         |

## 1. Base OpenCode, tables autorisées

### `session`

| Colonne                                                                                        | Type    | Usage dans le pont                                          |
| ---------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------- |
| `id`                                                                                           | TEXT    | identifiant de session, clé des routes `/api/sessions/{id}` |
| `agent`                                                                                        | TEXT    | regroupement par agent, champ obligatoire de `/api/agents`  |
| `model`                                                                                        | TEXT    | JSON `{"id","providerID","variant"}`, désérialisé côté pont |
| `title`                                                                                        | TEXT    | affichage, jamais journalisé                                |
| `cost`                                                                                         | REAL    | somme pour les totaux et par agent                          |
| `tokens_input`, `tokens_output`, `tokens_reasoning`, `tokens_cache_read`, `tokens_cache_write` | INTEGER | agrégats de consommation                                    |
| `time_created`, `time_updated`                                                                 | INTEGER | horodatage, conversion en date lisible côté pont            |
| `parent_id`                                                                                    | TEXT    | sous-sessions, exclues des totaux par défaut                |

### `session_v2`

Mêmes colonnes que `session`, plus `fork_session_id`, `fork_boundary`, `time_idle`, `time_busy`, `idle_outcome`. Lue seulement si la colonne manque dans `session` ; jamais les deux additionnées.

### `todo`

`session_id`, `content`, `status`, `priority`, `position`, `time_created`, `time_updated`. Statuts observés : `completed`, `pending`, `in_progress`, `cancelled`. Sert à l'inspecteur de l'agent.

### `project`

`id`, `worktree`, `name`, `time_created`, `time_updated`. Sert uniquement à nommer un projet dans l'inspecteur.

### Tables interdites

`part` (173 239 lignes), `message` (44 687), `session_message` (74 005), `event` (13 889), `blob`. Volume et contenu de conversation : aucune requête, aucune lecture, aucun agrégat. Une requête sur ces tables est un écart majeur au jugement.

## 2. Base kanban, schéma

```sql
CREATE TABLE IF NOT EXISTS carte (
  id TEXT PRIMARY KEY,
  titre TEXT NOT NULL CHECK (length(titre) BETWEEN 3 AND 200),
  description TEXT NOT NULL DEFAULT '',
  etat TEXT NOT NULL DEFAULT 'backlog'
    CHECK (etat IN ('backlog','running','review','done')),
  priorite TEXT NOT NULL DEFAULT 'normale'
    CHECK (priorite IN ('basse','normale','haute','urgente')),
  agent TEXT,
  skill TEXT,
  budget_tokens INTEGER CHECK (budget_tokens IS NULL OR budget_tokens > 0),
  consomme_tokens INTEGER NOT NULL DEFAULT 0 CHECK (consomme_tokens >= 0),
  time_created INTEGER NOT NULL,
  time_updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS transition (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  carte_id TEXT NOT NULL REFERENCES carte(id) ON DELETE CASCADE,
  de TEXT NOT NULL,
  vers TEXT NOT NULL,
  acteur TEXT NOT NULL CHECK (acteur IN ('humain','agent')),
  motif TEXT NOT NULL DEFAULT '',
  time_created INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_carte_etat ON carte(etat);
CREATE INDEX IF NOT EXISTS idx_transition_carte ON transition(carte_id, time_created DESC);
```

## 3. Transitions autorisées

```js
const NEXT = {
  backlog: ["running"],
  running: ["review", "backlog"],
  review: ["done", "running"],
  done: ["backlog"],
};
```

Toute paire absente de cette table est refusée en 409 `transition_refusee`, avec l'état courant et la liste des états autorisés dans la réponse.

Règles associées :

- une carte créée naît en `backlog` et reçoit sa ligne de transition initiale dans la même transaction ;
- chaque changement d'état écrit exactement une ligne dans `transition`, jamais zéro, jamais deux ;
- `acteur` est déclaré par l'appelant, jamais déduit de l'en-tête ;
- aucune suppression de ligne d'historique, même si la carte est supprimée.

## 4. Correspondance avec les requêtes de contrôle

| Contrôle      | Source                                   | Valeur attendue le 2026-11-25                                                     |
| ------------- | ---------------------------------------- | --------------------------------------------------------------------------------- |
| P1 totaux     | `session`                                | 941 sessions, 67,1637 $, 351 356 905 in, 17 220 921 out, 5 293 790 217 cache read |
| P2 par agent  | `session` groupé par `agent`             | `hermes-bridge` 98 / 35,4191 $ en tête                                            |
| P3 par modèle | `session` groupé par `model` désérialisé | `deepseek/deepseek-flash` 111 / 22,3346 $ en tête                                 |
| P4 par jour   | `session` groupé par jour                | dernier jour 2026-11-15, anomalie connue et consignée                             |
