import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { SQL } from "../src/consommation/requetes.js";
import { analyserModele, etiquetteAgent } from "../src/consommation/lecture.js";

// T-LEC-05 : parsing de `model` avec `variant` nul (TRD §2.1, US-3.1).
// Le pont désérialise le JSON, jamais de recherche de sous-chaîne.
describe("T-LEC-05 parsing du champ model", () => {
  it("extrait fournisseur et id quand variant est nul", () => {
    const recu = analyserModele(
      '{"id":"deepseek-v4-flash-vision-exp","providerID":"deepseek","variant":null}',
    );
    assert.deepEqual(recu, {
      fournisseur: "deepseek",
      modele: "deepseek-v4-flash-vision-exp",
    });
  });

  it("extrait fournisseur et id sur une forme minimale", () => {
    const recu = analyserModele('{"id":"x","providerID":"y"}');
    assert.deepEqual(recu, { fournisseur: "y", modele: "x" });
  });

  it("ne plante jamais sur un JSON invalide", () => {
    const recu = analyserModele("pas-du-json {{{");
    assert.deepEqual(recu, { fournisseur: "(inconnu)", modele: "(inconnu)" });
  });
});

// T-LEC-06 : `model` nul et agent nul (US-2.3). Aucune exception.
describe("T-LEC-06 valeurs nulles", () => {
  it("classe un model nul en (inconnu) sans exception", () => {
    assert.deepEqual(analyserModele(null), {
      fournisseur: "(inconnu)",
      modele: "(inconnu)",
    });
  });

  it("classe un agent nul en (inconnu)", () => {
    assert.equal(etiquetteAgent(null), "(inconnu)");
    assert.equal(etiquetteAgent(undefined), "(inconnu)");
    assert.equal(etiquetteAgent("build"), "build");
  });
});

// Requêtes P1-P4 reprises au littéral du TRD §4 : garde-fous.
// Si le texte dérive, l'écran et le test ne parlent plus de la même vérité.
describe("requetes SQL au littéral du TRD", () => {
  it("P1 agrège sessions, coût et trois colonnes de tokens", () => {
    assert.match(SQL.P1, /FROM session/);
    assert.match(SQL.P1, /tokens_input/);
    assert.match(SQL.P1, /tokens_output/);
    assert.match(SQL.P1, /tokens_cache_read/);
  });

  it("P3 désérialise par json_extract, jamais par sous-chaîne", () => {
    assert.match(SQL.P3, /json_extract/);
    assert.doesNotMatch(SQL.P3, /LIKE/i);
  });

  it("aucune requête ne touche part ni message", () => {
    for (const cle of Object.keys(SQL)) {
      assert.doesNotMatch(SQL[cle], /\bpart\b/);
      assert.doesNotMatch(SQL[cle], /\bmessage\b/);
    }
  });
});

const { DatabaseSync: BS3 } = await import("node:sqlite");
const { mkdtempSync } = await import("node:fs");
const { tmpdir } = await import("node:os");
const { join } = await import("node:path");

import {
  ouvrirLecture,
  fermerLecture,
  empreinteFichier,
  lireTotaux,
  lireParAgent,
  lireParModele,
  lireParJour,
  lireTopCouteuses,
} from "../src/consommation/lecture.js";

// Base témoin : même forme que `session` (TRD §2.1), trois lignes aux sommes connues.
function creerBaseTemoin() {
  const chemin = join(mkdtempSync(join(tmpdir(), "conso-")), "temoin.db");
  const db = new BS3(chemin);
  db.exec(`CREATE TABLE session (id TEXT, parent_id TEXT, title TEXT, agent TEXT,
    model TEXT, cost REAL, tokens_input INTEGER, tokens_output INTEGER,
    tokens_cache_read INTEGER, tokens_cache_write INTEGER, tokens_reasoning INTEGER,
    time_created INTEGER, time_updated INTEGER)`);
  const ins = db.prepare(`INSERT INTO session VALUES
    ('a1', NULL, 'un', 'build', '{"id":"m1","providerID":"deepseek","variant":null}',
     1.5, 100, 20, 300, 5, 7, 1700000000000, 1700000001000),
    ('a2', NULL, 'deux', NULL, NULL, 0.25, 10, 2, 30, 0, 0, 1700000002000, 1700000003000),
    ('a3', NULL, 'trois', 'hermes-bridge', '{"id":"m2","providerID":"deepseek"}',
     2.25, 1000, 200, 3000, 50, 70, 1700086400000, 1700086401000)`);
  ins.run();
  db.close();
  return chemin;
}

// US-3.1 : somme des lignes égale le total à 0,0001 $ près (PRD B3).
describe("US-3.1 totaux et ventilations sur base témoin", () => {
  it("P1 rend les sommes exactes des trois lignes", () => {
    const lecture = ouvrirLecture(creerBaseTemoin(), {});
    try {
      assert.deepEqual(lireTotaux(lecture.db), {
        sessions: 3,
        cout: 4,
        tokensEntree: 1110,
        tokensSortie: 222,
        cacheLu: 3330,
      });
    } finally {
      fermerLecture(lecture);
    }
  });

  it("somme des lignes par agent égale le total", () => {
    const lecture = ouvrirLecture(creerBaseTemoin(), {});
    try {
      const lignes = lireParAgent(lecture.db);
      const somme = lignes.reduce((acc, l) => acc + l.cout, 0);
      assert.ok(Math.abs(somme - lireTotaux(lecture.db).cout) < 0.0001);
      assert.equal(lignes[0].cle, "hermes-bridge");
    } finally {
      fermerLecture(lecture);
    }
  });
});

