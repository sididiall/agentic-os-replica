# Contrat d'interface

Écran unique servi par le pont, fichier `web\index.html`, sans framework ni build. Ce contrat est écrit avant toute maquette : une maquette qui ne le respecte pas est refaite, pas négociée.

## 1. Critère de lecture

Chaque écran doit permettre de répondre en moins de cinq secondes à trois questions :

1. quel agent est concerné ;
2. dans quel état il est ;
3. quelle action est possible maintenant.

Un écran qui ne répond pas aux trois est refusé, quel que soit son rendu.

## 2. Zones

| Zone            | Contenu                                                                       | Largeur                                                | État vide                      |
| --------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------ |
| Bandeau         | total sessions, coût cumulé, date et heure du dernier instantané              | pleine largeur                                         | « aucune session enregistrée » |
| Colonnes kanban | Backlog, Running, Review, Done avec compteur par colonne                      | 4 colonnes au-delà de 1024 px, empilées en dessous     | « aucune carte »               |
| Carte           | titre, agent assigné, priorité, budget consommé, bouton de déplacement        | dans la colonne                                        | —                              |
| Inspecteur      | agent sélectionné : sessions, coût, dernière activité, cinq sessions récentes | panneau latéral au-delà de 1024 px, section en dessous | « agent sans session »         |
| Consommation    | trois blocs : par agent, par modèle, par jour                                 | pleine largeur                                         | « période sans donnée »        |

## 3. États

| État             | Rendu attendu                                                         |
| ---------------- | --------------------------------------------------------------------- |
| Chargement       | texte « chargement », jamais un cadre vide                            |
| Vide             | phrase explicite avec la cause, jamais un zéro seul                   |
| Erreur           | message en français, identifiant de corrélation, bouton « réessayer » |
| Données périmées | bandeau avec la date de l'instantané et la mention du retard          |
| Mode repli       | mention explicite que les chiffres viennent d'un instantané           |

## 4. Responsive

Paliers vérifiés par capture : 320, 390, 768, 1024, 1440 px.

- Aucun défilement horizontal de page à aucun palier.
- Un tableau large vit dans un conteneur défilant, jamais dans la page.
- Zones tactiles d'au moins 44 pixels de côté.
- Une colonne kanban pleine largeur en dessous de 768 px, deux colonnes de 768 à 1024, quatre au-delà.

## 5. Couleur et accessibilité

- Aucune information portée par la seule couleur : chaque état a un libellé écrit.
- Contraste conforme au niveau AA.
- Focus clavier visible sur chaque élément actionnable, ordre de tabulation logique.
- Les quatre états du kanban ont chacun un libellé et une forme distincte.

## 6. Typographie et densité

- Une seule famille de police, celle du système.
- Tailles relatives à la racine, jamais en pixels fixes pour le texte.
- Chiffres alignés à droite dans les tableaux, tabulation numérique.
- Pas d'animation décorative. Une transition d'état dure 150 ms au maximum.

## 7. Ce que l'interface ne fait pas

- Aucune écriture hors kanban : les écrans de consommation et de mission control sont en lecture seule, sans bouton d'action.
- Aucune authentification : usage local uniquement, écoute sur la boucle locale.
- Aucune 3D, aucun canvas animé, aucune carte force-directed.
- Aucun graphique sans axe nommé ni unité.
