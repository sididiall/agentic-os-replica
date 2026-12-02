import { randomUUID } from "node:crypto";
import {
  ageInstantaneSec,
  lireConso,
  lireParAgent,
  lireSession,
  lireTotaux,
  listerSessions,
  normaliserAgent,
  validerBornes,
  validerLimite,
} from "./lecture.js";
import { journaliser } from "./logger.js";

// Enveloppe constante du pont : { ok, data } ou { ok: false, errors }.
// Erreurs en francais, sans chemin, sans SQL, sans contenu de base.
export function enveloppeOk(data) {
  return { ok: true, data: { ...data } };
}

export function enveloppeListe(items) {
  return { ok: true, data: items.map((item) => ({ ...item })) };
}

export function enveloppeErr(errors) {
  return { ok: false, errors: [...errors] };
}

export function erreurInterne(correlationId) {
  return { ok: false, errors: [`erreur interne (${correlationId})`] };
}

export { validerLimite };

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function dateValide(iso) {
  if (!DATE_RE.test(iso)) return false;
  return !Number.isNaN(Date.parse(`${iso}T00:00:00`));
}

export function validerDates(depuis, jusqu) {
  if (depuis === undefined) depuis = null;
  if (jusqu === undefined) jusqu = null;
  if (depuis === null && jusqu === null) return { depuis: null, jusqu: null };
  if (typeof depuis !== "string" || typeof jusqu !== "string") {
    throw new Error("date invalide, format attendu AAAA-MM-JJ");
  }
  // Delegation du controle de coherence a la couche lecture.
  validerBornes(depuis, jusqu);
  if (!dateValide(depuis) || !dateValide(jusqu)) {
    throw new Error("date invalide, valeur inconnue");
  }
  return { depuis, jusqu };
}

export function validerId(id) {
  if (typeof id !== "string" || id.length === 0) {
    throw new Error("identifiant invalide, chaine non vide attendue");
  }
  if (id.includes("/") || id.includes("\\") || id.includes("..")) {
    throw new Error("identifiant invalide, chemin refuse");
  }
  return id;
}

// Origin allow-list fail-closed. Absence d Origin = appel same-origin, accepte.
export function verifierOrigine(origin, allowList) {
  if (!origin) return true;
  if (!Array.isArray(allowList) || !allowList.includes(origin)) {
    throw Object.assign(new Error("origine refusee"), {
      code: 403,
      codeMetier: "forbidden_origin",
    });
  }
  return true;
}

// Le pont n ecoute que la boucle locale. 0.0.0.0 refuse au demarrage.
export function verifierBoucleLocale(hote) {
  const locaux = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1", "localhost"]);
  if (!locaux.has(hote)) {
    throw new Error("hote refuse, ecoute sur la boucle locale uniquement");
  }
  return true;
}

function repondre(requete, reponse, code, corps) {
  const debut = requete?.debut ?? Date.now();
  journaliser({
    methode: requete?.methode ?? "GET",
    route: requete?.route ?? "?",
    code,
    dureeMs: Date.now() - debut,
  });
  return reponse.code(code).send(corps);
}

