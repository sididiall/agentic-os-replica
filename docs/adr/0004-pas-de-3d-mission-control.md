# ADR 0004 : mission control en DOM et SVG plat, sans scène 3D

- Statut : accepté
- Date : 2026-11-25
- Portée : brique B2, zone mission control de `web\index.html`
- Complète : `docs/trd.md` section 5 et section 9

## Contexte

La brique B2 doit répondre à trois questions en moins de cinq secondes : quel agent, dans quel état, avec quelle action possible. Le PRD range explicitement le graphe force-directed hors périmètre v1 et le TRD rejette l'écran 3D isométrique comme alternative.

Ce rejet ne vient pas d'une préférence esthétique. Il vient d'un précédent mesuré sur le projet `carte-poles`, même poste, même objectif de supervision.

## Décision

La zone mission control est construite en DOM et SVG plat : une liste de pôles ou de groupes, un élément par agent, un état porté par une forme et une étiquette textuelle, un filtre au clic, un panneau de détail en HTML.

Aucune bibliothèque 3D, aucun moteur de rendu WebGL, aucune caméra, aucune rotation à la souris dans la v1. La seule géométrie non rectangulaire autorisée est du SVG en deux dimensions, statique, à coordonnées fixes.

## Justification factuelle

Sur `carte-poles`, la première version livrée était une scène 3D : sphères posées au-dessus de cubes low-poly, caméra à manipuler, panneau de détail séparé. La page pesait 1 254 Ko. Le rendu a été jugé non propre par le destinataire, avec un motif précis : les noms des pôles n'étaient pas lisibles, et l'écran ne permettait pas de décider.

La refonte a remplacé la scène par un plan isométrique SVG statique : sept losanges, le nom du pôle écrit dessus, un rond par agent à la couleur de son état, un filtre au clic, un en-tête de compteurs. La page est passée de 1 254 Ko à 11 Ko. Le rendu a été accepté, avec dix agents et sept pôles lisibles sans manipulation.

Deux enseignements en ont été tirés, tous deux applicables ici :

1. Un écran de supervision se juge sur ce qu'il permet de décider, pas sur son relief.
2. Une étiquette 3D contre-tournée pour rester face à la caméra devient illisible dès que l'angle change. La lisibilité du nom est une exigence, pas un réglage.

Le premier point explique aussi la suppression du moteur 3D : 1 254 Ko de code et d'actifs pour un résultat moins lisible que 11 Ko de SVG.

## Alternatives rejetées

### Scène 3D isométrique des agents

Rejeté par le précédent `carte-poles`, documenté ci-dessus. Le coût de rendu, la masse de code et le risque d'étiquettes illisibles sont connus à l'avance, pour un gain de décision nul.

### Graphe force-directed

Rejeté par le PRD section 5, non-objectif explicite pour la v1. Un graphe de forces rend la position instable entre deux chargements, donc impossible de retrouver un agent par sa place à l'écran.

### Canvas 2D avec particules

Rejeté : le texte rendu dans un canvas n'est ni sélectionnable, ni lisible par un lecteur d'écran, ni atteignable au clavier sans travail supplémentaire. Le SVG et le DOM gardent le texte comme du texte.

## Conséquences

- Le critère de lecture est écrit avant la maquette, pas après : quel agent, quel état, quelle action. Un écran qui ne répond pas aux trois est refusé, quel que soit son rendu. Cette règle est reprise du TRD section 5 et s'applique à toute la zone.
- L'état d'un agent ne repose jamais sur la seule couleur. Chaque état est porté par une forme, une position dans une colonne ou un libellé textuel, en plus de la teinte.
- L'écran reste utilisable au clavier : la sélection d'un agent est un élément focalisable, et le détail s'ouvre par `Entrée`.
- Le rendu est stable : un agent occupe la même position d'un chargement à l'autre, ce qui rend une capture avant et après comparable.
- La zone ne dépend d'aucune bibliothèque graphique, donc le fichier `web\index.html` reste autonome, conformément à l'ADR 0003.
- Si un besoin de vue spatiale apparaissait, il serait traité par un second ADR avec mesure à l'appui, pas par réintroduction silencieuse d'un moteur 3D.

## Preuve

- Comparaison de masse déjà établie sur `carte-poles` : 1 254 Ko pour la scène 3D, 11 Ko pour le plan SVG.
- Le contrôle de lisibilité retenu est le suivant : capture à 1440 px et à 390 px, chaque nom d'agent lisible sans survol ni manipulation, chaque état distinguable en niveaux de gris.
- Test d'interface : cinq largeurs, zéro erreur console, aucun agent masqué par un autre.
- Critère de lecture consigné dans `docs\briques\` avant la maquette, ce qui rend vérifiable l'ordre entre écriture du critère et production de l'écran.
