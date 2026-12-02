# Fiche brique — kanban et mission control

## 1. Ce que fait la cible

- Affiche un panneau "TASK_BOARD" avec colonnes "BACKLOG" / "OVERDUE" et compteurs 3, 2, 2.
- Affiche des cartes dans les colonnes du panneau "TASK_BOARD".
- Assigne une carte à un agent avec un "skill" et un budget.
- Déplace une carte au fil des runs entre Backlog, Running, Review et Done.
- Affiche une barre d'onglets avec "HEADLESS", "MESH", "DASHBOARD", "AGENTS", "MISSIONS", "KANBAN", "SKILLS", "GRAPHIFY", "ROUTINES", "SETTINGS".
- Affiche une sous-barre "MISSION.CONTROL" avec "RADAR", "CHARTS" et statut "MESH ONLINE".
- Affiche un bloc "TOKENS TOTAL 2.1M" avec in 268.1k, out 65.8k et 1.6M "CACHE READ 86% CACHED".
- Affiche un bloc "COST TOTAL $12.88" avec "~$0.9198 / run", "20 RUNS", "82% OK".
- Affiche un bloc "AGENTS TURNS 13 / 152 turns total".
- Affiche un graphique "MISSIONS CUMULATIVE COST BY DAY" du 08-18 au 08-23.
- Affiche un tableau "COST & TOKENS BY AGENT" avec Technical Lead, Scout, Patch, Contain Creator, Security Audit, Test Runner, Rules Check, Agent Sync, Code Review.
- Affiche un radar de flotte d'agents.
- Affiche un graphe force-directed des agents et de leurs échanges.
- Affiche un inspecteur par agent.
- Affiche un log temps réel avec débit en msg/s.
- Affiche un chat "_main _MAIN ORCHESTRATOR" avec historique horodaté.
- Affiche un panneau peers avec rôles "RESEARCHER", "BUILDER", "CRITIC", "MEMORY", "TOOLS".
- Affiche un bandeau runtime avec session et compteurs "IN OUT PEERS UP".
- N'affiche aucun dashboard ni kanban sur le lecteur en chargement à 0:00.
- N'affiche aucun chiffre de tokens, coûts, missions ou dashboard dans l'écran "_main" à 866 s.
- N'affiche aucun système de gestion d'agence à 1124 s.

## 2. Ce qu'OpenCode porte déjà

- Sessions, coûts et tokens : `C:\Users\sidi\.local\share\opencode\opencode.db`, table `session`, colonnes `id, parent_id, slug, title, directory, agent, model, cost, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write, time_created, time_updated, time_archived`.
- État des sessions récentes : même base, table `session_v2`, mêmes colonnes plus `fork_session_id, time_busy, time_idle, idle_outcome, metadata`.
- Activités d'une session : même base, table `todo`, colonnes `session_id, content, status, priority, position, time_created, time_updated`.
- Regroupement par dossier : même base, table `project`, colonnes `id, directory`.
- Requêtes de contrôle définies : `C:\Users\sidi\neotechlab\agentic-os-replica\docs\trd.md` section 4, requêtes P1 (total), P2 (par agent), P3 (par modèle), P4 (par jour).
- Stockage kanban prévu hors base OpenCode : `agentic-os-replica/data/kanban.db`, tables `carte` et `transition` définies en `docs\trd.md` section 2.3.
- Aucune donnée kanban dans `opencode.db` : ni colonne `etat`, ni colonne `priorite` kanban, ni table `carte`, ni table `transition`.

## 3. Écart mesuré

- Manque B1-1 : aucune colonne d'état Backlog, Running, Review, Done dans `session`, `session_v2`, `todo`.
- Manque B1-2 : aucune transition horodatée avec état précédent et suivant dans `opencode.db`.
- Manque B1-3 : aucune assignation carte vers agent avec skill et budget dans `todo` (`agent, skill, budget_tokens, session_id` absents de `todo`).
- Manque B2-1 : aucun écran liste des agents avec sessions et coût dans OpenCode.
- Manque B2-2 : aucun écran sessions actives avec ouverture vers détail agent, modèle, début, durée.
- Manque B2-3 : aucun état vide explicite du type "aucune session" ou "agent sans session" dans OpenCode.
- Non couvert en v1 par décision : graphe force-directed, Telegram, cron dans l'interface, packaging VPS.

