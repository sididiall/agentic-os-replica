import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";

// Requetes de controle, texte litteral du TRD section 4.
// Aucune ne touche part, message, session_message, event ni blob.
export const SQL_P1 = `SELECT COUNT(*) AS sessions, ROUND(SUM(cost), 4) AS cout,
       SUM(tokens_input) AS tin, SUM(tokens_output) AS tout,
       SUM(tokens_cache_read) AS tcr
FROM session`;

export const SQL_P2 = `SELECT COALESCE(agent,'(inconnu)') AS agent, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, MAX(time_updated) AS derniereActivite
FROM session GROUP BY 1 ORDER BY cout DESC`;

export const SQL_P3 = `SELECT json_extract(model,'$.providerID') AS fournisseur,
       json_extract(model,'$.id') AS modele,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
FROM session WHERE model IS NOT NULL GROUP BY 1,2 ORDER BY cout DESC`;

export const SQL_P4 = `SELECT date(time_created/1000,'unixepoch','localtime') AS jour,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
FROM session GROUP BY 1 ORDER BY 1 DESC LIMIT 30`;

const SQL_LISTE = `SELECT id, parent_id AS parentId, title AS titre, agent, model,
       cost AS cout, tokens_input AS tin, tokens_output AS tout,
       tokens_cache_read AS tcr, time_created AS debut, time_updated AS fin
FROM session
WHERE (? IS NULL OR COALESCE(agent,'(inconnu)') = ?)
ORDER BY time_updated DESC LIMIT ?`;

const SQL_DETAIL = `SELECT id, parent_id AS parentId, title AS titre, agent, model,
       cost AS cout, tokens_input AS tin, tokens_output AS tout,
       tokens_cache_read AS tcr, time_created AS debut, time_updated AS fin
FROM session WHERE id = ?`;

const SQL_TODOS = `SELECT content, status, priority, position
FROM todo WHERE session_id = ? ORDER BY position`;

const SQL_CONSO_AGENT = `SELECT COALESCE(agent,'(inconnu)') AS cle, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, SUM(tokens_input) AS tin,
       SUM(tokens_output) AS tout, SUM(tokens_cache_read) AS tcr
FROM session GROUP BY 1 ORDER BY cout DESC`;

const SQL_CONSO_MODELE = `SELECT json_extract(model,'$.providerID') AS fournisseur,
       json_extract(model,'$.id') AS modele, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, SUM(tokens_input) AS tin,
       SUM(tokens_output) AS tout, SUM(tokens_cache_read) AS tcr
FROM session WHERE model IS NOT NULL GROUP BY 1,2 ORDER BY cout DESC`;

const SQL_CONSO_JOUR = `SELECT date(time_created/1000,'unixepoch','localtime') AS jour,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout,
       SUM(tokens_input) AS tin, SUM(tokens_output) AS tout,
       SUM(tokens_cache_read) AS tcr
FROM session GROUP BY 1 ORDER BY 1 DESC LIMIT 30`;

const INCONNU = "(inconnu)";
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CACHE_MS = 10_000;
const cacheConso = new Map();

export function normaliserAgent(agent) {
  if (typeof agent !== "string") return INCONNU;
  if (agent.trim().length === 0) return INCONNU;
  return agent;
}

// model est un JSON texte {"id","providerID","variant"}.
// Deserialise cote pont, jamais de recherche de sous-chaine.
export function parseModele(texte) {
  if (texte === null || texte === undefined) {
    return { fournisseur: INCONNU, modele: INCONNU };
  }
  if (typeof texte !== "string") {
    return { fournisseur: INCONNU, modele: INCONNU };
  }
  let parsed;
  try {
    parsed = JSON.parse(texte);
  } catch {
    return { fournisseur: INCONNU, modele: INCONNU };
  }
  const fournisseur =
    typeof parsed?.providerID === "string" && parsed.providerID.length > 0
      ? parsed.providerID
      : INCONNU;
  const modele =
    typeof parsed?.id === "string" && parsed.id.length > 0
      ? parsed.id
      : INCONNU;
  return { fournisseur, modele };
}

