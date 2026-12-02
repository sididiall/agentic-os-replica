// Pont AGENT.OS : assemble la lecture OpenCode et le kanban local.
// Ecoute 127.0.0.1:7799, enveloppe { ok, data, errors } partout.
// Aucune logique metier ici : lecture via mission-control, kanban via cartes.
// Journal : une ligne par requete (methode, route, code, duree), jamais de contenu.

import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  creerCompteurs,
  creerHandlers,
  repondreErreur,
  TABLE_ROUTES,
  validerDates,
  validerId,
  verifierBoucleLocale,
  verifierOrigine,
} from "./mission-control/routes-lecture.js";
import { journaliser } from "./mission-control/logger.js";
import { lireConso, ouvrirLecture } from "./mission-control/lecture.js";
import {
  creerCarte,
  deplacerCarte,
  lireHistorique,
  listerCartes,
  modifierCarte,
  ouvrirKanban,
} from "./kanban/cartes.js";

export const HOTE_DEFAUT = "127.0.0.1";
export const PORT_DEFAUT = 7799;
export const LIMITES_DEFAUT = { globalMax: 100, postMax: 20, fenetreMs: 60000 };
export const ORIGINES_DEFAUT = ["http://127.0.0.1:7799"];

const RACINE = dirname(fileURLToPath(import.meta.url));

// Compteur de fenetre glissante, sans allocation par requete au-dela du filtre.
function creerLimiteur(max, fenetreMs) {
  let horodatages = [];
  return {
    prendre(mtn) {
      horodatages = horodatages.filter((t) => mtn - t < fenetreMs);
      if (horodatages.length >= max) return false;
      horodatages.push(mtn);
      return true;
    },
  };
}

function contexteDe(requete) {
  return {
    methode: requete.method ?? "GET",
    route: requete.routeOptions?.url ?? requete.url?.split("?")[0] ?? "?",
    debut: requete.debutPont ?? Date.now(),
  };
}

function noter(contexte, reponse, code, corps) {
  journaliser({
    methode: contexte.methode,
    route: contexte.route,
    code,
    dureeMs: Date.now() - contexte.debut,
  });
  return reponse.code(code).send(corps);
}

// Adapte la sortie du module lecture au contrat pont.yaml Totaux/LigneConso.
// Le module rend tin/tout/tcr et des cles par bloc ; le contrat nomme
// tokensEntree/tokensSortie/cacheLu et expose une cle unique.
function versTotaux(totaux) {
  return {
    sessions: totaux.sessions ?? 0,
    cout: totaux.cout ?? 0,
    tokensEntree: totaux.tin ?? 0,
    tokensSortie: totaux.tout ?? 0,
    cacheLu: totaux.tcr ?? 0,
  };
}

function versLigneAgent(ligne) {
  return {
    cle: ligne.cle,
    sessions: ligne.sessions,
    cout: ligne.cout,
    tokensEntree: ligne.tin ?? 0,
    tokensSortie: ligne.tout ?? 0,
    cacheLu: ligne.tcr ?? 0,
  };
}

function versLigneModele(ligne) {
  return {
    ...versLigneAgent({
      ...ligne,
      cle: `${ligne.fournisseur}/${ligne.modele}`,
    }),
  };
}

function versLigneJour(ligne) {
  return { ...versLigneAgent({ ...ligne, cle: ligne.jour }) };
}

function versConso(conso) {
  return {
    totaux: versTotaux(conso.totaux),
    parAgent: conso.parAgent.map(versLigneAgent),
    parModele: conso.parModele.map(versLigneModele),
    parJour: conso.parJour.map(versLigneJour),
  };
}

// Statut d une ecriture kanban : 409 refusee, 404 introuvable, sinon 400.
function statutKanban(resultat) {
  if (resultat.code === "transition_refusee") return 409;
  if (/introuvable|inconnue/.test(resultat.errors.join(" "))) return 404;
  return 400;
}

function corpsKanban(resultat) {
  if (resultat.code === "transition_refusee") {
    return {
      ok: false,
      errors: [...resultat.errors],
      code: resultat.code,
      de: resultat.de,
      vers: resultat.vers,
      autorisees: [...resultat.autorisees],
    };
  }
  return { ok: false, errors: [...resultat.errors] };
}

