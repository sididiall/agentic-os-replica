# PRD — Réplique AGENT.OS sur OpenCode

Version 1.0, 2026-11-25. Porteur : Sidi Diall. Projet : `agentic-os-replica`.

## 1. Problème

AGENT.OS (Mike Codeur) est une interface web qui pilote Claude Code : kanban exécuté par des agents, mission control, suivi de consommation de tokens, routines planifiées, skills et sous-agents éditables. Son intérêt n'est pas le moteur, c'est la couche de pilotage posée au-dessus d'un agent en ligne de commande.

OpenCode fournit déjà le moteur équivalent : agents, sous-agents, skills, sessions, permissions, mémoire, planificateur, relais distant, et une base locale qui contient les coûts réels par session et par agent. Ce qui manque est exactement ce qu'AGENT.OS apporte : une surface où l'on voit ce que font les agents, où l'on décide quoi leur confier, et où l'on mesure ce qu'ils coûtent.

Constat de départ, mesuré sur ce poste : 941 sessions, 67,16 $ de coût cumulé, ventilation par agent et par modèle déjà présente en base. La donnée existe, l'écran n'existe pas.

## 2. Utilisateur

Une seule personne, le porteur du poste. Pas de compte, pas de session partagée, pas d'exposition réseau. L'outil remplace une habitude de lecture d'un terminal par une surface de décision.

## 3. Périmètre de la v1

Trois briques, dans cet ordre.

| #   | Brique           | Ce qu'elle résout                                                                   |
| --- | ---------------- | ----------------------------------------------------------------------------------- |
| B1  | Kanban agentique | Décider quoi faire, qui le fait, dans quel état c'est, sans tenir la liste de tête  |
| B2  | Mission control  | Voir l'état des agents et l'activité en cours, ouvrir un agent, arrêter un run      |
| B3  | Consommation     | Voir ce que coûte chaque agent, chaque session, chaque modèle, et où part le budget |

Hors périmètre v1, par décision explicite : authentification, multiuser, Telegram, graphe Obsidian, cron dans l'interface, packaging VPS.

## 4. User stories et critères d'acceptation

### B1 Kanban

**US-1.1** En tant qu'utilisateur, je crée une carte avec un titre, une description, une priorité et un agent assigné.
Acceptation : la carte apparaît en colonne Backlog ; le titre vide est refusé ; la priorité vaut `low`, `normal`, `high` ou `urgent`.

**US-1.2** En tant qu'utilisateur, je déplace une carte entre Backlog, Running, Review et Done.
Acceptation : chaque transition autorisée est acceptée, chaque transition interdite renvoie 409 avec le motif ; l'état final est relu après écriture.

**US-1.3** En tant qu'utilisateur, je vois l'historique d'une carte.
Acceptation : chaque changement d'état est horodaté avec l'état précédent et le suivant.

**US-1.4** En tant qu'agent, je peux déplacer une carte par l'API.
Acceptation : même endpoint que l'humain, même contrôle de transition, aucune route privilégiée.

### B2 Mission control

**US-2.1** En tant qu'utilisateur, je vois la liste des agents connus avec leur nombre de sessions et leur coût.
Acceptation : les chiffres affichés sont identiques à ceux d'une requête SQL directe en lecture seule, à la virgule près.

**US-2.2** En tant qu'utilisateur, je vois les sessions actives et je peux en ouvrir une.
Acceptation : l'ouverture mène au détail de la session, avec agent, modèle, début, durée.

**US-2.3** En tant qu'utilisateur, je vois un état vide explicite quand la base ne contient pas de session récente.
Acceptation : message clair, pas de tableau vide sans explication, pas de zéro trompeur.

### B3 Consommation

**US-3.1** En tant qu'utilisateur, je vois le coût par agent, par modèle et par jour.
Acceptation : somme des lignes égale le total ; total identique à la requête de contrôle.

