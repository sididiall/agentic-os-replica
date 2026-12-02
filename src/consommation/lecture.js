import { createHash } from "node:crypto";
import {
  copyFileSync,
  createReadStream,
  mkdirSync,
  renameSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { DatabaseSync } from "node:sqlite";

import {
  JOUR_LIMITE,
  LIMITE_DEFAUT,
  LIMITE_MAX,
  LIMITE_MIN,
  SQL,
  SQL_PERIODE,
} from "./requetes.js";

// Lecture seule d'opencode.db : parsing des champs, jamais de SQL construit.
export const INCONNU = "(inconnu)";

// TRD §2.1 : `model` est un JSON texte désérialisé côté pont.
// Ne plante jamais : forme inconnue rend (inconnu), sans exception.
export function analyserModele(texte) {
  if (typeof texte !== "string" || texte.length === 0) {
    return { fournisseur: INCONNU, modele: INCONNU };
  }
  try {
    const parsed = JSON.parse(texte);
    const fournisseur =
      typeof parsed?.providerID === "string" ? parsed.providerID : INCONNU;
    const modele = typeof parsed?.id === "string" ? parsed.id : INCONNU;
    return { fournisseur, modele };
  } catch {
    return { fournisseur: INCONNU, modele: INCONNU };
  }
}

// TRD §4 P2 : `agent` est une chaîne simple, parfois nulle.
export function etiquetteAgent(agent) {
  return typeof agent === "string" && agent.length > 0 ? agent : INCONNU;
}

// Journal local unique : une ligne par requête, jamais de contenu (sécurité M10).
export function journal(ligne) {
  process.stderr.write(`${new Date().toISOString()} ${ligne}\n`);
}

// Empreinte SHA-256 en flux : la base réelle dépasse 2 Gio, limite de readFileSync.
// Contrôle d'intégrité avant et après la suite (T-LEC-07).
export function empreinteFichier(chemin) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const flux = createReadStream(chemin);
    flux.on("error", reject);
    flux.on("data", (bloc) => hash.update(bloc));
    flux.on("end", () => resolve(hash.digest("hex")));
  });
}

function erreurBaseAbsente() {
  const err = new Error(
    "Base de consommation illisible : vérifiez le chemin configuré.",
  );
  err.code = "base_absente";
  return err;
}

// TRD §2.2 : ouverture readonly stricte, repli instantané VACUUM INTO quand
// le WAL refuse la lecture directe. Jamais de requête d'écriture (sécurité M1).
export function ouvrirLecture(chemin, options = {}) {
  const {
    forcerRepli = false,
    dossierSnapshot = null,
    delaiRepliMs = 300000,
  } = options;
  if (typeof chemin !== "string" || chemin.length === 0) {
    throw erreurBaseAbsente();
  }
  if (!forcerRepli) {
    try {
      const db = new DatabaseSync(chemin, { readOnly: true });
      return { db, modeRepli: false, instantaneAgeSec: 0 };
    } catch {
      // Bascule sur l'instantané ci-dessous, sans fuite de détail.
    }
  }
  const dossier = dossierSnapshot ?? join(tmpdir(), "opencode-snapshot");
  const instantane = join(dossier, "opencode-snapshot.db");
  try {
    mkdirSync(dossier, { recursive: true });
    let rafraichir = true;
    try {
      const ageMs = Date.now() - statSync(instantane).mtimeMs;
      rafraichir = ageMs > delaiRepliMs;
    } catch {
      rafraichir = true;
    }
    if (rafraichir) {
      // Écriture atomique tmp + rename, patron tickets/src/store.js:39-44.
      const tmp = `${instantane}.tmp`;
      copyFileSync(chemin, tmp);
      renameSync(tmp, instantane);
    }
    const ageSec = Math.max(
      0,
      Math.floor((Date.now() - statSync(instantane).mtimeMs) / 1000),
    );
    const db = new DatabaseSync(instantane, { readOnly: true });
    return { db, modeRepli: true, instantaneAgeSec: ageSec };
  } catch {
    throw erreurBaseAbsente();
  }
}

export function fermerLecture(lecture) {
  lecture.db.close();
  return { ...lecture, db: null };
}

// Bornes de période en millisecondes : nulles = chemin de contrôle littéral.
export function sansBornes(bornes) {
  return !bornes || (bornes.depuisMs == null && bornes.jusquMs == null);
}

function paramsPeriode(bornes) {
  const depuis = bornes?.depuisMs ?? null;
  const jusqu = bornes?.jusquMs ?? null;
  return [depuis, depuis, jusqu, jusqu];
}

