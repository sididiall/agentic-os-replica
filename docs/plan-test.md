# Plan de test

Projet `agentic-os-replica`. Chaque cas porte un identifiant, une entrée, une sortie attendue et le critère du PRD qu'il couvre. Un cas sans identifiant de critère est supprimé, pas discuté.

Outil : `node --test` en ESM, un fichier par zone (`tests/kanban.test.js`, `tests/lecture.test.js`, `tests/contrat.test.js`, `tests/interface.test.js`). Aucune dépendance de test externe.

## 1. Transitions du kanban (T-KAN)

Référence : `docs/trd.md` section 2.3, graphe `NEXT`.

| #        | De      | Vers    | Attendu                                    | Critère PRD |
| -------- | ------- | ------- | ------------------------------------------ | ----------- |
| T-KAN-01 | backlog | running | accepté, historique écrit                  | US-1.2      |
| T-KAN-02 | running | review  | accepté                                    | US-1.2      |
| T-KAN-03 | review  | done    | accepté                                    | US-1.2      |
| T-KAN-04 | done    | backlog | accepté, réouverture explicite             | US-1.2      |
| T-KAN-05 | running | backlog | accepté, retour arrière                    | US-1.2      |
| T-KAN-06 | review  | running | accepté, renvoi en correction              | US-1.2      |
| T-KAN-07 | backlog | review  | refusé 409 `transition_refusee`            | US-1.2      |
| T-KAN-08 | backlog | done    | refusé 409                                 | US-1.2      |
| T-KAN-09 | done    | running | refusé 409                                 | US-1.2      |
| T-KAN-10 | running | running | refusé 409                                 | US-1.2      |
| T-KAN-11 | running | done    | refusé 409, passage par review obligatoire | US-1.2      |
| T-KAN-12 | review  | backlog | refusé 409                                 | US-1.2      |

Test : les 16 couples d'états sont générés par boucle, six acceptés et dix refusés, un refus sans motif détaillé fait échouer le test.

## 2. Création et édition de carte (T-CARTE)

| #          | Entrée                                     | Attendu                                              | Critère PRD |
| ---------- | ------------------------------------------ | ---------------------------------------------------- | ----------- |
| T-CARTE-01 | titre « Faire »                            | 400, longueur minimale                               | US-1.1      |
| T-CARTE-02 | titre vide                                 | 400                                                  | US-1.1      |
| T-CARTE-03 | titre de 201 caractères                    | 400                                                  | US-1.1      |
| T-CARTE-04 | priorité `urgent`                          | créée en backlog                                     | US-1.1      |
| T-CARTE-05 | priorité `critique`                        | 400, valeur hors énumération                         | US-1.1      |
| T-CARTE-06 | champ inconnu `foo`                        | 400, `additionalProperties` faux                     | US-1.1      |
| T-CARTE-07 | budget négatif                             | 400                                                  | US-1.1      |
| T-CARTE-08 | historique après trois transitions         | trois lignes horodatées, acteur conservé             | US-1.3      |
| T-CARTE-09 | transition faite par appel `acteur: agent` | acceptée, acteur consigné `agent`                    | US-1.4      |
| T-CARTE-10 | PATCH avec `etat` dans le corps            | 400, l'état ne change que par la route de transition | US-1.2      |

## 3. Lecture de la base OpenCode (T-LEC)

| #        | Contrôle                                                   | Attendu                                                    | Critère PRD      |
| -------- | ---------------------------------------------------------- | ---------------------------------------------------------- | ---------------- |
| T-LEC-01 | P1 total                                                   | 941 sessions, 67,1637 $, 351356905 / 17220921 / 5293790217 | US-2.1           |
| T-LEC-02 | P2 par agent, tête                                         | `hermes-bridge` 98 et 35,4191 $, `build` 338 et 14,3857 $  | US-2.1           |
| T-LEC-03 | P3 par modèle, tête                                        | `deepseek/deepseek-flash` 111 et 22,3346 $                 | US-2.1           |
| T-LEC-04 | somme des lignes par agent                                 | égale P1 à 0,0001 $ près                                   | US-3.1           |
| T-LEC-05 | parsing de `model` avec `variant` nul                      | provider et id extraits, aucun plantage                    | US-3.1           |
| T-LEC-06 | parsing de `model` nul                                     | agent classé `(inconnu)`, pas d'exception                  | US-2.3           |
| T-LEC-07 | empreinte SHA-256 de `opencode.db` avant et après la suite | identique                                                  | US-3.1, sécurité |
| T-LEC-08 | commande d'écriture tentée par le pont                     | impossible, connexion `readonly`                           | sécurité         |
| T-LEC-09 | base absente                                               | `/health` répond 500 avec message clair, pas de trace SQL  | US-2.3           |
| T-LEC-10 | ouverture WAL refusée                                      | repli instantané actif, `modeRepli` vrai dans `/health`    | US-2.3           |
| T-LEC-11 | requête sur une période sans session                       | tableau vide et état vide explicite                        | US-2.3           |

## 4. Contrat HTTP (T-HTTP)

| #         | Contrôle                                  | Attendu                                                       | Critère PRD |
| --------- | ----------------------------------------- | ------------------------------------------------------------- | ----------- |
| T-HTTP-01 | requête POST depuis une Origin hors liste | 403 `forbidden_origin`                                        | sécurité    |
| T-HTTP-02 | 21 POST en une minute                     | 429 au 21e                                                    | sécurité    |
| T-HTTP-03 | 101 requêtes GET en une minute            | 429                                                           | sécurité    |
| T-HTTP-04 | route inconnue                            | 404 enveloppe `{ok:false,errors}`                             | contrat     |
| T-HTTP-05 | erreur 500                                | aucune trace de pile, aucun chemin de fichier                 | sécurité    |
| T-HTTP-06 | `docs/api/pont.yaml`                      | parse comme OpenAPI 3.1, toutes les routes du pont y figurent | contrat     |
| T-HTTP-07 | écoute                                    | liée à 127.0.0.1 seulement                                    | sécurité    |

## 5. Interface (T-UI)

| #       | Contrôle                           | Attendu                                             | Critère PRD   |
| ------- | ---------------------------------- | --------------------------------------------------- | ------------- |
| T-UI-01 | largeurs 320, 390, 768, 1024, 1440 | aucune barre de défilement horizontale sur la page  | US-2.1        |
| T-UI-02 | console du navigateur              | zéro erreur, zéro avertissement bloquant            | US-2.1        |
| T-UI-03 | tableau de consommation étroit     | débordement contenu dans son cadre défilant         | US-3.1        |
| T-UI-04 | état vide                          | phrase explicite, pas de zéro seul                  | US-2.3        |
| T-UI-05 | navigation clavier                 | focus visible sur chaque action, ordre logique      | accessibilité |
| T-UI-06 | information portée par la couleur  | aucune, un libellé accompagne chaque couleur d'état | accessibilité |
| T-UI-07 | date du dernier instantané         | affichée, jamais remplacée par « aujourd'hui »      | US-2.3        |
| T-UI-08 | chiffres affichés contre T-LEC-01  | identiques                                          | US-2.1        |

## 6. Critères de refus global

La production est refusée si l'un de ces points est faux :

- un cas de test annoncé vert n'a pas de sortie d'exécution collée dans le rapport ;
- la valeur de référence d'un test de lecture a été modifiée pour faire passer le test ;
- `opencode.db` a une empreinte différente avant et après la suite ;
- le plan de test contient un cas sans identifiant de critère PRD ;
- une capture d'écran d'interface manque sa largeur annoncée.
