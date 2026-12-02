# Brique consommation — fiche Comprendre

Source : phase Comprendre, PRD B3 (US-3.1, US-3.2, US-3.3), TRD sections 2, 4, 5.
Base : `C:\Users\sidi\.local\share\opencode\opencode.db`, ouverte en `mode=ro`.
Tables `part` et `message` : jamais parcourues.

## 1. Ce que fait la cible

- La vue "MISSION.CONTROL" affiche un bloc "TOKENS TOTAL" avec la part entrée, la part sortie et la part lue en cache.
- La vue "MISSION.CONTROL" affiche un bloc "COST TOTAL" avec un coût par exécution, un nombre d'exécutions et un taux de réussite.
- La vue "MISSION.CONTROL" affiche un tableau "COST & TOKENS BY AGENT" qui ventile le coût et les tokens par agent.
- La vue "MISSION.CONTROL" affiche une courbe "MISSIONS CUMULATIVE COST BY DAY" qui cumule le coût par jour.
- La page produit affiche un bloc "CONSOMMATION" avec un graphique "TOKENS / SESSION", une valeur de session, un plan, un coût API et une fenêtre de réinitialisation.
- La page produit affiche la mention "max turns", "permission mode", "timeout" et "budget par routine" comme garde-fous.
- La page produit affiche la mention de pilotage sur la machine ou le VPS sans couche de facturation ajoutée.

## 2. Ce qu'OpenCode porte déjà

- Dossier de base : `C:\Users\sidi\.local\share\opencode\opencode.db` (2 890 948 608 octets, journal WAL de 17 283 432 octets au moment de la mesure).
- Table `session`, colonne `cost` (REAL, dollars) : porte le coût cumulé et les ventilations.
- Table `session`, colonnes `tokens_input`, `tokens_output`, `tokens_cache_read`, `tokens_cache_write`, `tokens_reasoning` (INTEGER) : portent les tokens séparés.
- Table `session`, colonne `agent` (TEXT, parfois nulle) : porte le regroupement par agent.
- Table `session`, colonne `model` (TEXT, JSON `{"id","providerID","variant"}`) : porte le regroupement par modèle après désérialisation côté pont.
- Table `session`, colonnes `time_created`, `time_updated` (INTEGER, millisecondes) : portent le regroupement par jour.
- Table `session_v2`, mêmes colonnes plus `fork_session_id`, `time_busy`, `time_idle`, `idle_outcome`, `metadata` : porte les sessions récentes.
- Table `todo` (`session_id`, `content`, `status`, `priority`, `position`, `time_created`, `time_updated`) : porte les activités d'une session.
- Table `project` (`id`, `directory`) : porte le regroupement par projet.

## 3. Écart mesuré

- La donnée de coût par agent, par modèle et par jour existe en base mais aucun écran local ne l'affiche.
- La séparation entrée, sortie, lecture de cache et écriture de cache existe en colonnes mais aucun écran local ne la rend en colonnes distinctes.
- Le classement des sessions les plus coûteuses se calcule par agrégat mais aucun écran local ne le propose avec lien vers le détail.
- La requête P4 sur `session` s'arrête au 2026-11-15 alors que `session_v2` contient 47 sessions le 2026-11-25 : l'écran doit afficher la date du dernier instantané et jamais "aujourd'hui".
- La colonne `tokens_reasoning` existe (13 518 098 au total) mais ne figure dans aucun bloc de la cible : son affectation reste à trancher sans l'additionner à une autre unité.

## 4. À construire

- Route `GET /api/conso?depuis=&jusqu=` qui renvoie le coût par agent, par modèle et par jour à partir d'agrégats sur `session` et `session_v2` sans jamais lire `part` ni `message`.
- Bloc par agent : sessions, coût cumulé, ordre décroissant de coût, total égal à la somme des lignes à 0,0001 $ près (US-3.1).
- Bloc par modèle : fournisseur et identifiant désérialisés depuis le JSON `model`, jamais par recherche de sous-chaîne (US-3.1).
- Bloc par jour : jour, sessions, coût, trié par jour décroissant, limité à 30 lignes (US-3.1).
- Bloc tokens : colonnes `tokens_input`, `tokens_output`, `tokens_cache_read`, `tokens_cache_write` séparées, aucune addition entre unités différentes (US-3.2).
- Bloc sessions les plus coûteuses : classement décroissant avec lien vers `GET /api/sessions/:id` (US-3.3).
- Bandeau : total sessions, coût cumulé, heure du dernier instantané, état vide "période sans donnée" quand la période ne contient aucune session (TRD section 5, US-2.3).
- Cache mémoire de 10 secondes sur `/api/conso`, invalidé par le rafraîchissement de l'instantané, objectif moins de 800 ms par écran (TRD section 7).

