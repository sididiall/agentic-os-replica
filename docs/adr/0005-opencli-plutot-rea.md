# ADR 0005 : OpenCLI pour la capture des sources, REA en option

- Statut : accepté
- Date : 2026-11-25
- Portée : jalon J2, capture des sources vidéo et des écrans de la cible
- Complète : `docs/trd.md` section 2 et `docs/prd.md` section 8

## Contexte

Le jalon J2 exige des captures de trois sources, notées V1, V2 et S1 dans le PRD section 9, pour écrire les fiches de briques. Ces sources sont des pages et des vidéos consultées dans un navigateur déjà authentifié sur ce poste. Un fetch anonyme ne suffit pas : les pages concernées demandent une session ou rendent leur contenu par script.

Deux outils étaient disponibles au départ : OpenCLI, qui pilote le navigateur réel et donc la session déjà ouverte, et REA, la boîte à outils d'analyse inverse, qui dispose aussi de commandes pour pages et navigateur.

## Décision

OpenCLI est l'outil de capture. REA reste une option ouverte pour l'analyse d'artefacts binaires, jamais une dépendance du projet.

Ordre d'utilisation retenu pour OpenCLI :

1. `opencli daemon status`. Si le démon n'est pas actif, `opencli daemon restart`.
2. `opencli web read --url <URL> --output <dir> --download-images false --wait 6 -f json`.
3. Contrôle du titre retourné. Un titre de type « Se connecter », ou un `final_url` qui pointe vers `/login`, signifie une session expirée et se traite comme tel.

## Faits constatés

Mesures faites sur ce poste le 2026-11-25 :

| Élément                     | Constat                                      |
| --------------------------- | -------------------------------------------- |
| Démon OpenCLI               | actif, extension navigateur connectée        |
| `rea doctor`                | répond `healthy: false`                      |
| Commandes `rea` de type web | exigent un endpoint CDP sur la boucle locale |
| `http://127.0.0.1:9222`     | répond `endpoint_unreachable`                |

Lecture de ces faits : REA fonctionne pour l'analyse d'artefacts locaux, mais sa capacité web dépend d'un port de débogage distant qu'aucun navigateur n'expose ici. Lancer Chrome avec `--remote-debugging-port=9222` serait possible, mais ajouterait un réglage de poste à maintenir et une surface d'écoute locale pour un besoin de capture déjà couvert.

## Alternatives rejetées

### REA comme outil principal de capture

Rejeté sur les faits du tableau : `healthy: false` et `endpoint_unreachable` signifient que la chaîne n'est pas opérationnelle sans intervention sur le poste. Un projet dont la procédure de capture commence par « démarrer un navigateur avec un port de débogage » dépend d'un état non reproductible d'une session à l'autre.

### Fetch HTTP simple ou lecteur de page anonyme

Rejeté : les pages derrière une session renvoient une page de connexion, et le contenu rendu par script est absent du HTML initial. Le risque est de documenter une source qu'on n'a pas réellement vue.

### Capture manuelle par l'utilisateur, sans outil

Rejeté comme méthode unique : la capture manuelle reste possible en secours, mais elle ne produit ni trace horodatée, ni fichier nommé de façon reproductible, donc elle ne permet pas de comparer deux sessions de capture.

## Conséquences

- Aucune dépendance dure à REA. Si REA est absent, désinstallé ou en échec, la capture des sources reste possible et le projet continue. REA n'apparaît donc dans aucune procédure obligatoire du runbook.
- La procédure de capture commence par une vérification d'état du démon, puis par un contrôle du titre obtenu. Une capture dont le titre ne correspond pas à la page attendue est jetée, pas conservée avec une note.
- Les captures sont enregistrées avec un nom qui porte la source et la date, dans `shots\`. Une capture sans horodatage ne prouve rien au jalon J5.
- L'analyse inverse d'artefacts binaires, si elle devient nécessaire, passe par REA avec ses commandes locales, sans commande web, et reste hors du chemin critique.
- Toute mesure qui contredit ce tableau (par exemple `rea doctor` repassé en `healthy: true`) rouvre cet ADR au lieu d'être ignorée.

## Preuve

- `opencli daemon status` renvoie un état actif avec extension connectée.
- `rea doctor` renvoie `healthy: false`, et l'appel à `http://127.0.0.1:9222` renvoie `endpoint_unreachable`.
- Une capture produite par OpenCLI sur une page authentifiée est conservée dans `shots\` avec son titre vérifié, ce qui démontre la chaîne de bout en bout sans REA.
