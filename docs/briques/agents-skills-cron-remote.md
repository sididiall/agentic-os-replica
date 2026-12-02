# Brique agents, skills, cron, remote

Projet : `agentic-os-replica`. Date : 2026-11-25. Source : phase Observer (captures S2 ch01-ch11, S1 v1-t180, page S1).

## 1. Ce que fait la cible

- La cible affiche un graphe d'agents avec un noeud central "MAIN ORCHESTRATOR" et sept satellites nommés avec un rôle ("CODE-REVIEW CRITIC", "CONTENT-CREATOR RESEARCHER", "AUDIENCE BUILDER", "OPS CRITIC", "AIRBNB MEMORY", "BRANCH-MERGE ANALYST", "CODE-HELPER BUILDER").
- La cible affiche un panneau "AGENT // INSPECT" avec "ROLE", "STATUS IDLE", des lignes de logs ("content-creator completed / success") et trois boutons "RUN TASK", "ADD AGENT", "REMOVE".
- La cible exécute les tâches en deux modes nommés "PRINT" et "TMUX" : "PRINT" montre la commande `claude -p run task --output-format stream-json` et des lignes de type `assistant`, `tool_use`, `usage`, `result` ; "TMUX" montre `tmux attach -t mos-agent-42` et un bloc "Claude Code 2.1.249".
- La cible décrit son architecture en trois couches : couche 1 "NAVIGATEUR/UI (Next.js, Tauri, Mobile, claude.ai)", couche 2 "BACKEND NODE (Orchestrator/cockpit, spawn(claude, args))", couche 3 "CLAUDE CODE CLI ($ claude, commande claude -p mission --output-format stream-json)", avec un flux "EVENTS JSON (tool_use, session_id, usage, result)" et une liaison "HTTP / SSE" entre UI et backend.
- La cible sépare "LE COCKPIT VIT ICI" (couche 2 : auth, permissions, UI, workflow) et "L'AGENT VIT ICI" (couche 3 : notif, tools, agents), avec l'annotation "MEME ARCHITECTURE EN LOCAL OU SUR VPS".
- La cible expose trois produits nommés "OPENCLAW" ("Connecter des providers, des canaux et des outils"), "HERMES" ("Un agent généraliste avec mémoire, skills, outils et plusieurs surfaces") et "AGENTIC OS" ("Piloter Claude Code comme runtime et adapter cockpit au workflow réel"), avec pour "AGENTIC OS" les puces "print + tmux interactif", "formats .claude natifs", "base de code modifiable".
- La cible affiche une carte "AGENTS" avec le texte "Agents & sous-agents", "Crée, clone, supprime. Modèle par agent (Opus / Sonnet / Haiku), claude.md dédié, mémoire persistante, permission mode".
- La cible affiche une carte "SKILLS" avec le texte "Registre de skills .md", "Tes skills en markdown, scope user / projet / global, éditeur intégré et lancement radial sur n'importe quel agent".
- La cible affiche une carte "GRAPH" avec le texte "Topologie vivante des agents et de leurs échanges. Drag, pin, inspection".
- La cible affiche un terminal "agent.os - orchestrator" avec les lignes "start --mode tmux", "claude code detected plan max 20x", "6 agents restored from mesh", "spawn researcher --model opus --skill web-research", "task #418 moved to review", "cron 3 routines armed".
- La cible affiche une zone "REMOTE" décrite comme "sessions tmux sur machine ou VPS, navigateur mobile, bot Telegram bidirectionnel", et une zone "TOKENS" décrite comme "suivi par agent, session, skill, garde-fous max turns permission mode timeout budget".
- La cible affiche un chat "_main _MAIN ORCHESTRATOR IDLE" avec "RUNTIME: -P HEADLESS", "SESSION: NON DEMARREE", "ADMIN", des compteurs "6 IN 6 OUT 19 PEERS 44M UP", des boutons "show tools", "clear", "reset all", un panneau "// PEERS" listant huit pairs avec un rôle ("agent-sync RESEARCHER", "airbnb BUILDER", "audience CRITIC", "branch-merge MEMORY", "ceo TOOLS", "code-helper BUILDER", "code-review CRITIC", "commit-create BUILDER") et un champ "message _main... (enter to send . shift+enter newline)" avec la mention "HISTORY PERSISTS - LOCALSTORAGE".
- La cible affiche un tableau comparatif "natif Claude Code, abonnement Max sans surcoût, code source modifiable, agents illimités, VPS tmux remote" face à deux colonnes "HERMES" et "OpenClaw".
- La cible affiche un prix "licence complète 199 euros une fois" et un pack "AGENT.OS + SHIP-SAAS.NOW 398 euros une fois", avec la mention "Prérequis : un abonnement Claude avec Claude Code (Pro ou Max)" et "AGENT.OS ne rajoute aucune couche de facturation".