## 4. À construire

- Créer `data/kanban.db` avec tables `carte` et `transition` selon `docs\trd.md` section 2.3.
- Appliquer le graphe `NEXT = { backlog: [running], running: [review, backlog], review: [done, running], done: [backlog] }` avec 409 `transition_refusee` pour toute transition hors graphe.
- Exposer `GET /api/cartes`, `POST /api/cartes`, `PATCH /api/cartes/:id`, `POST /api/cartes/:id/transition`, `GET /api/cartes/:id/historique` sur `http://127.0.0.1:7799`.
- Exposer en lecture seule `GET /api/agents`, `GET /api/sessions?agent=&limite=`, `GET /api/sessions/:id` à partir de `session` et `session_v2` en `mode=ro`.
- Afficher bandeau, colonnes Backlog, Running, Review, Done avec compteur, inspecteur par agent, et états vides "aucune carte", "aucune session", "agent sans session", "période sans donnée".
- Ne pas écrire dans `opencode.db`, ne pas ajouter de clé API, ne pas exposer sur internet, ne pas construire de graphe force-directed en v1.

## 5. Preuve

- `shots\s2-ch02.png`, chapitre 02, timestamp 0 : panneau "TASK_BOARD" avec "BACKLOG / OVERDUE" et compteurs 3, 2, 2 ; panneau "CHANNELS" avec telegram, imessage, discord, fakechat ; vidéo en pause à 0:00.
- `shots\s2-ch09.png`, chapitre 09, timestamp 1058 : onglets "HEADLESS" à "SETTINGS", sous-barre "MISSION.CONTROL" avec "RADAR", "CHARTS", "MESH ONLINE" ; blocs "TOKENS TOTAL 2.1M", "COST TOTAL $12.88", "AGENTS TURNS 13 / 152" ; graphique "MISSIONS CUMULATIVE COST BY DAY" ; tableau "COST & TOKENS BY AGENT".
- `shots\s1-page-haut.png`, chapitre s1-page, timestamp 0 : hero avec kanban Backlog, Running, Review, Done ; cartes assignées à un agent avec skill et budget ; déplacement au fil des runs ; terminal avec "task #418 moved to review".
- `shots\s1-v1-t180.png`, chapitre S1 video1, timestamp 180 : graphe "MAIN ORCHESTRATOR" avec 7 agents ; schéma "ARCHITECTURE 3 COUCHES" avec `spawn(claude, args)` et `stream-json`.
- `shots\s2-ch01.png`, chapitre 01, timestamp 0 : lecteur noir avec indicateur de chargement, aucun dashboard ni kanban affiché ; infirme "dashboard", "mission control", "kanban", "skills", "routines" sur cet écran.
- `shots\s2-ch07.png`, chapitre 07, timestamp 866 : chat "_main" avec historique horodaté, panneau peers, bandeau "6 IN 6 OUT 19 PEERS 44M UP" ; aucun chiffre tokens, coûts, missions ou dashboard sur cet écran.
- `shots\s2-ch10.png`, chapitre 10, timestamp 1124 : page AGENT.OS sans système de gestion d'agence sur cet écran.
- Base OpenCode, exécution propre en `mode=ro` le 2026-11-25 : `SELECT name FROM sqlite_master WHERE type='table' AND name IN ('session','session_v2','todo','project','carte','transition')` renvoie 4 lignes (`project`, `session`, `session_v2`, `todo`), donc `carte` et `transition` absentes ; `PRAGMA table_info(todo)` renvoie 7 colonnes (`session_id`, `content`, `status`, `priority`, `position`, `time_created`, `time_updated`), donc `agent`, `skill`, `budget_tokens`, `etat` absents ; taille mesurée 2890948608 octets ; tables `part` et `message` non ouvertes.
