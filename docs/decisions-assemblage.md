# Décisions d'assemblage — `agentic-os-replica`

Datées du 2026-11-30. Trois arbitrages appliqués pendant l'assemblage
(serveur + écran + tests HTTP). Chaque arbitrage cite la source qui prime
et le fichier modifié.

## A1. `better-sqlite3` remplacé par `node:sqlite`

- Constat : `better-sqlite3` ne se compile pas sur ce poste (dépendance
  native). Le projet passe à `node:sqlite` (stdlib, `DatabaseSync`).
- Portée : `package.json` ne déclare plus que `fastify` (une seule
  dépendance). `src/mission-control/lecture.js` et `src/kanban/cartes.js`
  ouvrent déjà leurs bases avec `DatabaseSync` en lecture seule ou avec
  DDL local, requêtes préparées uniquement.
- Conséquence : les imports `better-sqlite3` restants dans
  `tests/lecture.test.js` et `tests/consommation.test.js` sont hors
  périmètre d'assemblage et restent à migrer ; le résidu présent dans
  `node_modules` et `package-lock.json` n'est plus une dépendance
  déclarée.
- Preuve : `package.json:3-5`, `src/mission-control/lecture.js:1`,
  `src/kanban/cartes.js:6`.

## A2. Titre de carte : 3 caractères minimum

- Conflit : `docs/plan-test.md` (T-CARTE-01) exigeait le refus du titre
  « Faire » (5 caractères), donc un seuil de 6. Le TRD §2.3 (CHECK
  `length(titre) BETWEEN 3 AND 200`) et `docs/api/pont.yaml:181`
  (`minLength: 3`) imposent un seuil de 3.
- Arbitrage : le TRD et `pont.yaml` priment sur le plan de test. Le seuil
  est 3 partout : `src/kanban/valider.js` (`TITRE_MIN = 3`, déjà en
  place), DDL `src/kanban/cartes.js:27`, cas T-CARTE-01 réécrit —
  « Fa » (2 caractères) refusé, « Faire » accepté en `backlog`
  (`tests/kanban.test.js`, `tests/http.test.js:211-232`).
- Écart au périmètre : `tests/kanban.test.js` ne figurait pas dans la
  liste des fichiers modifiables, mais la mission ordonne explicitement
  d'aligner « le cas T-CARTE-01 » sur 3. Seule l'assertion T-CARTE-01 a
  été touchée, rien d'autre dans ce fichier.
- Preuve : `src/kanban/valider.js:40`, `tests/http.test.js:212`.

## A3. Une seule version de dépendance par paquet

- Règle : `package.json` déclare chaque paquet une fois, version
  épinglée par plage unique (`fastify@^5.12.5`). Aucun doublon, aucune
  plage concurrente.
- Preuve : `package.json:3-5`, sortie `npm test` verte ci-dessous.

## Vérifications d'assemblage

- `npm test` : 75 tests, 75 verts (sortie réelle collée dans le rapport
  de la session d'assemblage ; un échec T-CARTE-01 observé avant A2,
  corrigé par A2).
- Base réelle non touchée : aucune écriture dans `opencode.db`
  (ouvertures `readOnly`, empreinte vérifiée par T-LEC-07).

## Reste non fait

- Migrer `tests/lecture.test.js` et `tests/consommation.test.js` de
  `better-sqlite3` vers `node:sqlite` (hors périmètre, voir A1).
- Nettoyer `package-lock.json` et `node_modules` du résidu
  `better-sqlite3` (`npm install` après retrait).
- Captures d'écran T-UI aux cinq largeurs (320, 390, 768, 1024, 1440)
  avec lecture console zéro erreur.
- Trancher les points ouverts du TRD §11 (repli WAL sur ce poste,
  ouverture de session depuis l'interface, budget consommé par carte).
