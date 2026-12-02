# Brief — phase Concevoir

Tu produis une conception technique à partir de fiches déjà écrites. Tu n'as aucun contexte préalable.

## Entrées

| Ressource             | Chemin                                                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Fiches briques        | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\briques\*.md`                                                                           |
| PRD                   | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\prd.md`                                                                                 |
| TRD                   | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\trd.md`                                                                                 |
| Contrat HTTP existant | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\api\pont.yaml`                                                                          |
| Patrons réutilisables | `C:\Users\sidi\neotechlab\socle\src\`, `C:\Users\sidi\neotechlab\tickets\src\store.js`, `C:\Users\sidi\neotechlab\carte-poles\index.html` |

## Ce que tu produis

Un fichier `docs\conception-<sujet>.md`, une conception par sujet parmi : pont, kanban, mission control.

Sections imposées :

1. **But de la conception** — le manque qu'elle comble, repris de la fiche brique.
2. **Contraintes reçues** — recopiées du TRD, avec leur numéro de section.
3. **Structure** — modules, fichiers, responsabilités, taille cible en lignes.
4. **Données** — schéma exact, colonnes, types, index, requêtes prévues.
5. **Contrat** — routes HTTP ou format de sortie, alignés sur `docs\api\pont.yaml` déjà écrit.
6. **Cas d'erreur** — un cas par ligne, code HTTP ou comportement attendu.
7. **Alternatives rejetées** — avec la raison du rejet, pas une préférence.
8. **Tests attendus** — renvoi vers les identifiants de `docs\plan-test.md`, sans en inventer.
9. **Ce que la conception ne fait pas** — explicite.

## Règles

- Réutilise ce qui existe : lis `socle\src\server.js` pour les conventions Fastify et `tickets\src\store.js` pour le graphe de transitions, et cite la ligne utilisée.
- Fichiers de 200 à 400 lignes, fonctions de moins de 50 lignes, immutabilité.
- Aucun secret, aucune clé, aucun identifiant en dur.
- Aucune conception ne prévoit d'écrire dans `opencode.db`. Si le besoin semble l'exiger, la conception s'arrête et le besoin est signalé.
- Pas de 3D, pas de framework front, pas d'ORM.

## Critère de refus

Refusée si : une contrainte du TRD est contredite, une section manque, une alternative est rejetée par préférence, ou la conception ajoute une dépendance non justifiée.
