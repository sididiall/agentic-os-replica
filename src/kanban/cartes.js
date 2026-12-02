// Domaine kanban : cartes et transitions sur base SQLite dediee (TRD 2.3).
// N'ouvre jamais opencode.db. Requetes preparees uniquement, retours par copie.
// Moteur : node:sqlite (stdlib, sans dependance native) ; contrat inchange.

import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { canTransition, NEXT } from "./transitions.js";
import {
  validerCreation,
  validerModification,
  validerTransition,
} from "./valider.js";

// Journal local unique : anneau en memoire, jamais de console.log.
// Ne recoit que des evenements techniques (operation, code, duree),
// jamais de contenu de requete ni de titre (securite M10).
const anneau = [];
export function journal(evenement) {
  anneau.push({ ...evenement, horodate: new Date().toISOString() });
  if (anneau.length > 200) anneau.splice(0, anneau.length - 200);
  return anneau.length;
}

const DDL = `
CREATE TABLE IF NOT EXISTS carte (
  id            TEXT PRIMARY KEY,
  titre         TEXT NOT NULL CHECK (length(titre) BETWEEN 3 AND 200),
  description   TEXT NOT NULL DEFAULT '',
  etat          TEXT NOT NULL CHECK (etat IN ('backlog','running','review','done')),
  priorite      TEXT NOT NULL CHECK (priorite IN ('low','normal','high','urgent')),
  agent         TEXT,
  skill         TEXT,
  budget_tokens INTEGER CHECK (budget_tokens IS NULL OR budget_tokens > 0),
  session_id    TEXT,
  position      INTEGER NOT NULL DEFAULT 0,
  cree_le       TEXT NOT NULL,
  maj_le        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transition (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  carte_id  TEXT NOT NULL REFERENCES carte(id) ON DELETE CASCADE,
  de        TEXT NOT NULL,
  vers      TEXT NOT NULL,
  acteur    TEXT NOT NULL CHECK (acteur IN ('humain','agent')),
  motif     TEXT,
  horodate  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_carte_etat ON carte(etat, position);
CREATE INDEX IF NOT EXISTS idx_transition_carte ON transition(carte_id, horodate);
`;

export function ouvrirKanban(chemin = ":memory:") {
  const db = new DatabaseSync(chemin);
  db.exec(DDL);
  return db;
}

function versCarte(ligne) {
  if (!ligne) return null;
  return {
    id: ligne.id,
    titre: ligne.titre,
    description: ligne.description,
    etat: ligne.etat,
    priorite: ligne.priorite,
    agent: ligne.agent,
    skill: ligne.skill,
    budgetTokens: ligne.budget_tokens,
    sessionId: ligne.session_id,
    position: ligne.position,
    creeLe: ligne.cree_le,
    majLe: ligne.maj_le,
  };
}

function versTransition(ligne) {
  return {
    de: ligne.de,
    vers: ligne.vers,
    acteur: ligne.acteur,
    motif: ligne.motif,
    horodate: ligne.horodate,
  };
}

const requetes = new WeakMap();
function preparees(db) {
  let r = requetes.get(db);
  if (!r) {
    r = {
      insererCarte: db.prepare(
        `INSERT INTO carte (id, titre, description, etat, priorite, agent, skill,
          budget_tokens, session_id, position, cree_le, maj_le)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ),
      insererTransition: db.prepare(
        `INSERT INTO transition (carte_id, de, vers, acteur, motif, horodate)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ),
      lireCarte: db.prepare(`SELECT * FROM carte WHERE id = ?`),
      listerCartes: db.prepare(`SELECT * FROM carte ORDER BY etat, position`),
      toucherEtat: db.prepare(
        `UPDATE carte SET etat = ?, maj_le = ? WHERE id = ?`,
      ),
      lireHistorique: db.prepare(
        `SELECT de, vers, acteur, motif, horodate FROM transition
         WHERE carte_id = ? ORDER BY horodate`,
      ),
    };
    requetes.set(db, r);
  }
  return r;
}

function transact(db, operation) {
  db.exec("BEGIN");
  try {
    const resultat = operation();
    db.exec("COMMIT");
    return resultat;
  } catch (erreur) {
    db.exec("ROLLBACK");
    throw erreur;
  }
}

