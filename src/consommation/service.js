import { LIMITE_DEFAUT, LIMITE_MAX, LIMITE_MIN } from "./requetes.js";
import {
  fermerLecture,
  journal,
  lireParAgent,
  lireParJour,
  lireParModele,
  lireSession,
  lireTopCouteuses,
  lireTotaux,
  listerSessions,
  ouvrirLecture,
} from "./lecture.js";

// Phrase d'état vide imposée par ui-contrat.md, jamais un zéro seul.
export const MESSAGE_PERIODE_VIDE = "période sans donnée";
const MS_PAR_JOUR = 86400000;

// Erreur à double face : libellé français, code machine asserté en test.
function erreurMetier(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export function validerLimite(limite) {
  if (limite === undefined || limite === null) {
    return { ok: true, valeur: LIMITE_DEFAUT };
  }
  if (!Number.isInteger(limite) || limite < LIMITE_MIN || limite > LIMITE_MAX) {
    return {
      ok: false,
      erreurs: [`limite : entier entre ${LIMITE_MIN} et ${LIMITE_MAX}`],
    };
  }
  return { ok: true, valeur: limite };
}

const DATE_JOUR = /^(\d{4})-(\d{2})-(\d{2})$/;

function versBornes(depuis, jusqu) {
  const debut = Date.parse(`${depuis}T00:00:00Z`);
  const fin = Date.parse(`${jusqu}T00:00:00Z`) + MS_PAR_JOUR;
  if (Number.isNaN(debut) || Number.isNaN(fin - MS_PAR_JOUR)) return null;
  return { depuisMs: debut, jusquMs: fin };
}

export function validerPeriode(depuis, jusqu) {
  const erreurs = [];
  for (const [nom, valeur] of [
    ["depuis", depuis],
    ["jusqu", jusqu],
  ]) {
    if (valeur === undefined || valeur === null) continue;
    if (
      typeof valeur !== "string" ||
      !DATE_JOUR.test(valeur) ||
      Number.isNaN(Date.parse(valeur))
    ) {
      erreurs.push(`${nom} : date au format AAAA-MM-JJ`);
    }
  }
  if (erreurs.length === 0 && depuis && jusqu && depuis > jusqu) {
    erreurs.push("depuis : antérieur ou égal à jusqu");
  }
  if (erreurs.length > 0) return { ok: false, erreurs };
  if (!depuis && !jusqu) return { ok: true, bornes: null };
  const bornes = versBornes(depuis ?? "1970-01-01", jusqu ?? "2999-12-31");
  if (!bornes) return { ok: false, erreurs: ["periode : dates invalides"] };
  return { ok: true, bornes };
}

export function enveloppeOk(data) {
  return { ok: true, data };
}

export function enveloppeErreur(erreurs) {
  return { ok: false, errors: erreurs };
}

// Service de la route GET /api/conso : validation, enveloppe, cache 10 s.
// Le cache ne couvre que cette route (TRD §7), invalidé au repli instantané.
export function creerService(chemin, options = {}) {
  const {
    delaiCacheMs = 10000,
    maintenant = () => Date.now(),
    dossierSnapshot = null,
    journaliser = journal,
  } = options;
  const lecture = ouvrirLecture(chemin, { dossierSnapshot });
  const cache = new Map();
  const service = {
    compteurRequetes: 0,
    modeRepli: lecture.modeRepli,
    instantaneAgeSec: lecture.instantaneAgeSec,

    fermer() {
      fermerLecture(lecture);
      cache.clear();
      return true;
    },

    invaliderCache() {
      cache.clear();
    },

    lireConso({ depuis = null, jusqu = null } = {}) {
      const debut = maintenant();
      const periode = validerPeriode(depuis ?? undefined, jusqu ?? undefined);
      if (!periode.ok) {
        return reponse(
          400,
          "GET /api/conso",
          debut,
          enveloppeErreur(periode.erreurs),
        );
      }
      const cle = JSON.stringify(periode.bornes);
      const congele = cache.get(cle);
      if (congele && maintenant() < congele.expire) {
        return reponse(200, "GET /api/conso", debut, enveloppeOk(congele.data));
      }
      const data = calculerConso(lecture.db, periode.bornes);
      cache.set(cle, { expire: maintenant() + delaiCacheMs, data });
      service.compteurRequetes += 1;
      return reponse(200, "GET /api/conso", debut, enveloppeOk(data));
    },

    listerSessions({ agent = null, limite = null } = {}) {
      const debut = maintenant();
      const valide = validerLimite(limite);
      if (!valide.ok) {
        return reponse(
          400,
          "GET /api/sessions",
          debut,
          enveloppeErreur(valide.erreurs),
        );
      }
      const data = listerSessions(lecture.db, { agent, limite: valide.valeur });
      return reponse(200, "GET /api/sessions", debut, enveloppeOk(data));
    },

    lireSession(id) {
      const debut = maintenant();
      const data = lireSession(lecture.db, id);
      if (!data) {
        return reponse(
          404,
          "GET /api/sessions/:id",
          debut,
          enveloppeErreur(["session inconnue"]),
        );
      }
      return reponse(200, "GET /api/sessions/:id", debut, enveloppeOk(data));
    },

    lireTop(limite = null) {
      const debut = maintenant();
      const valide = validerLimite(limite);
      if (!valide.ok) {
        return reponse(
          400,
          "GET /api/conso",
          debut,
          enveloppeErreur(valide.erreurs),
        );
      }
      const data = lireTopCouteuses(lecture.db, valide.valeur);
      return reponse(200, "GET /api/conso", debut, enveloppeOk(data));
    },
  };

  function reponse(statut, route, debut, corps) {
    journaliser(`${route} ${statut} ${maintenant() - debut}ms`);
    return { statut, corps };
  }

  return service;
}

// T-LEC-11 : période sans session rend vide vrai et la phrase attendue.
function calculerConso(db, bornes) {
  const totaux = lireTotaux(db, bornes);
  if (totaux.sessions === 0) {
    return {
      vide: true,
      message: MESSAGE_PERIODE_VIDE,
      totaux,
      parAgent: [],
      parModele: [],
      parJour: [],
      top: [],
    };
  }
  return {
    vide: false,
    totaux,
    parAgent: lireParAgent(db, bornes),
    parModele: lireParModele(db, bornes),
    parJour: lireParJour(db, bornes),
    top: lireTopCouteuses(db, LIMITE_DEFAUT, bornes),
  };
}

export { erreurMetier };