## 5. Preuve

Captures :

- `C:\Users\sidi\neotechlab\agentic-os-replica\shots\s2-ch09.png`, chapitre 09, t=1058 s : "MISSION.CONTROL", "TOKENS TOTAL 2.1M" avec "in 268.1k", "out 65.8k", "1.6M CACHE READ 86% CACHED" ; "COST TOTAL $12.88" avec "~$0.9198 / run", "20 RUNS", "82% OK" ; "AGENTS TURNS 13 / 152 turns total" ; courbe "MISSIONS CUMULATIVE COST BY DAY" du 08-18 au 08-23 ; tableau "COST & TOKENS BY AGENT".
- `C:\Users\sidi\neotechlab\agentic-os-replica\shots\s2-ch10.png`, chapitre 10, t=1124 s : bloc "CONSOMMATION", titre "Exploite ta souscription Max jusqu'au bout.", graphique "TOKENS / SESSION", valeur "658.7k", "PLAN MAX 20+", "COUT API $0.00", "FENETRE 5h" ; puces "Suivi tokens et debit par agent, par session, par skill lance" et "Garde-fous : max turns, permission mode, timeout, budget par routine".
- `C:\Users\sidi\neotechlab\agentic-os-replica\shots\s1-page-haut.png` et corps extrait (8 405 caractères) : section tokens "suivi par agent, session, skill" et "aucune cle API tierce".
- `C:\Users\sidi\neotechlab\agentic-os-replica\shots\s2-ch07.png`, chapitre 07, t=866 s : contre-preuve, interface "_main" sans chiffre de tokens ni de coûts (briques "tokens", "couts" infirmées sur cet écran).

Requêtes de contrôle, exécutées le 2026-11-25 en `mode=ro` (`sqlite3.connect(f"file:{db}?mode=ro", uri=True)`), sans `part` ni `message` :

- P1 total : 941 sessions, 67,1637 $, 351 356 905 entrée, 17 220 921 sortie, 5 293 790 217 lus en cache (plus 205 924 écrits en cache et 13 518 098 de raisonnement). Égal au TRD à l'unité près.
- P2 par agent (tête) : `hermes-bridge` 98 sessions et 35,4191 $ ; `build` 338 et 14,3857 $ ; `orchestrator` 105 et 5,9779 $ ; `brainstormer` 56 et 3,3078 $. Égal au TRD.
- P3 par modèle (tête) : `deepseek/deepseek-flash` 111 et 22,3346 $ ; `deepseek/deepseek-v4-flash-vision-exp` 262 et 17,2931 $ ; `opencode-go/muse-spark-1.3-contributor` 111 et 9,6094 $. Égal au TRD. 43 couples fournisseur/modèle au total.
- P4 par jour (tête) : dernier jour 2026-11-15, 1 session, 0,0 $. Égal au TRD. Requête : `SELECT date(time_created/1000,'unixepoch','localtime') AS jour, COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout FROM session GROUP BY 1 ORDER BY 1 DESC LIMIT 30`.
- P4-bis : `MAX(time_created)` sur `session` vaut 1794779451886, soit 2026-11-15 21:50:51 en heure locale. La conversion d'horodatage est correcte.
- P4-ter : `session_v2` contient 1 029 sessions, `MAX(time_created)` le 2026-11-25 16:49:15, dont 47 sessions le 2026-11-25. Les sessions postérieures au 2026-11-15 se trouvent dans `session_v2` (P1-v2 : 1 029 sessions, 52,6161 $). L'anomalie P4 du TRD vient de la double table, pas d'une conversion fautive.
- Intégrité : toutes les connexions ont utilisé `mode=ro` (`uri=True`), aucune requête d'écriture émise par nos scripts, `part` et `message` jamais ouvertes. Le fichier reste modifié en arrière-plan par OpenCode lui-même (`session_v2` jusqu'à 2026-11-25 16:49:15), donc sa date de modification a avancé pendant la mesure : la preuve d'absence d'écriture de notre part est la nature `ro` des connexions, pas une empreinte identique.