export function creerCarte(db, corps, options = {}) {
  const debut = Date.now();
  const errors = validerCreation(corps);
  if (errors.length > 0) return { ok: false, errors };
  const acteur = options.acteur ?? "humain";
  if (!["humain", "agent"].includes(acteur)) {
    return {
      ok: false,
      errors: ["acteur : valeur attendue parmi humain, agent"],
    };
  }
  const maintenant = new Date().toISOString();
  const carte = {
    id: randomUUID(),
    titre: corps.titre,
    description: corps.description ?? "",
    etat: "backlog",
    priorite: corps.priorite ?? "normal",
    agent: corps.agent ?? null,
    skill: corps.skill ?? null,
    budgetTokens: corps.budgetTokens ?? null,
    sessionId: corps.sessionId ?? null,
    position: corps.position ?? 0,
    creeLe: maintenant,
    majLe: maintenant,
  };
  const r = preparees(db);
  transact(db, () => {
    r.insererCarte.run(
      carte.id,
      carte.titre,
      carte.description,
      carte.etat,
      carte.priorite,
      carte.agent,
      carte.skill,
      carte.budgetTokens,
      carte.sessionId,
      carte.position,
      carte.creeLe,
      carte.majLe,
    );
    r.insererTransition.run(
      carte.id,
      "backlog",
      "backlog",
      acteur,
      options.motif ?? null,
      maintenant,
    );
  });
  journal({ operation: "creerCarte", code: 201, dureeMs: Date.now() - debut });
  return { ok: true, data: { ...carte } };
}

export function listerCartes(db) {
  const r = preparees(db);
  const lignes = r.listerCartes.all();
  const groupe = { backlog: [], running: [], review: [], done: [] };
  for (const ligne of lignes) {
    const carte = versCarte(ligne);
    groupe[carte.etat].push(carte);
  }
  return { ok: true, data: groupe };
}

export function modifierCarte(db, id, patch) {
  const errors = validerModification(patch);
  if (errors.length > 0) return { ok: false, errors };
  const r = preparees(db);
  const existante = r.lireCarte.get(id);
  if (!existante) return { ok: false, errors: ["carte : introuvable"] };
  const champs = [];
  const valeurs = [];
  const passerelle = {
    titre: "titre",
    description: "description",
    priorite: "priorite",
    agent: "agent",
    skill: "skill",
    budgetTokens: "budget_tokens",
    sessionId: "session_id",
    position: "position",
  };
  for (const [cle, colonne] of Object.entries(passerelle)) {
    if (cle in patch) {
      champs.push(`${colonne} = ?`);
      valeurs.push(patch[cle] ?? null);
    }
  }
  if (champs.length === 0)
    return { ok: false, errors: ["corps : aucun champ modifiable"] };
  const maintenant = new Date().toISOString();
  const sql = `UPDATE carte SET ${champs.join(", ")}, maj_le = ? WHERE id = ?`;
  db.prepare(sql).run(...valeurs, maintenant, id);
  const relue = versCarte(r.lireCarte.get(id));
  return { ok: true, data: { ...relue } };
}

export function deplacerCarte(db, id, demande) {
  const debut = Date.now();
  const errors = validerTransition(demande);
  if (errors.length > 0) return { ok: false, errors };
  const r = preparees(db);
  // Garde TOCTOU (tickets/src/store.js:86-104) : relecture de l'etat
  // et re-test du graphe a l'interieur de la transaction.
  const resultat = transact(db, () => {
    const ligne = r.lireCarte.get(id);
    if (!ligne) return { ok: false, errors: ["carte : introuvable"] };
    if (!canTransition(ligne.etat, demande.vers)) {
      return {
        ok: false,
        errors: [`transition ${ligne.etat} -> ${demande.vers} refusee`],
        code: "transition_refusee",
        de: ligne.etat,
        vers: demande.vers,
        autorisees: [...(NEXT[ligne.etat] ?? [])],
      };
    }
    const maintenant = new Date().toISOString();
    r.toucherEtat.run(demande.vers, maintenant, id);
    r.insererTransition.run(
      id,
      ligne.etat,
      demande.vers,
      demande.acteur,
      demande.motif ?? null,
      maintenant,
    );
    return { ok: true, data: { ...versCarte(r.lireCarte.get(id)) } };
  });
  journal({
    operation: "deplacerCarte",
    code: resultat.ok ? 200 : 409,
    dureeMs: Date.now() - debut,
  });
  return resultat;
}

export function lireHistorique(db, carteId) {
  const r = preparees(db);
  const carte = r.lireCarte.get(carteId);
  if (!carte) return { ok: false, errors: ["carte : introuvable"] };
  const lignes = r.lireHistorique.all(carteId);
  return {
    ok: true,
    data: lignes.map((ligne) => ({ ...versTransition(ligne) })),
  };
}