function versMs(iso, fin) {
  const m = DATE_RE.exec(iso);
  if (!m) throw new Error("date invalide, format attendu AAAA-MM-JJ");
  const ms = Date.parse(fin ? `${iso}T23:59:59` : `${iso}T00:00:00`);
  if (Number.isNaN(ms)) throw new Error("date invalide, valeur inconnue");
  return ms;
}

export function validerLimite(limite) {
  if (limite === undefined || limite === null || limite === "") return 50;
  const n = Number(limite);
  if (!Number.isInteger(n) || n < 1 || n > 200) {
    throw new Error("limite invalide, entier attendu entre 1 et 200");
  }
  return n;
}

export function validerBornes(depuis, jusqu) {
  if (depuis === undefined || depuis === null) depuis = null;
  if (jusqu === undefined || jusqu === null) jusqu = null;
  if (depuis === null && jusqu === null)
    return { depuisMs: null, jusquMs: null };
  if (typeof depuis !== "string" || typeof jusqu !== "string") {
    throw new Error("date invalide, format attendu AAAA-MM-JJ");
  }
  const depuisMs = versMs(depuis, false);
  const jusquMs = versMs(jusqu, true);
  if (depuisMs > jusquMs) {
    throw new Error("date invalide, la date de debut suit la date de fin");
  }
  return { depuisMs, jusquMs };
}

function clausePeriode(depuisMs, jusquMs) {
  if (depuisMs === null) return { filtre: "", params: [] };
  return {
    filtre: "WHERE time_created >= ? AND time_created <= ?",
    params: [depuisMs, jusquMs],
  };
}

function horodate(ms) {
  if (ms === null || ms === undefined) return null;
  return new Date(ms).toISOString();
}

function rangerSession(ligne) {
  const modele = parseModele(ligne.model);
  return {
    id: ligne.id,
    parentId: ligne.parentId,
    titre: ligne.titre,
    agent: normaliserAgent(ligne.agent),
    modele: modele.modele,
    fournisseur: modele.fournisseur,
    debut: horodate(ligne.debut),
    fin: horodate(ligne.fin),
    cout: ligne.cout ?? 0,
    tokens: {
      entree: ligne.tin ?? 0,
      sortie: ligne.tout ?? 0,
      cacheLu: ligne.tcr ?? 0,
    },
  };
}

// Ouverture imposee TRD 2.2 : readonly strict, aucun pragma d ecriture.
// Moteur : node:sqlite (stdlib). readOnly refuse l ecriture et l ouverture
// d un fichier absent, comme fileMustExist avant lui.
// Repli instantane si le WAL refuse : instantane VACUUM INTO rafraichi
// au plus toutes les 5 minutes, mention du retard via modeRepli.
export function ouvrirLecture({ cheminBase, cheminInstantane }) {
  try {
    const db = new DatabaseSync(cheminBase, { readOnly: true });
    return { db, modeRepli: false, source: cheminBase };
  } catch {
    if (!cheminInstantane || !existsSync(cheminInstantane)) {
      throw new Error(
        "base indisponible et aucun instantane local, reessayez plus tard",
      );
    }
    const db = new DatabaseSync(cheminInstantane, { readOnly: true });
    return { db, modeRepli: true, source: cheminInstantane };
  }
}

export function empreinteFichier(chemin) {
  return createHash("sha256").update(readFileSync(chemin)).digest("hex");
}

export function ageInstantaneSec(chemin) {
  try {
    const stats = statSync(chemin);
    return Math.max(0, Math.round((Date.now() - stats.mtimeMs) / 1000));
  } catch {
    return -1;
  }
}

export function lireTotaux(db) {
  const ligne = db.prepare(SQL_P1).get();
  return {
    sessions: ligne.sessions ?? 0,
    cout: ligne.cout ?? 0,
    tin: ligne.tin ?? 0,
    tout: ligne.tout ?? 0,
    tcr: ligne.tcr ?? 0,
  };
}

export function lireParAgent(db) {
  return db.prepare(SQL_P2).all();
}

export function lireParModele(db) {
  return db.prepare(SQL_P3).all();
}