function corpsObjet(corps) {
  if (!corps || typeof corps !== "object" || Array.isArray(corps)) {
    return { ok: false, errors: ["corps : objet attendu"] };
  }
  return null;
}

export function creerServeur(options = {}) {
  const {
    cheminBase = join(homedir(), ".local", "share", "opencode", "opencode.db"),
    cheminInstantane = null,
    cheminKanban = join(RACINE, "..", "data", "kanban.db"),
    origines = [...ORIGINES_DEFAUT],
    limites = { ...LIMITES_DEFAUT },
    fabriqueLecture = null,
    contenuIndex = null,
  } = options;

  const ouvrir =
    fabriqueLecture ?? (() => ouvrirLecture({ cheminBase, cheminInstantane }));
  let lecture = null;
  const getDb = () => {
    if (!lecture) lecture = ouvrir();
    return lecture;
  };

  mkdirSync(dirname(cheminKanban), { recursive: true });
  const kanban = ouvrirKanban(cheminKanban);

  let texteIndex = contenuIndex;
  if (texteIndex === null) {
    try {
      texteIndex = readFileSync(
        join(RACINE, "..", "web", "index.html"),
        "utf8",
      );
    } catch {
      texteIndex = null;
    }
  }

  const compteurs = creerCompteurs();
  const handlers = creerHandlers({
    getDb,
    cheminBase,
    getCompteurs: () => compteurs.lire(),
  });
  const limiteGlobale = creerLimiteur(limites.globalMax, limites.fenetreMs);
  const limitePost = creerLimiteur(limites.postMax, limites.fenetreMs);

  const app = Fastify({ logger: false });

  app.addHook("onRequest", (requete, reponse, suite) => {
    requete.debutPont = Date.now();
    const contexte = contexteDe(requete);
    try {
      verifierOrigine(requete.headers.origin, origines);
    } catch (err) {
      noter(contexte, reponse, 403, {
        ok: false,
        errors: ["origine refusee"],
        code: "forbidden_origin",
      });
      return;
    }
    if (!limiteGlobale.prendre(requete.debutPont)) {
      noter(contexte, reponse, 429, {
        ok: false,
        errors: ["limite de requetes atteinte, reessayez dans une minute"],
      });
      return;
    }
    if (requete.method === "POST" && !limitePost.prendre(requete.debutPont)) {
      noter(contexte, reponse, 429, {
        ok: false,
        errors: ["limite de requetes atteinte, reessayez dans une minute"],
      });
      return;
    }
    suite();
  });

  app.addHook("onResponse", (requete) => {
    compteurs.noter(Date.now() - (requete.debutPont ?? Date.now()));
  });

  // Monte les routes de lecture decrites dans pont.yaml, sans les reecrire.
  // /api/conso est montee separement ci-dessous : meme source, mais sortie
  // renommee aux cles du contrat (tokensEntree/tokensSortie/cacheLu, cle).
  for (const route of TABLE_ROUTES) {
    if (route.chemin === "/api/conso") continue;
    app.get(route.chemin, (requete, reponse) => {
      // Le journal interne attend methode/route/debut : pattern, jamais l id.
      requete.methode = requete.method;
      requete.route = route.chemin;
      requete.debut = requete.debutPont;
      try {
        return handlers[route.handler](requete, reponse);
      } catch (err) {
        return repondreErreur(contexteDe(requete), reponse, err);
      }
    });
  }

  // Consommation : meme source, sortie renommee au contrat pont.yaml.
  app.get("/api/conso", (requete, reponse) => {
    const contexte = contexteDe(requete);
    try {
      const { depuis, jusqu } = validerDates(
        requete.query?.depuis,
        requete.query?.jusqu,
      );
      const conso = lireConso(getDb().db, { depuis, jusqu });
      return noter(contexte, reponse, 200, {
        ok: true,
        data: versConso(conso),
      });
    } catch (err) {
      return repondreErreur(contexte, reponse, err);
    }
  });

  app.get("/api/cartes", (requete, reponse) =>
    noter(contexteDe(requete), reponse, 200, {
      ok: true,
      data: listerCartes(kanban).data,
    }),
  );

  app.post("/api/cartes", (requete, reponse) => {
    const contexte = contexteDe(requete);
    const invalide = corpsObjet(requete.body);
    if (invalide) return noter(contexte, reponse, 400, invalide);
    const resultat = creerCarte(
      kanban,
      { ...requete.body },
      { acteur: "humain" },
    );
    if (resultat.ok) {
      return noter(contexte, reponse, 201, {
        ok: true,
        data: { ...resultat.data },
      });
    }
    return noter(
      contexte,
      reponse,
      statutKanban(resultat),
      corpsKanban(resultat),
    );
  });

  app.patch("/api/cartes/:id", (requete, reponse) => {
    const contexte = contexteDe(requete);
    const invalide = corpsObjet(requete.body);
    if (invalide) return noter(contexte, reponse, 400, invalide);
    try {
      const id = validerId(requete.params?.id);
      const resultat = modifierCarte(kanban, id, { ...requete.body });
      if (resultat.ok) {
        return noter(contexte, reponse, 200, {
          ok: true,
          data: { ...resultat.data },
        });
      }
      return noter(
        contexte,
        reponse,
        statutKanban(resultat),
        corpsKanban(resultat),
      );
    } catch (err) {
      return repondreErreur(contexte, reponse, err);
    }
  });

  app.post("/api/cartes/:id/transition", (requete, reponse) => {
    const contexte = contexteDe(requete);
    const invalide = corpsObjet(requete.body);
    if (invalide) return noter(contexte, reponse, 400, invalide);
    try {
      const id = validerId(requete.params?.id);
      const resultat = deplacerCarte(kanban, id, { ...requete.body });
      if (resultat.ok) {
        return noter(contexte, reponse, 200, {
          ok: true,
          data: { ...resultat.data },
        });
      }
      return noter(
        contexte,
        reponse,
        statutKanban(resultat),
        corpsKanban(resultat),
      );
    } catch (err) {
      return repondreErreur(contexte, reponse, err);
    }
  });

  app.get("/api/cartes/:id/historique", (requete, reponse) => {
    const contexte = contexteDe(requete);
    try {
      const id = validerId(requete.params?.id);
      const resultat = lireHistorique(kanban, id);
      if (resultat.ok) {
        return noter(contexte, reponse, 200, {
          ok: true,
          data: [...resultat.data],
        });
      }
      return noter(
        contexte,
        reponse,
        statutKanban(resultat),
        corpsKanban(resultat),
      );
    } catch (err) {
      return repondreErreur(contexte, reponse, err);
    }
  });

  // Service statique par liste blanche : deux chemins, aucun construit depuis l URL.
  const servirIndex = (requete, reponse) => {
    const contexte = contexteDe(requete);
    if (texteIndex === null) {
      return noter(contexte, reponse, 500, {
        ok: false,
        errors: ["interface indisponible, reessayez plus tard"],
      });
    }
    reponse.header("content-type", "text/html; charset=utf-8");
    return noter(contexte, reponse, 200, texteIndex);
  };
  app.get("/", servirIndex);
  app.get("/index.html", servirIndex);

  app.setNotFoundHandler((requete, reponse) =>
    noter(contexteDe(requete), reponse, 404, {
      ok: false,
      errors: ["ressource inconnue"],
    }),
  );

  app.setErrorHandler((err, requete, reponse) => {
    const contexte = contexteDe(requete);
    if (err?.statusCode === 400) {
      return noter(contexte, reponse, 400, {
        ok: false,
        errors: ["corps : JSON invalide"],
      });
    }
    return noter(contexte, reponse, 500, {
      ok: false,
      errors: [`erreur interne (${randomUUID()})`],
    });
  });

  return app;
}

export async function demarrer(options = {}) {
  const hote = options.hote ?? process.env.PONT_HOTE ?? HOTE_DEFAUT;
  const port = options.port ?? Number(process.env.PONT_PORT ?? PORT_DEFAUT);
  verifierBoucleLocale(hote);
  const app = creerServeur(options);
  await app.listen({ host: hote, port });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  demarrer().catch(() => {
    process.exitCode = 1;
  });
}