// Contrat pont.yaml Totaux : cinq champs, aucun total fusionné.
export function lireTotaux(db, bornes = null) {
  const ligne = sansBornes(bornes)
    ? db.prepare(SQL.P1).get()
    : db.prepare(SQL_PERIODE.P1).get(...paramsPeriode(bornes));
  return {
    sessions: ligne.sessions,
    cout: ligne.cout ?? 0,
    tokensEntree: ligne.tin ?? 0,
    tokensSortie: ligne.tout ?? 0,
    cacheLu: ligne.tcr ?? 0,
  };
}

// Contrat LigneConso : cle, sessions, cout, tokens séparés (US-3.2).
// cache_write et reasoning lus en colonnes propres, jamais additionnés.
function versLigneConso(ligne) {
  return {
    cle: ligne.cle,
    sessions: ligne.sessions,
    cout: ligne.cout,
    tokensEntree: ligne.tin,
    tokensSortie: ligne.tout,
    cacheLu: ligne.tcr,
    cacheEcrit: ligne.tcw,
    raisonnement: ligne.treason,
  };
}

export function lireParAgent(db, bornes = null) {
  const lignes = sansBornes(bornes)
    ? db.prepare(SQL.P2_TOKENS).all()
    : db.prepare(SQL_PERIODE.P2_TOKENS).all(...paramsPeriode(bornes));
  return lignes.map(versLigneConso);
}

export function lireParModele(db, bornes = null) {
  const lignes = sansBornes(bornes)
    ? db.prepare(SQL.P3).all()
    : db.prepare(SQL_PERIODE.P3).all(...paramsPeriode(bornes));
  return lignes.map((ligne) => {
    const fournisseur = ligne.fournisseur ?? INCONNU;
    const modele = ligne.modele ?? INCONNU;
    return {
      cle: `${fournisseur}/${modele}`,
      fournisseur,
      modele,
      sessions: ligne.sessions,
      cout: ligne.cout ?? 0,
    };
  });
}

export function lireParJour(db, bornes = null) {
  const lignes = sansBornes(bornes)
    ? db.prepare(SQL.P4).all()
    : db.prepare(SQL_PERIODE.P4).all(...paramsPeriode(bornes));
  return lignes
    .map((ligne) => ({
      cle: ligne.jour,
      sessions: ligne.sessions,
      cout: ligne.cout ?? 0,
    }))
    .slice(0, JOUR_LIMITE);
}

function borneLimite(limite) {
  return Number.isInteger(limite) &&
    limite >= LIMITE_MIN &&
    limite <= LIMITE_MAX
    ? limite
    : LIMITE_DEFAUT;
}

// Contrat Session : dates ISO, agent étiqueté, modèle désérialisé.
function versSession(ligne) {
  if (!ligne) return null;
  const { fournisseur, modele } = analyserModele(ligne.model);
  return {
    id: ligne.id,
    parentId: ligne.parentId,
    titre: ligne.titre,
    agent: etiquetteAgent(ligne.agent),
    modele,
    fournisseur,
    debut: new Date(ligne.debut).toISOString(),
    fin: new Date(ligne.fin).toISOString(),
    cout: ligne.cout,
    tokens: { entree: ligne.tin, sortie: ligne.tout, cacheLu: ligne.tcr },
  };
}

export function listerSessions(
  db,
  { agent = null, limite = LIMITE_DEFAUT } = {},
) {
  const filtre = typeof agent === "string" && agent.length > 0 ? agent : null;
  const lignes = db.prepare(SQL.LISTE).all(filtre, filtre, borneLimite(limite));
  return lignes.map(versSession);
}

export function lireSession(db, id) {
  if (typeof id !== "string" || id.length === 0) return null;
  return versSession(db.prepare(SQL.DETAIL).get(id));
}

// US-3.3 : ordre décroissant imposé par SQL.TOP, lien via l'identifiant.
export function lireTopCouteuses(db, limite = LIMITE_DEFAUT, bornes = null) {
  const lignes = sansBornes(bornes)
    ? db.prepare(SQL.TOP).all(borneLimite(limite))
    : db
        .prepare(SQL_PERIODE.TOP)
        .all(...paramsPeriode(bornes), borneLimite(limite));
  return lignes.map((ligne) => ({
    id: ligne.id,
    titre: ligne.titre,
    agent: etiquetteAgent(ligne.agent),
    cout: ligne.cout,
    tokens: { entree: ligne.tin, sortie: ligne.tout },
  }));
}
