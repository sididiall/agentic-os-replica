# ADR 0003 : une seule page HTML, sans framework et sans build npm

- Statut : accepté
- Date : 2026-11-25
- Portée : brique B2 et B3, dossier `web\`, pont Fastify
- Complète : `docs/trd.md` section 5

## Contexte

L'interface sert une personne, sur un poste unique, en boucle locale. Elle affiche quatre zones : un bandeau de totaux, quatre colonnes kanban, un inspecteur d'agent et un bloc de consommation. Elle lit six routes `GET` et écrit trois routes : création de carte, modification de carte, transition.

Aucune exigence du PRD ne demande de navigation multi-pages, de rendu serveur, de partage d'état entre composants, ni d'installation par un tiers. La contrainte de temps est réelle : le jalon J3 exige le kanban avec tests verts, et chaque outil de build ajouté consomme du temps de mise en place et de maintenance.

## Décision

Un fichier unique : `web\index.html`, servi directement par le pont Fastify, sans framework, sans bundler, sans étape `npm run build`.

Conséquences techniques concrètes :

1. HTML, CSS et JavaScript dans le même fichier, servis par une route statique du pont. Le CSS utilise des variables pour la palette et les espacements.
2. Le rendu se fait par fonctions pures : une fonction par zone, qui prend les données et renvoie une chaîne HTML. Pas d'état global mutable, pas de mutation d'objet reçu. Un changement d'écran appelle la fonction de zone concernée et remplace son contenu.
3. Aucun routeur client. L'écran affiché est déterminé par un état de vue (`kanban`, `consommation`, `session`) tenu dans une seule variable, et par le hash de l'URL pour permettre un lien direct vers une session.
4. Les appels au pont passent par `fetch` sur des chemins relatifs, donc aucun problème d'origine croisée, l'interface étant servie par le même serveur que l'API.
5. Aucune dépendance de production ajoutée au `package.json` hormis celles du pont. Le dossier `web\` ne contient aucun `node_modules`.

## Alternatives rejetées

### React avec Vite

Rejeté. Cela ajoute une chaîne de build, un `node_modules` de plusieurs centaines de paquets, une étape de compilation à maintenir et une seconde cible de déploiement. Le bénéfice attendu, la réactivité de l'interface, ne se justifie pas pour quatre zones qui se rafraîchissent à la demande sur des réponses de moins de 100 lignes. Le coût de maintenance d'un build dépasse le coût d'écriture du rendu manuel pour ce volume.

### Next.js

Rejeté pour les raisons de React, plus deux raisons propres : le rendu serveur n'a aucun sens ici, l'état vient d'une base locale lue à la requête, et le routage par fichiers impose une structure de projet sans rapport avec un pont unique. Le mode développement de Next démarre un second serveur, ce qui complique la procédure de démarrage décrite dans le runbook.

### Plusieurs fichiers HTML, une page par écran

Rejeté : la duplication du bandeau, de la palette et du code d'appel au pont créerait trois endroits à corriger pour une seule règle. Un fichier unique garde une seule source pour le style et les appels réseau.

## Conséquences

Positives :

- Démarrage immédiat : le pont sert le fichier, il n'y a rien à compiler ni à surveiller.
- Le fichier est lisible en entier, ce qui permet la revue par un agent distinct exigée par le PRD section 11.
- Aucune dépendance de l'interface ne peut casser à cause d'une montée de version d'un framework.

Négatives :

- Pas de routeur client : la navigation est un état de variable et un hash d'URL, à écrire et à tester à la main. Une session non trouvée doit produire un message explicite, pas un écran vide.
- Le rendu par fonctions pures signifie que chaque mise à jour remplace un bloc du DOM. Toute perte de focus au clavier pendant un rafraîchissement est un défaut à corriger, pas un comportement acceptable.
- Le fichier grossit avec le nombre d'écrans. Le seuil de bascule est explicite : au-delà de 800 lignes, ou dès qu'un second utilisateur est nécessaire, l'ADR 0003 est rouvert plutôt que contourné.

Contraintes de qualité qui restent dues malgré l'absence de framework : cinq largeurs vérifiées (320, 390, 768, 1024, 1440 px), zéro erreur console, conteneur défilant pour tout tableau large, focus visible au clavier, aucune information portée par la seule couleur, états vide, chargement et erreur sur chaque zone de données.

## Preuve

- `web\index.html` servi par le pont répond sur `http://127.0.0.1:7799/` et affiche les quatre zones.
- Test d'interface : capture aux cinq largeurs, lecture de la console, aucune erreur, aucun débordement horizontal.
- Test d'intégration : les quatre zones affichent les valeurs des requêtes de contrôle P1 à P4 du TRD section 4, comparaison automatique, écart nul exigé.
- Le `package.json` du projet ne contient aucun script de build, vérifiable par lecture directe du fichier.