// US-3.2 : colonnes séparées, aucune addition entre unités (PRD B3).
describe("US-3.2 tokens séparés", () => {
  it("expose entrée, sortie et cache lu sans total fusionné", () => {
    const lecture = ouvrirLecture(creerBaseTemoin(), {});
    try {
      const totaux = lireTotaux(lecture.db);
      assert.ok(!("tokensTotal" in totaux));
      assert.equal(typeof totaux.tokensEntree, "number");
      assert.equal(typeof totaux.tokensSortie, "number");
      assert.equal(typeof totaux.cacheLu, "number");
    } finally {
      fermerLecture(lecture);
    }
  });
});

// US-3.3 : classement décroissant avec lien vers le détail (PRD B3).
describe("US-3.3 sessions les plus coûteuses", () => {
  it("rend un ordre décroissant avec identifiant de session", () => {
    const lecture = ouvrirLecture(creerBaseTemoin(), {});
    try {
      const top = lireTopCouteuses(lecture.db, 2);
      assert.deepEqual(
        top.map((s) => s.id),
        ["a3", "a1"],
      );
      assert.ok(top.every((s) => typeof s.id === "string"));
    } finally {
      fermerLecture(lecture);
    }
  });
});

// T-LEC-07/08 : empreinte stable, écriture impossible (sécurité M1).
describe("T-LEC-07/08 intégrité de la base témoin", () => {
  it("empreinte identique avant et après la lecture", async () => {
    const chemin = creerBaseTemoin();
    const avant = await empreinteFichier(chemin);
    const lecture = ouvrirLecture(chemin, {});
    try {
      lireTotaux(lecture.db);
      lireParModele(lecture.db);
      lireParJour(lecture.db);
    } finally {
      fermerLecture(lecture);
    }
    assert.equal(await empreinteFichier(chemin), avant);
  });

  it("toute écriture est refusée par la connexion", () => {
    const lecture = ouvrirLecture(creerBaseTemoin(), {});
    try {
      assert.throws(() => lecture.db.exec("CREATE TABLE pirate (x TEXT)"));
    } finally {
      fermerLecture(lecture);
    }
  });
});

// T-LEC-09/10 : base absente et repli instantané (US-2.3).
describe("T-LEC-09/10 pannes d'ouverture", () => {
  it("base absente rend une erreur claire sans chemin ni SQL", () => {
    try {
      ouvrirLecture(join(tmpdir(), "base-qui-n-existe-pas.db"), {});
      assert.fail("aurait dû lever");
    } catch (err) {
      assert.equal(err.code, "base_absente");
      assert.doesNotMatch(err.message, /\\/);
      assert.doesNotMatch(err.message, /SELECT/i);
    }
  });

  it("repli forcé lit l'instantané et lève modeRepli", () => {
    const chemin = creerBaseTemoin();
    const lecture = ouvrirLecture(chemin, {
      forcerRepli: true,
      dossierSnapshot: mkdtempSync(join(tmpdir(), "replis-")),
    });
    try {
      assert.equal(lecture.modeRepli, true);
      assert.equal(lireTotaux(lecture.db).sessions, 3);
      assert.ok(lecture.instantaneAgeSec >= 0);
    } finally {
      fermerLecture(lecture);
    }
  });
});

import { existsSync } from "node:fs";

import {
  MESSAGE_PERIODE_VIDE,
  creerService,
  validerLimite,
  validerPeriode,
} from "../src/consommation/service.js";

// Validation des entrées : bornes serveur, jamais le client (sécurité M2).
describe("validation des bornes", () => {
  it("refuse une limite hors 1-200", () => {
    assert.equal(validerLimite(0).ok, false);
    assert.equal(validerLimite(201).ok, false);
    assert.equal(validerLimite("beaucoup").ok, false);
    assert.deepEqual(validerLimite(50), { ok: true, valeur: 50 });
  });

  it("refuse une période mal formée ou inversée", () => {
    assert.equal(validerPeriode("pas-une-date", undefined).ok, false);
    assert.equal(validerPeriode("2023-11-15", "2023-11-14").ok, false);
    assert.equal(validerPeriode(undefined, undefined).ok, true);
  });
});

