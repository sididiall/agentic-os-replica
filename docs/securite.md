# Sécurité du pont

Périmètre : un pont HTTP local sur une seule machine, un seul utilisateur, aucune exposition réseau. Les menaces retenues sont celles qui restent réelles dans ce cadre.

## 1. Menaces et parades

| #   | Menace                                                   | Parade                                                                                                                             | Vérification                                                  |
| --- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| M1  | Écriture accidentelle dans `opencode.db`                 | Connexion ouverte `readonly`, aucune requête d'écriture dans le code, aucune route n'expose d'écriture                             | Empreinte SHA-256 identique avant et après la suite de tests  |
| M2  | Injection SQL                                            | Requêtes préparées, aucun nom de table ou de colonne construit depuis l'entrée, listes blanches pour les tris                      | Revue de code, recherche de concaténation dans les requêtes   |
| M3  | Accès depuis le réseau local                             | Écoute forcée sur `127.0.0.1`, refus au démarrage si l'adresse configurée n'est pas une boucle locale                              | Test de démarrage avec une adresse `0.0.0.0` qui doit échouer |
| M4  | Requête croisée depuis un site tiers                     | Origin allow-list fail-closed, refus 403 `forbidden_origin`                                                                        | Test T-HTTP-01                                                |
| M5  | Déni de service local                                    | 100 requêtes par minute en global, 20 par minute sur POST                                                                          | Tests T-HTTP-02 et T-HTTP-03                                  |
| M6  | Fuite d'information par message d'erreur                 | Message utilisateur en français, détail technique uniquement dans le journal local, aucun chemin, aucun SQL, aucun contenu de base | Test T-HTTP-05                                                |
| M7  | Traversée de chemin sur le service de fichiers statiques | Liste blanche de fichiers servis, aucun chemin construit depuis l'URL                                                              | Revue de code                                                 |
| M8  | Écriture dans le kanban par un agent non autorisé        | L'acteur est déclaré à chaque transition, jamais déduit, et consigné dans l'historique                                             | Test T-CARTE-09                                               |
| M9  | Corruption du fichier kanban par écriture concurrente    | Écritures sérialisées par une file en process, transaction SQLite avec journal                                                     | Test de 50 transitions concurrentes                           |
| M10 | Fuite de données personnelles dans les journaux          | Le journal n'écrit jamais le contenu d'une requête ni le titre d'une session                                                       | Revue du format de journal                                    |

## 2. Ce qui n'est pas traité, et pourquoi

| Sujet                    | Raison                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Authentification         | aucun utilisateur distant, écoute sur la boucle locale, décision écrite dans le PRD                                          |
| Chiffrement du transport | trafic local, sans traversée réseau                                                                                          |
| TLS, HSTS                | sans objet sans exposition                                                                                                   |
| Gestion de secrets       | aucun secret n'est nécessaire au pont ; si cela change, le store `secret` est utilisé et la valeur ne touche jamais le dépôt |

## 3. Règles opposables au code

- Aucune route ne prend un nom de colonne en paramètre.
- Aucun `SELECT *` sur une table non listée dans le TRD.
- Aucune erreur renvoyée au client ne contient un chemin de fichier.
- Aucun en-tête `Access-Control-Allow-Origin: *`, jamais.
- Toute nouvelle route passe par la même enveloppe `{ ok, data, errors }`.
- Une écriture dans le kanban est toujours accompagnée de sa ligne d'historique, dans la même transaction.

## 4. Vérification finale

Avant de déclarer la v1 finie : empreinte de la base inchangée, suite de tests verte, aucun `*` dans les en-têtes CORS, recherche de concaténation SQL sans résultat, `0.0.0.0` refusé au démarrage, journaux relus sur dix lignes réelles.
