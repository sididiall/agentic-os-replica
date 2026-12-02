# Glossaire

Vocabulaire employé dans les documents du projet `agentic-os-replica`. Chaque définition tient en quinze mots au plus et sert un lecteur qui découvre le projet.

| Terme              | Définition                                                                           |
| ------------------ | ------------------------------------------------------------------------------------ |
| brique             | Unité fonctionnelle livrable, avec ses critères d'acceptation et son écran.          |
| pont               | Service HTTP local qui lit OpenCode en lecture seule et sert l'interface.            |
| mission control    | Écran montrant l'état des agents, leurs sessions et l'action possible.               |
| kanban             | Tableau de cartes réparties entre Backlog, Running, Review et Done.                  |
| driver             | Pilote qui adapte une source de données à l'usage du pont.                           |
| run                | Une exécution d'agent, du démarrage à l'arrêt, rattachée à une session.              |
| gate               | Contrôle obligatoire dont l'échec bloque la phase suivante.                          |
| instantané         | Copie cohérente et horodatée de la base, lue à la place du fichier vif.              |
| transition         | Changement d'état d'une carte, accepté seulement s'il figure dans NEXT.              |
| session            | Enregistrement OpenCode d'une conversation avec un agent, coût et jetons inclus.     |
| agent              | Rôle configuré dans OpenCode qui exécute des tours dans une session.                 |
| skill              | Procédure ou connaissance qu'un agent charge pour traiter une tâche.                 |
| jeton              | Unité de texte facturée par le modèle, comptée en entrée, sortie ou cache.           |
| lecture de cache   | Jetons d'entrée servis depuis le cache du fournisseur, facturés moins cher.          |
| mode lecture seule | Ouverture d'une base où le pilote refuse toute écriture.                             |
| WRAP               | Sigle de clôture de tâche ; hypothèse retenue ici : Write, Review, Approve, Publish. |

## Notes de lecture

- `driver` désigne ici le pilote d'accès à une source, par exemple `better-sqlite3` pour SQLite. Le terme ne couvre pas un agent ni un orchestrateur.
- `instantané` correspond au fichier produit par `VACUUM INTO`, décrit dans l'ADR 0001. Un instantané n'est jamais modifié après création : il est remplacé.
- `run` et `session` ne sont pas synonymes. Une session est l'enregistrement durable côté OpenCode ; un run est l'exécution en cours, qui peut se terminer ou être arrêtée.
- `WRAP` n'est défini dans aucun document du projet à la date du 2026-11-25. La définition ci-dessus est une hypothèse de lecture, à confirmer avant le jalon J3 ; tant qu'elle n'est pas confirmée, le terme n'est employé dans aucune procédure obligatoire.
