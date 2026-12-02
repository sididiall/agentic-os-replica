// Requêtes de contrôle P1-P4 reprises au littéral du TRD §4.
// L'écran affiche leur résultat, le test compare les deux : ce texte ne dérive jamais.
export const SQL = Object.freeze({
  // GET /api/conso : totaux (P1).
  P1: `SELECT COUNT(*) AS sessions, ROUND(SUM(cost), 4) AS cout,
       SUM(tokens_input) AS tin, SUM(tokens_output) AS tout,
       SUM(tokens_cache_read) AS tcr
       FROM session`,

  // GET /api/agents : coût par agent (P2), tri décroissant imposé côté serveur.
  P2: `SELECT COALESCE(agent,'(inconnu)') AS agent, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, MAX(time_updated) AS derniereActivite
       FROM session GROUP BY 1 ORDER BY cout DESC`,

  // GET /api/conso, bloc par agent avec tokens séparés (US-3.2, jamais additionnés).
  P2_TOKENS: `SELECT COALESCE(agent,'(inconnu)') AS cle, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, SUM(tokens_input) AS tin,
       SUM(tokens_output) AS tout, SUM(tokens_cache_read) AS tcr,
       SUM(tokens_cache_write) AS tcw, SUM(tokens_reasoning) AS treason
       FROM session GROUP BY 1 ORDER BY cout DESC`,

  // GET /api/conso, bloc par modèle (P3). Désérialisation par json_extract,
  // jamais par recherche de sous-chaîne (TRD §2.1).
  P3: `SELECT json_extract(model,'$.providerID') AS fournisseur,
       json_extract(model,'$.id') AS modele,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
       FROM session WHERE model IS NOT NULL GROUP BY 1,2 ORDER BY cout DESC`,

  // GET /api/conso, bloc par jour (P4). Dernier jour affiché tel quel,
  // jamais remplacé par « aujourd'hui » (T-UI-07).
  P4: `SELECT date(time_created/1000,'unixepoch','localtime') AS jour,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
       FROM session GROUP BY 1 ORDER BY 1 DESC LIMIT 30`,

  // GET /api/sessions : liste triée par mise à jour, filtre agent optionnel.
  LISTE: `SELECT id, parent_id AS parentId, title AS titre, agent, model,
       cost AS cout, tokens_input AS tin, tokens_output AS tout,
       tokens_cache_read AS tcr, time_created AS debut, time_updated AS fin
       FROM session
       WHERE (? IS NULL OR COALESCE(agent,'(inconnu)') = ?)
       ORDER BY time_updated DESC LIMIT ?`,

  // GET /api/sessions/:id : détail d'une session.
  DETAIL: `SELECT id, parent_id AS parentId, title AS titre, agent, model,
       cost AS cout, tokens_input AS tin, tokens_output AS tout,
       tokens_cache_read AS tcr, time_created AS debut, time_updated AS fin
       FROM session WHERE id = ?`,

  // US-3.3 : sessions les plus coûteuses, ordre décroissant.
  TOP: `SELECT id, title AS titre, agent, model,
       cost AS cout, tokens_input AS tin, tokens_output AS tout
       FROM session ORDER BY cost DESC LIMIT ?`,
});

// Bornes imposées côté serveur, jamais depuis le client (sécurité M2).
export const LIMITE_DEFAUT = 50;
export const LIMITE_MIN = 1;
export const LIMITE_MAX = 200;
export const JOUR_LIMITE = 30;

// Variantes bornées pour la route /api/conso?depuis=&jusqu=.
// Requêtes préparées fixes, bornes en paramètres seuls : aucun nom de colonne
// construit depuis l'entrée (sécurité M2). Bornes nulles = toutes les lignes,
// résultat identique au littéral (chemin de contrôle T-LEC-01 à 04).
const FILTRE_PERIODE = `(? IS NULL OR time_created >= ?)
       AND (? IS NULL OR time_created < ?)`;

export const SQL_PERIODE = Object.freeze({
  P1: `SELECT COUNT(*) AS sessions, ROUND(SUM(cost), 4) AS cout,
       SUM(tokens_input) AS tin, SUM(tokens_output) AS tout,
       SUM(tokens_cache_read) AS tcr
       FROM session WHERE ${FILTRE_PERIODE}`,

  P2_TOKENS: `SELECT COALESCE(agent,'(inconnu)') AS cle, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, SUM(tokens_input) AS tin,
       SUM(tokens_output) AS tout, SUM(tokens_cache_read) AS tcr,
       SUM(tokens_cache_write) AS tcw, SUM(tokens_reasoning) AS treason
       FROM session WHERE ${FILTRE_PERIODE} GROUP BY 1 ORDER BY cout DESC`,

  P3: `SELECT json_extract(model,'$.providerID') AS fournisseur,
       json_extract(model,'$.id') AS modele,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
       FROM session WHERE model IS NOT NULL
       AND ${FILTRE_PERIODE} GROUP BY 1,2 ORDER BY cout DESC`,

  P4: `SELECT date(time_created/1000,'unixepoch','localtime') AS jour,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
       FROM session WHERE ${FILTRE_PERIODE} GROUP BY 1 ORDER BY 1 DESC LIMIT 30`,

  TOP: `SELECT id, title AS titre, agent, model,
       cost AS cout, tokens_input AS tin, tokens_output AS tout
       FROM session WHERE ${FILTRE_PERIODE} ORDER BY cost DESC LIMIT ?`,
});
