# Conception — mission control

Version 1.0, 2026-11-25. Projet `agentic-os-replica`. Sujet : mission control (B2). Sources : fiches `docs/briques/*.md`, PRD, TRD, `docs/api/pont.yaml`, `docs/ui-contrat.md`, `docs/plan-test.md`.

## 1. But de la conception

Manque comblé, repris de `docs/briques/kanban-mission-control.md` §3 :

- B2-1 : aucun écran liste des agents avec sessions et coût dans OpenCode.
- B2-2 : aucun écran sessions actives avec ouverture vers détail agent, modèle, début, durée.
- B2-3 : aucun état vide explicite du type « aucune session » ou « agent sans session ».

La conception fournit la lecture seule qui répond en moins de cinq secondes aux trois questions de `docs/ui-contrat.md` §1 : quel agent, dans quel état, quelle action possible (ouvrir la session, réessayer). Elle couvre PRD B2 US-2.1 à US-2.3, sans écrire dans `opencode.db`.

## 2. Contraintes reçues

Recopiées du TRD, avec numéro de section. Toute contradiction = refus.

- TRD §1 : runtime = OpenCode. Aucun agent, orchestrateur ou clé API ajouté. Toute fonctionnalité exigeant d'écrire dans `opencode.db` est refusée par conception ; si le besoin l'exige, la conception s'arrête et le besoin est signalé.
- TRD §2.1 : lecture de `session`, `session_v2`, `todo`, `project`. Colonnes lues §4. Interdit : parcours de `part` (173 239 lignes) et `message` (44 687), sous aucun prétexte. `model` est un JSON texte `{"id","providerID","variant"}` désérialisé côté pont, jamais de recherche de sous-chaîne. `agent` est une chaîne simple, parfois nulle. `cost` est un réel en dollars, `tokens_*` des entiers.
- TRD §2.2 : ouverture `new Database(dbPath, { readonly: true, fileMustExist: true })`. Repli instantané si WAL inaccessible : `VACUUM INTO` vers `%TEMP%\opencode-snapshot.db`, rafraîchi au plus toutes les 5 minutes, mention explicite du retard. Empreinte SHA-256 de `opencode.db` au démarrage et en fin de suite de test.
- TRD §3 : base `http://127.0.0.1:7799`, écoute boucle locale uniquement. Enveloppe `{ ok, data?, errors? }`. Codes 400, 404, 409, 429, 500 avec identifiant de corrélation seul en 500.
- TRD §4 : requêtes P1-P4 = vérité. Valeurs de référence du 2026-11-25 : P1 941 / 67,1637 $, P2 tête `hermes-bridge` 98 / 35,4191 $, P3 tête `deepseek/deepseek-flash` 111 / 22,3346 $, P4 tête 2026-11-15 1 session 0,0 $. Anomalie P4 tranchée par fiche consommation §5 : sessions récentes dans `session_v2` (1 029 sessions, max 2026-11-25 16:49:15). L'écran affiche la date du dernier instantané, jamais « aujourd'hui ».
- TRD §5 + `docs/ui-contrat.md` §2-§7 : zones §3 de cette conception ; états chargement / vide / erreur / périmé / repli ; paliers 320, 390, 768, 1024, 1440 px ; aucun défilement horizontal de page ; tableau large en conteneur défilant ; zones tactiles ≥ 44 px ; 1 colonne kanban sous 768, 2 de 768 à 1024, 4 au-delà ; aucune information par la seule couleur (libellé + forme) ; contraste AA ; focus clavier visible ; une seule police système ; chiffres tabulaires alignés à droite ; transition ≤ 150 ms ; lecture seule ; aucune 3D, aucun canvas animé, aucune carte force-directed ; aucun graphique sans axe nommé ni unité.
- TRD §6 : requêtes préparées, aucun nom de colonne construit depuis l'entrée ; écoute `127.0.0.1` refus si adresse non locale ; Origin allow-list fail-closed, 403 `forbidden_origin` ; rate-limit 100/min global, 20/min POST ; erreurs sans chemin, sans SQL, sans contenu de base.
- TRD §7 : agrégats uniquement avec `LIMIT` ; cache mémoire 10 s sur `/api/conso` invalidé par rafraîchissement instantané ; objectif < 800 ms par écran sur base réelle.
- TRD §10 : journal une ligne par requête (méthode, route, code, durée ms), jamais de contenu ; compteurs dans `/health` (requêtes, durée médiane, âge instantané).
- Maison (PRD §6) : fichiers 200-400 lignes, fonctions < 50 lignes, immutabilité (`return {...}`), secrets en variable d'environnement uniquement.

## 3. Structure

Trois fichiers. Patrons réutilisés : `socle/src/server.js:14` (rate-limit Fastify) et `socle/src/server.js:81-95` (Origin allow-list fail-closed, enveloppe `{ok:false}`) ; `tickets/src/store.js:14-25` (graphe `NEXT` + `canTransition`) comme référence de style pour les gardes, sans graphe d'écriture ici (lecture seule) ; `carte-poles/index.html` comme patron de lecture d'écran (grille + panneau latéral, police système) sans son moteur 3D, rejeté au §7.