// Handlers montes par serveur.js. Chaque handler renvoie l enveloppe
// et ne laisse fuir ni chemin, ni SQL, ni contenu de base.
export function creerHandlers({ getDb, cheminBase, getCompteurs }) {
  const lireSante = (requete, reponse) => {
    const compteurs =
      typeof getCompteurs === "function"
        ? getCompteurs()
        : { requetes: 0, dureeMedianeMs: 0 };
    return repondre(requete, reponse, 200, {
      ok: true,
      data: {
        base: "opencode.db",
        instantaneAgeSec: ageInstantaneSec(cheminBase),
        requetes: compteurs.requetes,
        dureeMedianeMs: compteurs.dureeMedianeMs,
        modeRepli: Boolean(getDb()?.modeRepli),
      },
    });
  };

  const listerAgents = (requete, reponse) => {
    const lignes = lireParAgent(getDb().db).map((l) => ({
      agent: normaliserAgent(l.agent),
      sessions: l.sessions,
      cout: l.cout,
      derniereActivite:
        l.derniereActivite === null || l.derniereActivite === undefined
          ? null
          : new Date(l.derniereActivite).toISOString(),
    }));
    return repondre(requete, reponse, 200, {
      ok: true,
      data: lignes,
    });
  };

  const listerLesSessions = (requete, reponse) => {
    const { agent, limite } = requete.query ?? {};
    const sessions = listerSessions(getDb().db, { agent, limite });
    return repondre(requete, reponse, 200, {
      ok: true,
      data: sessions,
    });
  };

  const lireUneSession = (requete, reponse) => {
    const id = validerId(requete.params?.id);
    const session = lireSession(getDb().db, id);
    if (!session) {
      return repondre(requete, reponse, 404, {
        ok: false,
        errors: ["session inconnue"],
      });
    }
    return repondre(requete, reponse, 200, { ok: true, data: session });
  };

  const lireConsommation = (requete, reponse) => {
    const { depuis, jusqu } = validerDates(
      requete.query?.depuis,
      requete.query?.jusqu,
    );
    const conso = lireConso(getDb().db, { depuis, jusqu });
    return repondre(requete, reponse, 200, { ok: true, data: conso });
  };

  const resumerTotaux = (requete, reponse) => {
    const totaux = lireTotaux(getDb().db);
    return repondre(requete, reponse, 200, { ok: true, data: totaux });
  };

  return {
    lireSante,
    listerAgents,
    listerLesSessions,
    lireUneSession,
    lireConsommation,
    resumerTotaux,
  };
}

// Table de montage, alignée sur docs/api/pont.yaml ligne par ligne.
// Le serveur Fastify du pont itère ce tableau : aucune route hors contrat.
export const TABLE_ROUTES = [
  {
    methode: "GET",
    chemin: "/health",
    operationId: "lireSante",
    handler: "lireSante",
  },
  {
    methode: "GET",
    chemin: "/api/agents",
    operationId: "listerAgents",
    handler: "listerAgents",
  },
  {
    methode: "GET",
    chemin: "/api/sessions",
    operationId: "listerSessions",
    handler: "listerLesSessions",
  },
  {
    methode: "GET",
    chemin: "/api/sessions/:id",
    operationId: "lireSession",
    handler: "lireUneSession",
  },
  {
    methode: "GET",
    chemin: "/api/conso",
    operationId: "lireConsommation",
    handler: "lireConsommation",
  },
];

// Limites TRD section 6 : 100 requêtes par minute global, 20 sur POST.
// La brique n expose aucun POST ; la limite globale s applique au montage.
export const LIMITE_GLOBALE = { max: 100, fenetre: "1 minute" };

// Compteurs exposés dans /health : requêtes, durée médiane, âge instantané.
// Durees en anneau borne, moyenne glissante sans allocation par requete.
export function creerCompteurs(taille = 200) {
  const durees = [];
  let requetes = 0;
  return {
    noter(dureeMs) {
      requetes += 1;
      durees.push(dureeMs);
      if (durees.length > taille) durees.shift();
    },
    lire() {
      if (durees.length === 0) return { requetes, dureeMedianeMs: 0 };
      const triees = [...durees].sort((a, b) => a - b);
      return {
        requetes,
        dureeMedianeMs: triees[Math.floor(triees.length / 2)],
      };
    },
  };
}

// Convertit une erreur applicative en reponse HTTP sans fuite.
export function repondreErreur(requete, reponse, err) {
  if (err?.codeMetier === "forbidden_origin") {
    return repondre(requete, reponse, 403, {
      ok: false,
      errors: ["origine refusee"],
      code: "forbidden_origin",
    });
  }
  if (
    /limite|date|identifiant|invalide|attendue|refuse/.test(err?.message ?? "")
  ) {
    return repondre(requete, reponse, 400, {
      ok: false,
      errors: [err.message],
    });
  }
  return repondre(requete, reponse, 500, erreurInterne(randomUUID()));
}
