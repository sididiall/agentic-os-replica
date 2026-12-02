# Brief — agents d'observation (phase Observer)

Tu observes des vidéos et une page pour une rétro-ingénierie. Tu n'as aucun contexte préalable : tout ce dont tu as besoin est ici ou dans les fichiers nommés.

## Entrées

| Ressource           | Chemin ou URL                                             |
| ------------------- | --------------------------------------------------------- |
| Première vidéo      | https://www.youtube.com/watch?v=az7tc9uhSvY               |
| Deuxième vidéo      | https://www.youtube.com/watch?v=ofTJXYQQbAg               |
| Page du produit     | https://pages.mikecodeur.com/agentic-os-claude            |
| Dossier de captures | `C:\Users\sidi\neotechlab\agentic-os-replica\shots`       |
| Cadre du projet     | `C:\Users\sidi\neotechlab\agentic-os-replica\docs\prd.md` |

## Procédure, dans cet ordre, sans raccourci

1. `opencli daemon status`. Si `running` vaut false, `opencli daemon restart`.
2. `opencli browser open --session retro-<N> "<url>"` où `<N>` est ton identifiant de chapitre.
3. **Attendre le chargement réel avant tout seek** : `opencli browser eval --session retro-<N> "document.querySelector('video').readyState"`, et relire jusqu'à obtenir 2 au minimum, 4 de préférence. Un `Start-Sleep -Seconds 5` entre deux lectures suffit. Chercher une position sur une vidéo à `readyState 0` ne prend jamais : c'est la cause des captures noires du premier passage.
4. `opencli browser eval --session retro-<N> "document.querySelector('video').currentTime = <secondes>"`
5. Relire la position : `opencli browser eval --session retro-<N> "[document.querySelector('video').currentTime, document.querySelector('video').readyState]"`. La valeur doit approcher la cible à dix secondes près.
6. `opencli browser screenshot --session retro-<N> "<dossier>\s2-ch<N>.png"`
7. `opencli browser extract --session retro-<N>` pour lire les libellés visibles.
8. `opencli browser close --session retro-<N>`

`opencli browser wait` n'accepte pas `--time` sur ce poste : utiliser `--timeout` ou une pause côté shell, jamais `--time`.

Si la position relue reste à 0 après l'étape 5, clique sur la barre de progression puis relis `currentTime` avant de capturer. Si la capture revient noire ou vide, refais une fois, puis signale-le dans le champ `details_ui`. Lis toujours l'image produite avant de la décrire.

N'utilise jamais `opencli web read` : cette commande échoue sur ce poste avec `detached_mid_command`.

## Ce que tu produis

Un seul objet JSON, conforme au schéma imposé par l'appel :

| Champ                | Contenu                                                               |
| -------------------- | --------------------------------------------------------------------- |
| `chapitre`           | identifiant et timestamp, par exemple `ch03 185s`                     |
| `timestamp`          | nombre de secondes                                                    |
| `capture`            | chemin absolu du fichier écrit                                        |
| `ecrans_vus`         | une entrée par écran réellement visible : nom de l'écran et son rôle  |
| `briques_confirmees` | briques du produit que cette image confirme                           |
| `briques_infirmees`  | briques annoncées mais absentes de cette image                        |
| `details_ui`         | libellés exacts, chiffres affichés, disposition, anomalies de capture |

## Interdits

- Décrire un élément que tu n'as pas vu sur la capture. Si tu déduis, tu l'écris dans `details_ui` en préfixant par « déduction : ».
- Recopier la transcription fournie comme si tu l'avais vue. La transcription n'est pas une observation.
- Résumer la vidéo en prose libre. La sortie est un objet structuré.
- Fermer le navigateur avant d'avoir écrit la capture sur disque.

## Critère de refus

Ta sortie est refusée si un champ est vide sans justification, si le fichier de capture annoncé n'existe pas, ou si un `details_ui` contient un libellé qui ne peut pas être lu sur l'image.