- `pont/src/lecture.js`, cible ~250 lignes. Responsabilité : ouvrir la base en readonly, gérer le repli instantané, exécuter P1-P4 et les lectures sessions, désérialiser `model`, calculer l'âge de l'instantané. Aucun HTTP. Fonctions < 50 lignes, objets neufs retournés, aucune mutation d'entrée.
- `pont/src/routes-lecture.js`, cible ~200 lignes. Responsabilité : `GET /health`, `GET /api/agents`, `GET /api/sessions`, `GET /api/sessions/:id`, `GET /api/conso`. Validation query (`agent`, `limite` 1-200 défaut 50, `depuis`/`jusqu` dates), enveloppe constante, erreurs sans fuite. Réutilise le montage rate-limit et Origin de `socle/src/server.js`.
- `web/index.html`, cible ~350 lignes, fichier unique, sans framework, sans build npm, servi par le pont. Responsabilité : bandeau, liste agents, sessions actives, inspecteur, résumé conso, états. Aucun accès base direct, `fetch` seul. Aucune 3D.

## 4. Données

Aucune table créée. Aucun index créé. Lecture seule sur le schéma réel (TRD §2.1) :

- `session(id, parent_id, slug, title, directory, agent, model, cost, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write, time_created, time_updated, time_archived)`.
- `session_v2` : mêmes colonnes plus `fork_session_id, time_busy, time_idle, idle_outcome, metadata`.
- `todo(session_id, content, status, priority, position, time_created, time_updated)`.
- `project(id, directory)`.

Requêtes prévues, préparées, avec `LIMIT`, sans `part` ni `message` :

```sql
-- P1 total (TRD §4)
SELECT COUNT(*), ROUND(SUM(cost),4), SUM(tokens_input), SUM(tokens_output), SUM(tokens_cache_read) FROM session;
-- P2 par agent
SELECT COALESCE(agent,'(inconnu)'), COUNT(*), ROUND(SUM(cost),4) FROM session GROUP BY 1 ORDER BY 3 DESC;
-- P3 par modèle
SELECT json_extract(model,'$.providerID'), json_extract(model,'$.id'), COUNT(*), ROUND(SUM(cost),4)
FROM session WHERE model IS NOT NULL GROUP BY 1,2 ORDER BY 4 DESC;
-- P4 par jour
SELECT date(time_created/1000,'unixepoch','localtime'), COUNT(*), ROUND(SUM(cost),4)
FROM session GROUP BY 1 ORDER BY 1 DESC LIMIT 30;
-- Sessions actives : session_v2 triée par time_updated DESC, filtre agent optionnel, LIMIT 50 défaut
SELECT id, agent, model, cost, tokens_input, tokens_output, tokens_cache_read, time_created, time_updated
FROM session_v2 ORDER BY time_updated DESC LIMIT 50;
-- Détail : session_v2 par id + todo par session_id ORDER BY position
```

KPI affichés (PRD §7, US-2.1) : total sessions, coût cumulé à 4 décimales, date et heure du dernier instantané ; par agent : sessions, coût, dernière activité ; sessions actives : agent, modèle, début, durée. Somme des lignes par agent égale P1 à 0,0001 $ près.

## 5. Contrat

Aligné sur `docs/api/pont.yaml`. Écoute `127.0.0.1:7799`.

| Méthode | Route                          | Opération `pont.yaml` | Sortie                                                                           |
| ------- | ------------------------------ | --------------------- | -------------------------------------------------------------------------------- |
| GET     | `/health`                      | `lireSante`           | `{ok:true, data:{base, instantaneAgeSec, requetes, dureeMedianeMs, modeRepli}}`  |
| GET     | `/api/agents`                  | `listerAgents`        | `[{agent, sessions, cout, derniereActivite}]` triés coût décroissant             |
| GET     | `/api/sessions?agent=&limite=` | `listerSessions`      | `[Session]` triées `time_updated` décroissant, `limite` 1-200 défaut 50          |
| GET     | `/api/sessions/:id`            | `lireSession`         | `Session` + `todo` récents ; 404 si inconnu                                      |
| GET     | `/api/conso?depuis=&jusqu=`    | `lireConsommation`    | `{totaux, parAgent, parModele, parJour}`, tokens `entree/sortie/cacheLu` séparés |

`Session = {id, parentId, titre, agent, modele, fournisseur, debut, fin, cout, tokens:{entree, sortie, cacheLu}}`. Erreurs : enveloppe `{ok:false, errors:[]}`, codes 400 validation, 404 inconnu, 429 limite, 500 identifiant de corrélation seul.

