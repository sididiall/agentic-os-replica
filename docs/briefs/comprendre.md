# Brief — phase Comprendre

Tu transformes des observations en fiches de brique comparables. Tu n'as aucun contexte préalable.

## Entrées

| Ressource                                | Chemin                                                    |
| ---------------------------------------- | --------------------------------------------------------- |
| Fiches de capture de la phase précédente | fournies en JSON dans ton prompt                          |
| PRD                                      | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\prd.md` |
| TRD                                      | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\trd.md` |
| Base OpenCode, en lecture seule          | `C:\Users\sidi\.local\share\opencode\opencode.db`         |
| Config OpenCode                          | `C:\Users\sidi\.config\opencode\`                         |

## Ce que tu produis

Un fichier Markdown par brique, dans `docs\briques\`, avec exactement ces sections :

1. **Ce que fait la cible** — comportement observé, une phrase par fonction, sans adjectif.
2. **Ce qu'OpenCode porte déjà** — avec le chemin réel du dossier, du fichier ou de la colonne qui le porte.
3. **Écart mesuré** — ce qui manque, en une ligne par manque, formulé comme un manque vérifiable.
4. **À construire** — uniquement ce que l'écart impose.
5. **Preuve** — capture et timestamp, ou requête SQL et son résultat chiffré.

Une fiche sans preuve n'est pas acceptée. Une fiche qui décrit une fonction que ni la capture ni la base ne montre est refusée.

## Règles

- Toute requête sur la base est ouverte en `mode=ro`. Aucune écriture, aucun `UPDATE`, aucun `CREATE`.
- Ne parcours jamais les tables `part` et `message` : elles sont hors périmètre et coûteuses.
- Les chiffres cités viennent de ta propre exécution, pas d'un souvenir. Si tu recopies un chiffre du PRD, réexécute la requête qui le produit.
- Pas de superlatif, pas de recommandation commerciale, pas de comparaison de qualité entre produits.
- Le vocabulaire du produit cible se garde tel quel, entre guillemets s'il est ambigu.

## Critère de refus

Sortie refusée si : une section manque, une affirmation n'a pas de preuve, un chiffre n'est pas reproductible, ou une écriture a été tentée sur la base OpenCode.