## 2. Ce qu'OpenCode porte déjà

- Dossier `C:\Users\sidi\.config\opencode\agents\` : 113 entrées lues, dont `hermes-bridge.md`, `manager.md`, `engineering-prompt-engineer.md`, `automation-governance-architect.md`. Le modèle par agent se règle dans `C:\Users\sidi\.config\opencode\opencode.jsonc:266-292` (blocs `agents.explore`, `agents.general`, `agents.build` avec `model` et `temperature`).
- Dossier `C:\Users\sidi\.config\opencode\agent\` : 4 fichiers (`codebase-analyzer.md`, `codebase-locator.md`, `thoughts-locator.md`, `web-search-researcher.md`). Contenu orienté exploration, sans champ modèle par agent.
- Dossier `C:\Users\sidi\.config\opencode\skills\` : 26 dossiers (`brag-slim`, `brag`, `caveman`, `design`, `diagram-design`, `eod-wrapup`, `faceless-explainer`, `graphify`, `hyperframes-keyframes`, `hyperframes-registry`, `hyperframes-studio`, `media-use`, `meeting-scheduler`, `morning-briefing`, `motionmaxxing`, `openproject-bootstrap`, `reverse-any-video`, `sentry-debug-issue`, `sentry`, `simplify`, `style-sampling`, `superhuman-mail`, `ui-styling`, `ui-ux-pro-max`, `worktrees`). Aucun registre `.md` avec scope user / projet / global exposé en UI.
- Recherche `skill` dans `C:\Users\sidi\.config\opencode\agents\` : 20 occurrences, toutes au sens "compétence humaine" ou "skill.md" de découverte (ex. `aeo-foundations.md:29`), aucune directive "scope user / projet / global" ni "lancement radial".
- Planificateur réel : `C:\Users\sidi\.config\opencode\scheduler\scopes\` contient 4 scopes (`ai-ecosystem-0504a1917d9b`, `ai-ecosystem-477d1bd4bf8`, `neotech-lab-site-caf945439d61`, `sidi-ae60c2bf5824`). Le fichier `C:\Users\sidi\.config\opencode\scheduler\scopes\sidi-ae60c2bf5824\jobs\sync-portail-openproject.json:1-26` porte `scopeId`, `slug`, `schedule` (`0 20 * * *`), `workdir`, `timeoutSeconds` (900), `prompt`, `invocation.command` (`opencode run -- ...`), `lastRunAt`, `lastRunExitCode` (0), `lastRunStatus` (`success`).
- Relais distant réel : `C:\Users\sidi\.config\openchamber\settings.json:109-112` porte `privateRelay.enabled` (true) et `privateRelay.relayUrl` (`wss://relay.openchamber.dev/ws`). Le même fichier porte `permissionAutoAccept.sessions` avec plus de 100 entrées `ses_*` en mode `safety`/`ask`/`auto` (`settings.json:125-330`), et `sidebarSessionGroupingMode` (`by-worktree`).
- Sessions et coûts en base : table `session` lue en `mode=ro` (voir section 5). Colonnes `id`, `agent`, `model`, `cost`, `tokens_input`, `tokens_output`, `tokens_cache_read` déjà présentes selon `docs/trd.md:23-28`.