Zones de l'écran (`ui-contrat.md` §2) alimentées par ce contrat : bandeau (totaux + instantané), colonnes kanban avec compteurs (données kanban, rappel), inspecteur (agent sélectionné : sessions, coût, dernière activité, cinq sessions récentes), consommation (trois blocs par agent / modèle / jour). Carte kanban : titre, agent, priorité, budget consommé, bouton de déplacement.

## 6. Cas d'erreur

- Base absente → 500 message clair sans trace SQL, bouton « réessayer ».
- Ouverture WAL refusée → repli instantané actif, `modeRepli:true` dans `/health`, bandeau avec date de l'instantané et mention du retard.
- Période sans session → 200 tableau vide + « période sans donnée ».
- Aucune session en base → bandeau « aucune session enregistrée ».
- Agent sans session → inspecteur « agent sans session ».
- Colonne kanban vide → « aucune carte ».
- Session inconnue → 404 enveloppe `{ok:false, errors}`.
- `model` nul → agent classé `(inconnu)`, pas d'exception.
- `model.variant` nul → désérialisation OK, aucun plantage.
- Origin hors liste → 403 `forbidden_origin`.
- 21 POST en une minute → 429 au 21e ; 101 GET en une minute → 429.
- Route inconnue → 404 enveloppe `{ok:false, errors}`.
- Erreur 500 → aucune pile, aucun chemin de fichier.
- Écoute configurée hors boucle locale → refus au démarrage.

## 7. Alternatives rejetées

- Écrire un état `running` dans `opencode.db` : risque de corruption d'un historique de 2,89 Go pour un gain nul.
- Base Postgres locale : dépendance lourde pour un seul utilisateur, SQLite suffit.
- Écran 3D isométrique des agents : leçon `carte-poles` déjà apprise, 1 254 Ko pour un rendu jugé non propre, la lisibilité prime.
- Graphe force-directed des échanges : besoin de décision, pas de décor ; hors périmètre v1 par PRD §3.
- Reproduction de l'esthétique de la cible : on reproduit la fonction, pas le décor (PRD §5).
- Passage par l'API OpenCode plutôt que la base : l'API ne rend pas l'historique de coût par agent, la base le porte déjà.
- Temps réel WebSocket/SSE : fragile sur base WAL de 2,89 Go ; instantané ≤ 5 min + cache 10 s atteint < 800 ms sans complexité.
- Addition `tokens_reasoning` à une autre colonne : unités différentes, aucun sens ; colonne affichée séparément ou omise avec mention.

## 8. Tests attendus

Renvois vers `docs/plan-test.md`, sans identifiant inventé.

- Lecture : T-LEC-01 (P1 941 / 67,1637 $), T-LEC-02 (P2 tête `hermes-bridge` / `build`), T-LEC-03 (P3 tête), T-LEC-04 (somme = P1 à 0,0001 $), T-LEC-05 (`variant` nul), T-LEC-06 (`model` nul → `(inconnu)`), T-LEC-07 (empreinte identique avant/après), T-LEC-08 (écriture impossible, `readonly`), T-LEC-09 (base absente → 500 clair), T-LEC-10 (WAL refusé → repli, `modeRepli` vrai), T-LEC-11 (période vide → état vide explicite).
- HTTP : T-HTTP-01 (403 `forbidden_origin`), T-HTTP-02 (429 au 21e POST), T-HTTP-03 (429 GET), T-HTTP-04 (404 enveloppe), T-HTTP-05 (500 sans fuite), T-HTTP-06 (`pont.yaml` parse OpenAPI 3.1, toutes routes), T-HTTP-07 (écoute `127.0.0.1` seule).
- Interface : T-UI-01 (320/390/768/1024/1440 sans scroll horizontal de page), T-UI-02 (console zéro erreur), T-UI-03 (tableau en cadre défilant), T-UI-04 (vide explicite, pas de zéro seul), T-UI-05 (focus visible, ordre logique), T-UI-06 (aucune info par la seule couleur), T-UI-07 (date du dernier instantané, jamais « aujourd'hui »), T-UI-08 (chiffres = T-LEC-01).
- Refus global : sortie d'exécution collée par cas vert ; valeurs de référence non modifiées ; empreinte inchangée ; capture avec largeur annoncée.

## 9. Ce que la conception ne fait pas

- Aucune écriture dans `opencode.db`, aucune route d'action sur agents ou sessions : écrans mission control et consommation en lecture seule, sans bouton d'action.
- Pas d'arrêt de run, pas de pilotage `print`/`tmux`, pas de Telegram, pas de cron dans l'interface, pas de graphe force-directed, pas de packaging VPS, pas d'authentification : hors périmètre v1 (PRD §3), usage local boucle locale.
- Pas de 3D, pas de framework front, pas de build npm, pas d'ORM.
- Pas d'addition entre unités de tokens différentes ; `tokens_reasoning` non fusionné.
- Pas de « aujourd'hui » affiché : seule la date de l'instantané fait foi.
- Pas de secret, clé ou identifiant en dur.