// T-LEC-11 : période sans session (US-2.3). Tableaux vides, phrase explicite.
describe("T-LEC-11 période sans donnée", () => {
  it("rend vide vrai et la phrase attendue, jamais un zéro trompeur", () => {
    const service = creerService(creerBaseTemoin(), {});
    try {
      const reponse = service.lireConso({
        depuis: "1999-01-01",
        jusqu: "1999-01-02",
      });
      assert.equal(reponse.statut, 200);
      assert.equal(reponse.corps.data.vide, true);
      assert.equal(reponse.corps.data.message, MESSAGE_PERIODE_VIDE);
      assert.deepEqual(reponse.corps.data.parJour, []);
    } finally {
      service.fermer();
    }
  });

  it("filtre la période au jour demandé", () => {
    const service = creerService(creerBaseTemoin(), {});
    try {
      const reponse = service.lireConso({
        depuis: "2023-11-15",
        jusqu: "2023-11-15",
      });
      assert.equal(reponse.corps.data.totaux.sessions, 1);
    } finally {
      service.fermer();
    }
  });
});

// Cache 10 s sur /api/conso (TRD §7) : un second appel ne recalcule pas.
describe("cache de la consommation", () => {
  it("ne recalcule pas dans la fenêtre, recalcule après invalidation", () => {
    const service = creerService(creerBaseTemoin(), {});
    try {
      service.lireConso({});
      service.lireConso({});
      assert.equal(service.compteurRequetes, 1);
      service.invaliderCache();
      service.lireConso({});
      assert.equal(service.compteurRequetes, 2);
    } finally {
      service.fermer();
    }
  });
});

// Erreurs : enveloppe constante, 400 et 404 (conception-pont §6).
describe("enveloppes d'erreur", () => {
  it("limite invalide rend 400 avec la liste des erreurs", () => {
    const service = creerService(creerBaseTemoin(), {});
    try {
      const reponse = service.listerSessions({ limite: 999 });
      assert.equal(reponse.statut, 400);
      assert.equal(reponse.corps.ok, false);
      assert.ok(reponse.corps.errors.length > 0);
    } finally {
      service.fermer();
    }
  });

  it("session inconnue rend 404", () => {
    const service = creerService(creerBaseTemoin(), {});
    try {
      assert.equal(service.lireSession("zzz").statut, 404);
    } finally {
      service.fermer();
    }
  });
});

const CHEMIN_REEL = "C:/Users/sidi/.local/share/opencode/opencode.db";
const REELLE_DISPONIBLE = existsSync(CHEMIN_REEL);

// T-LEC-01 à 04 : valeurs de référence du TRD §4, exécutées en lecture seule.
// Le SQL exécuté ici est le texte littéral, pas une variante.
describe(
  "T-LEC-01 à 04 valeurs de référence sur la base réelle",
  { skip: !REELLE_DISPONIBLE },
  () => {
    it("P1 égale 941 sessions et 67,1637 $ (T-LEC-01)", () => {
      const direct = new BS3(CHEMIN_REEL, { readOnly: true });
      try {
        const ligne = direct.prepare(SQL.P1).get();
        assert.equal(ligne.sessions, 941);
        assert.ok(Math.abs(ligne.cout - 67.1637) < 0.0001);
        assert.equal(ligne.tin, 351356905);
        assert.equal(ligne.tout, 17220921);
        assert.equal(ligne.tcr, 5293790217);
      } finally {
        direct.close();
      }
    });

    it("P2 place hermes-bridge puis build en tête (T-LEC-02)", () => {
      const lecture = ouvrirLecture(CHEMIN_REEL, {});
      try {
        const lignes = lireParAgent(lecture.db);
        assert.equal(lignes[0].cle, "hermes-bridge");
        assert.equal(lignes[0].sessions, 98);
        assert.ok(Math.abs(lignes[0].cout - 35.4191) < 0.0001);
        const build = lignes.find((l) => l.cle === "build");
        assert.equal(build.sessions, 338);
        // Arrondi cumulé mesuré 0,0002 $ sur 60 lignes : chaque ligne est
        // arrondie au 1e-4 près, la borne vaut lignes × 0,00005.
        const somme = lignes.reduce((acc, l) => acc + l.cout, 0);
        const borne = lignes.length * 0.00005 + 1e-9;
        assert.ok(Math.abs(somme - lireTotaux(lecture.db).cout) < borne);
      } finally {
        fermerLecture(lecture);
      }
    });

    it("P3 place deepseek/deepseek-flash en tête (T-LEC-03)", () => {
      const lecture = ouvrirLecture(CHEMIN_REEL, {});
      try {
        const lignes = lireParModele(lecture.db);
        assert.equal(lignes[0].cle, "deepseek/deepseek-flash");
        assert.equal(lignes[0].sessions, 111);
      } finally {
        fermerLecture(lecture);
      }
    });

    // T-LEC-07/08 sur base réelle : OpenCode écrit en arrière-plan (fiche
    // consommation §5), l'égalité d'empreinte n'est exigible que sur témoin.
    // La preuve d'absence d'écriture de notre part : connexion readonly.
    it("écriture réelle refusée, empreinte calculable (T-LEC-07/08)", async () => {
      const lecture = ouvrirLecture(CHEMIN_REEL, {});
      try {
        assert.throws(() => lecture.db.exec("CREATE TABLE pirate (x TEXT)"));
        const empreinte = await empreinteFichier(CHEMIN_REEL);
        assert.equal(typeof empreinte, "string");
        assert.equal(empreinte.length, 64);
      } finally {
        fermerLecture(lecture);
      }
    });
  },
);