## 3. Écart mesuré

- Il manque un registre de skills `.md` avec scope user / projet / global visible et éditable : les 26 dossiers de `skills\` existent sur disque, sans écran de registre ni lancement radial.
- Il manque un `claude.md` dédié par agent exposé dans l'interface : les fichiers de `agents\` existent, sans champ "modèle par agent (Opus / Sonnet / Haiku)" ni "mémoire persistante" affichés.
- Il manque des routines armées visibles ("cron 3 routines armed") : le planificateur porte des jobs JSON (`sync-portail-openproject.json:5` avec `schedule`), sans écran de routines ni armement visible.
- Il manque un remote mobile + bot Telegram bidirectionnel avec approbations : `privateRelay` (`settings.json:109-112`) porte un relais WebSocket, sans bot Telegram, sans bouton d'approbation à distance.
- Il manque un mode double "PRINT" (headless, `stream-json`) / "TMUX" (`tmux attach`) piloté depuis une carte kanban avec skill et budget : la base `session` porte `agent` et `model`, sans colonne `skill`, sans colonne `budget`, sans table `carte`.
- Il manque un panneau "PEERS" avec rôles ("RESEARCHER", "BUILDER", "CRITIC", "MEMORY", "TOOLS") et un chat "_main" avec compteurs "IN / OUT / PEERS / UP" : aucune route du pont prévu (`docs/trd.md:99-112`) ne rend ces objets.

## 4. À construire

- Rien en v1 pour cron-UI, Telegram, graphe force-directed, packaging VPS : refus explicite dans `C:\Users\sidi\neotechlab\agentic-os-replica\docs\prd.md:27` ("Hors périmètre v1, par décision explicite : authentification, multiuser, Telegram, graphe Obsidian, cron dans l'interface, packaging VPS") et `prd.md:68-74` (ne pas remplacer le runtime, ne pas exposer sur internet, ne pas construire de graphe force-directed en v1).
- Porter en B1 les seuls champs kanban que la cible exige pour cette brique : `carte.agent`, `carte.skill`, `carte.budget_tokens`, `carte.session_id` selon `C:\Users\sidi\neotechlab\agentic-os-replica\docs\trd.md:53-67`, avec le graphe de transitions `NEXT` (`trd.md:85-93`) et 409 sur transition refusée.
- Porter en B2/B3 les lectures par agent et par skill : `GET /api/agents` (agents connus, sessions, coût cumulé) et `GET /api/conso` (coût par agent, par modèle, par jour, tokens séparés) selon `trd.md:99-112`, avec requêtes de contrôle P1-P4 (`trd.md:122-143`).
- Pour un besoin futur hors v1 : exposer les jobs du planificateur (`scheduler\scopes\<scope>\jobs\*.json`) en lecture seule via le pont, sans écriture hors `agentic-os-replica/data/kanban.db` (`trd.md:49-51`). Aucune écriture dans `opencode.db`.

## 5. Preuve

- Captures portant la brique :
  - `shots\s2-ch04.png`, `timestamp` 344 : slide "TROIS PRODUITS. TROIS PRIORITES.", cartes "01 / GATEWAY : OPENCLAW", "02 / GENERAL AGENT : HERMES", "03 / CLAUDE CODE FIRST : AGENTIC OS", puces "print + tmux interactif", "formats .claude natifs", "base de code modifiable".
  - `shots\s2-ch05.png`, `timestamp` 513 : slide "HEADLESS OU INTERACTIF.", cartes "PRINT" (`$ claude -p run task --output-format stream-json`, lignes `assistant`, `tool_use`, `usage`, `result`) et "TMUX" (`$ tmux attach -t mos-agent-42`, "Claude Code 2.1.249").
  - `shots\s2-ch07.png`, `timestamp` 866 : chat "_main _MAIN ORCHESTRATOR IDLE", "RUNTIME: -P HEADLESS HEADLESS", "6 IN 6 OUT 19 PEERS 44M UP", panneau "// PEERS" (huit pairs avec rôles), champ "message _main...".
  - `shots\s2-ch10.png`, `timestamp` 1124 : cartes "AGENTS / Agents & sous-agents / Modèle par agent (Opus / Sonnet / Haiku), claude.md dédié, mémoire persistante", "SKILLS / Registre de skills .md / scope user / projet / global", "GRAPH / Topologie vivante", bloc "CONSOMMATION / TOKENS / SESSION / 658.7k".
  - `shots\s1-v1-t180.png`, `timestamp` 180 : schéma "ARCHITECTURE 3 COUCHES", "COUCHE 2 BACKEND NODE (Orchestrator/cockpit, spawn(claude, args))", "COUCHE 3 CLAUDE CODE CLI", "FLUX EVENTS JSON (tool_use, session_id, usage, result)", "HTTP/SSE", "LE COCKPIT VIT ICI", "L'AGENT VIT ICI", graphe "MAIN ORCHESTRATOR" + 7 agents, boutons "RUN TASK, ADD AGENT, REMOVE".
  - `shots\s1-page-haut.png`, `timestamp` 0 : hero "agents, sous-agents, modèles, skills, cron, kanban, mission control", terminal "spawn researcher --model opus --skill web-research", "cron 3 routines armed", "task #418 moved to review".
- Captures ne portant pas la brique (écart confirmé par l'absence) :
  - `shots\s2-ch01.png`, `timestamp` 0 : lecteur YouTube en chargement, aucun dashboard, briques "dashboard, mission control, kanban, skills, routines" infirmées sur cette capture.
  - `shots\s2-ch06.png`, `timestamp` 680, et `shots\s2-ch08.png`, `timestamp` 973 : lecteur à `0:00 / 20:17` avec spinner, seek 680 s et 973 s non appliqué, aucun écran AGENT.OS observable.
  - `shots\s2-ch02.png`, `timestamp` 0 : miniature YouTube en pause à `0:00`, panneaux "BACKLOG / OVERDUE" et "CHANNELS" flous, illisibles, non repris comme preuve.
- Base OpenCode, exécution propre du 2026-11-25 en `mode=ro`, sans toucher `part` ni `message` :
  - Requête `SELECT COUNT(*), ROUND(SUM(cost),4) FROM session` : résultat `(941, 67.1637)`, identique à `docs/trd.md:149` (P1 : 941 sessions, 67,1637 $).
  - Requête `SELECT COALESCE(agent,'(inconnu)'), COUNT(*) FROM session GROUP BY 1 ORDER BY 2 DESC LIMIT 5` : résultat `[('build', 338), ('orchestrator', 105), ('hermes-bridge', 98), ('brainstormer', 56), ('codebase-locator', 54)]`, tête identique à `docs/trd.md:150` (P2 : `build` 338, `orchestrator` 105, `hermes-bridge` 98).
  - Script : `C:\Users\sidi\AppData\Local\Temp\opencode\ro_check.py`, base ouverte avec `file:...?mode=ro` (`sqlite3.connect(..., uri=True)`), aucune écriture.
- Fichiers relevés : `C:\Users\sidi\.config\opencode\scheduler\scopes\sidi-ae60c2bf5824\jobs\sync-portail-openproject.json:1-26`, `C:\Users\sidi\.config\openchamber\settings.json:109-112`, `C:\Users\sidi\.config\opencode\opencode.jsonc:266-292`, `C:\Users\sidi\neotechlab\agentic-os-replica\docs\prd.md:27`, `C:\Users\sidi\neotechlab\agentic-os-replica\docs\trd.md:53-67`.