**US-3.2** En tant qu'utilisateur, je vois la consommation en tokens séparée en entrée, sortie et lecture de cache.
Acceptation : quatre colonnes distinctes, aucune addition implicite entre unités différentes.

**US-3.3** En tant qu'utilisateur, je vois les sessions les plus coûteuses de la période.
Acceptation : classement décroissant, lien vers le détail de chaque session.

## 5. Non-objectifs

- Ne pas écrire dans la base d'OpenCode. Lecture seule stricte.
- Ne pas remplacer le runtime, ni ajouter une clé API tierce.
- Ne pas exposer l'outil sur internet.
- Ne pas reproduire l'esthétique de la cible. On reproduit la fonction, pas le décor.
- Ne pas construire de graphe force-directed en v1.

## 6. Contraintes

| Contrainte                                                    | Origine                         |
| ------------------------------------------------------------- | ------------------------------- |
| Windows 11, PowerShell 5.1                                    | environnement réel              |
| Base de 2,89 Go, ouverte en `mode=ro`                         | taille et sécurité de la donnée |
| Aucune écriture hors SQLite dédié au kanban                   | intégrité de la base OpenCode   |
| Fichiers de 200 à 400 lignes, fonctions de moins de 50 lignes | convention maison               |
| Immutabilité, pas de mutation en place                        | convention maison               |
| Secrets en variable d'environnement uniquement                | convention maison               |

## 7. KPI (GP-09)

| KPI                                                              | Cible v1                      | Mesure                              |
| ---------------------------------------------------------------- | ----------------------------- | ----------------------------------- |
| Écart entre chiffres affichés et requête SQL de contrôle         | 0                             | comparaison automatisée sur 3 jeux  |
| Nombre de cartes créées puis déplacées sans erreur de transition | 100 % des cas du plan de test | test d'intégration                  |
| Temps de réponse du pont sur la base réelle                      | moins de 800 ms par écran     | mesure locale                       |
| Écritures constatées dans `opencode.db`                          | 0                             | empreinte du fichier avant et après |
| Couverture des critères d'acceptation par un cas de test         | 100 %                         | revue du plan de test               |

## 8. Dépendances

- `better-sqlite3` et Fastify 5, déjà utilisés dans le projet `socle`.
- Patron de store atomique de `tickets/src/store.js`.
- Patron de lecture d'écran de `carte-poles`.
- OpenCLI pour la capture des sources.

## 9. Jalons

| Jalon                              | Sortie                                                | Date cible |
| ---------------------------------- | ----------------------------------------------------- | ---------- |
| J1 Documentation                   | PRD, TRD, ADR, contrats, briefs, plan de test         | 2026-11-26 |
| J2 Observation                     | Captures V1, V2, S1 et fiches briques                 | 2026-11-28 |
| J3 Kanban                          | B1 avec tests verts                                   | 2026-12-03 |
| J4 Mission control et consommation | B2 et B3                                              | 2026-12-08 |
| J5 Revue                           | Gates `wf_jeu_test`, `wf_decisions`, `wf_gate_record` | 2026-12-09 |

## 10. Risques

| Risque                                            | Impact                               | Parade                                                              |
| ------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------- |
| Chiffres affichés faux                            | perte de confiance, décision erronée | requête de contrôle partagée entre écran et test                    |
| Écriture accidentelle en base                     | corruption de l'historique           | ouverture `mode=ro`, empreinte avant et après                       |
| Requirement qui glisse vers le graphe et Telegram | v1 jamais livrée                     | non-objectifs écrits, refus explicite                               |
| Écran joli mais inutile                           | travail sans valeur                  | critère écrit avant maquette : quel agent, quel état, quelle action |

## 11. Définition de fini

Une brique est finie quand ses critères d'acceptation passent en test automatisé, que son écran est vérifié de 320 à 1440 px sans erreur console, que ses chiffres sont égaux à la requête de contrôle, et qu'un agent distinct l'a relue en listant les écarts.