export function lireParJour(db, { depuis, jusqu } = {}) {
  const { depuisMs, jusquMs } = validerBornes(depuis, jusqu);
  if (depuisMs === null) return db.prepare(SQL_P4).all();
  return db
    .prepare(
      `SELECT date(time_created/1000,'unixepoch','localtime') AS jour,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout
       FROM session WHERE time_created >= ? AND time_created <= ?
       GROUP BY 1 ORDER BY 1 DESC LIMIT 30`,
    )
    .all(depuisMs, jusquMs);
}

export function listerSessions(db, { agent, limite } = {}) {
  const borne = validerLimite(limite);
  const nom = agent === undefined || agent === null ? null : String(agent);
  return db.prepare(SQL_LISTE).all(nom, nom, borne).map(rangerSession);
}

export function lireSession(db, id) {
  if (typeof id !== "string" || id.length === 0 || id.includes("/")) {
    throw new Error("identifiant de session invalide");
  }
  const ligne = db.prepare(SQL_DETAIL).get(id);
  if (!ligne) return null;
  const session = rangerSession(ligne);
  const todos = db.prepare(SQL_TODOS).all(id);
  return { ...session, todos: todos.map((t) => ({ ...t })) };
}

// Cache memoire 10 s sur la consommation seule, cle normalisee.
// Invalide par rafraichissement de l instantane cote serveur.
function calculerConso(db, filtre, params) {
  const totaux = db
    .prepare(
      `SELECT COUNT(*) AS sessions, ROUND(SUM(cost), 4) AS cout,
       SUM(tokens_input) AS tin, SUM(tokens_output) AS tout,
       SUM(tokens_cache_read) AS tcr FROM session ${filtre}`,
    )
    .get(...params);
  const parAgent = db
    .prepare(
      `SELECT COALESCE(agent,'(inconnu)') AS cle, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, SUM(tokens_input) AS tin,
       SUM(tokens_output) AS tout, SUM(tokens_cache_read) AS tcr
       FROM session ${filtre} GROUP BY 1 ORDER BY cout DESC`,
    )
    .all(...params);
  const parModele = db
    .prepare(
      `SELECT json_extract(model,'$.providerID') AS fournisseur,
       json_extract(model,'$.id') AS modele, COUNT(*) AS sessions,
       ROUND(SUM(cost),4) AS cout, SUM(tokens_input) AS tin,
       SUM(tokens_output) AS tout, SUM(tokens_cache_read) AS tcr
       FROM session ${filtre === "" ? "WHERE model IS NOT NULL" : `${filtre} AND model IS NOT NULL`}
       GROUP BY 1,2 ORDER BY cout DESC`,
    )
    .all(...params);
  const parJour = db
    .prepare(
      `SELECT date(time_created/1000,'unixepoch','localtime') AS jour,
       COUNT(*) AS sessions, ROUND(SUM(cost),4) AS cout,
       SUM(tokens_input) AS tin, SUM(tokens_output) AS tout,
       SUM(tokens_cache_read) AS tcr
       FROM session ${filtre} GROUP BY 1 ORDER BY 1 DESC LIMIT 30`,
    )
    .all(...params);
  return {
    totaux: {
      sessions: totaux.sessions ?? 0,
      cout: totaux.cout ?? 0,
      tin: totaux.tin ?? 0,
      tout: totaux.tout ?? 0,
      tcr: totaux.tcr ?? 0,
    },
    parAgent: parAgent.map((l) => ({ ...l })),
    parModele: parModele.map((l) => ({ ...l })),
    parJour: parJour.map((l) => ({ ...l })),
  };
}

export function lireConso(db, { depuis, jusqu } = {}) {
  const bornes = validerBornes(depuis, jusqu);
  const cle = `${bornes.depuisMs ?? ""}|${bornes.jusquMs ?? ""}`;
  const cached = cacheConso.get(cle);
  if (cached && cached.expire > Date.now()) return cached.valeur;
  const { filtre, params } = clausePeriode(bornes.depuisMs, bornes.jusquMs);
  const valeur = calculerConso(db, filtre, params);
  cacheConso.set(cle, { valeur, expire: Date.now() + CACHE_MS });
  return valeur;
}

export function purgerCacheConso() {
  cacheConso.clear();
}
