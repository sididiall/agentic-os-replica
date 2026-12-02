# agentic-os-replica

Replique du poste de pilotage AGENT.OS sur OpenCode : une brique
mission-control en **lecture seule** qui lit la base d'OpenCode et expose
agents, sessions et consommation.

## Ce que fait le projet

- Lecture de `opencode.db` sans jamais y écrire (connexion `readonly`).
- Agrégation de la consommation par agent et par session, en dollars.
- API HTTP locale pour consulter agents, sessions et cartes.
- Suite de tests qui couvre les contrats de lecture et les routes HTTP.

## Installation

```bash
npm install
```

## Tests

```bash
npm test
```

Les tests utilisent `node:sqlite` et les données de test du dossier `tests/`.
Certains cas s'exécutent sur une base témoin, pas sur la base réelle.

## Lancer le serveur

```bash
node src/server.js
```

Port par défaut défini par `PORT_DEFAUT` dans `src/server.js`, surchargeable par
la variable d'environnement `PONT_PORT`. Routes principales : `/health`,
`/api/agents`, `/api/sessions`, `/api/cartes`.

## Structure

| Dossier  | Rôle                                                            |
| -------- | --------------------------------------------------------------- |
| `src/`   | serveur Fastify, lecture de la base, agrégation de consommation |
| `tests/` | tests de contrat et de consommation (`node --test`)             |
| `docs/`  | fiche de conception et briques                                  |
| `web/`   | interface statique du poste de pilotage                         |

## Limites

- Lecture seule : aucune écriture dans la base d'OpenCode.
- Le schéma est celui d'OpenCode de cette machine ; une autre version peut
  demander un ajustement de la lecture.
