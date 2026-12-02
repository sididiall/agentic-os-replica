# Reprise des captures s2-ch01, s2-ch06, s2-ch08

Date : 2026-11-25. Vidéo : https://www.youtube.com/watch?v=ofTJXYQQbAg (durée 1216,5 s).
Cause de l'échec précédent : vidéo non chargée (0:00 / 20:17, readyState 0), seek sans effet.
Correctif : attente du chargement (readyState 4 vérifié) avant chaque seek direct par `currentTime`.

## ch01 — cible 0 s, atteinte 7,1 s

- Méthode : `opencli browser open --session fix01 <url>`, vérification
  `document.querySelector('video').readyState` = 4, puis
  `document.querySelector('video').currentTime = 0`, pause, screenshot.
- Vérification : `JSON.stringify({t, rs, paused})` → t=7,127, rs=4, paused=true.
- Écart : +7,1 s (à l'intérieur de la tolérance de 10 s).
- Capture : `shots\s2-ch01.png`, vidéo chargée, non noire.
- Contenu (10 lignes max) : interface AGENT.MESH / LIVE TOPOLOGY v0.4.2,
  graphe d'agents (MAIN ORCHESTRATOR, AGENT-SYNC, AIRBNB, AUDIENCE,
  COMMIT-CREATE, BRANCH-MERGE, CEO, CODE-REVIEW, CODE-HELPER),
  onglets P HEADLESS MESH DASHBOARD AGENTS MISSIONS KANBAN SKILLS GRAPHIFY
  ROUTINES SETTINGS, boutons RUN TASK / ADD AGENT / REMOVE, présentateur
  à droite, titre « Ton Hermes sur mesure : un OS 100 % personnalisable ».

## ch06 — cible 680 s, atteinte 680,0 s

- Méthode : session fix06, readyState = 4, `currentTime = 680`, screenshot
  (vidéo déjà en pause, aucun seek alternatif nécessaire).
- Vérification : `JSON.stringify({t, rs, paused})` → t=680, rs=4, paused=true.
- Écart : 0 s.
- Capture : `shots\s2-ch06.png`, vidéo chargée, non noire.
- Contenu (10 lignes max) : éditeur « edit · airbnb — AIRBNB ORCHESTRATOR ·
  CC SUBAGENT CONFIG », fichier CLAUDE.MD (84 LINES), prompt système français
  (« Tu es **airbnb**, l'assistant hôte de Mike pour ses locations courte
  durée »), source de vérité `.mos/agents/airbnb/{SOUL,IDENTITY,USER,AGENTS,
TOOLS,HEARTBEAT}.md`, sections Mission, Plateformes & contexte (Airbnb,
  Booking, iCal, templates, cleaner, FR/EN/ES/DE), Style, Triage messages,
  boutons SUPPRIMER / RESET / SAVE, présentateur à droite.

## ch08 — cible 973 s, atteinte 982,7 s

- Méthode : session fix08, readyState = 4, `currentTime = 973`, pause,
  screenshot. Le seek direct a fonctionné (lu à 979,0 s juste après),
  la vidéo jouait encore pendant la mise en pause (+3,7 s).
- Vérification : après pause `JSON.stringify({t, paused})` →
  t=982,665, paused=true.
- Écart : +9,7 s (à l'intérieur de la tolérance de 10 s).
- Capture : `shots\s2-ch08.png`, vidéo chargée, non noire.
- Contenu (10 lignes max) : slide AGENT.MESH / LIVE TOPOLOGY DECK 01,
  titre « CE PRODUIT N'EST PAS POUR TOUT LE MONDE », radar CLAUDE CODE /
  PRIVÉ / RÉPÉTITION / CONTRÔLE / CUSTOM, panneau FIT (agence ou
  indépendant premium, déjà sur Claude Code), mention « UN OUTIL GÉNÉRIQUE
  SUFFIT », pagination 19/22, présentateur à droite.

## Notes

- `opencli browser wait --session … --time 8` : option inconnue
  (`commander.unknownOption`, suggère `--timeout`) ; remplacé par
  `Start-Sleep` côté PowerShell + lecture `readyState`.
- Aucune capture noire : les trois images ont été relues visuellement.
- Périmètre respecté : seuls `shots\s2-ch01.png`, `shots\s2-ch06.png`,
  `shots\s2-ch08.png` et ce fichier ont été écrits.
