# Brief — phase Produire

Tu implémentes une brique. Tu n'as aucun contexte préalable : ta conception de référence est dans le prompt, le reste est sur disque.

## Entrées

| Ressource           | Chemin                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------- |
| Conceptions         | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\conception-*.md`                              |
| Contrat HTTP        | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\api\pont.yaml`                                |
| Modèle de données   | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\trd.md`, section 2.3                          |
| Contrat d'interface | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\ui-contrat.md`                                |
| Plan de test        | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\plan-test.md`                                 |
| Sécurité            | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\securite.md`                                  |
| Code existant       | `C:\Users\sidi\neotechlab\socle\src\server.js`, `C:\Users\sidi\neotechlab\tickets\src\store.js` |

## Méthode imposée : test d'abord

1. Écris le test du premier critère, exécute-le, colle la sortie rouge.
2. Écris le code minimal qui le fait passer, exécute, colle la sortie verte.
3. Recommence pour le critère suivant.
4. Termine par la suite complète.

Une brique livrée sans sortie d'exécution collée n'est pas livrée.

## Règles de code

- Fichiers de 200 à 400 lignes, 800 au maximum. Fonctions de moins de 50 lignes. Profondeur d'imbrication maximale 4.
- Immutabilité : `return { ...obj, champ }`, jamais de mutation en place.
- Requêtes SQL préparées, jamais de concaténation de chaîne.
- Aucune écriture dans `opencode.db`, sous aucun prétexte. La connexion de lecture est ouverte en `readonly`.
- Aucun `console.log` résiduel. Journalisation par une fonction unique.
- Aucun secret en dur, aucune valeur magique, aucun nom de colonne construit depuis l'entrée.
- Erreurs : message utilisateur en français, détail technique seulement dans le journal local.
- Respecte les identifiants de test du plan de test, tu ne les renommes pas.

## Sortie attendue

Un compte rendu court avec : fichiers créés ou modifiés, sortie des tests en vert, identifiants de cas couverts, et la liste de ce qui n'est pas fait s'il en reste.

## Critère de refus

Refusée si : un test annoncé vert n'a pas de sortie, un cas du plan de test est contourné, une écriture est tentée sur la base OpenCode, ou un fichier dépasse 800 lignes.
