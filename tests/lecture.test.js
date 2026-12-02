import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync as Database } from "node:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  SQL_P1,
  SQL_P2,
  SQL_P3,
  SQL_P4,
  empreinteFichier,
  lireConso,
  lireParAgent,
  lireParJour,
  lireParModele,
  lireSession,
  lireTotaux,
  listerSessions,
  normaliserAgent,
  ouvrirLecture,
  parseModele,
} from "../src/mission-control/lecture.js";

const MODELE_DEEPSEEK = JSON.stringify({
  id: "deepseek-flash",
  providerID: "deepseek",
  variant: null,
});

const MODELE_SPARK = JSON.stringify({
  id: "muse-spark-1.3-contributor",
  providerID: "opencode-go",
  variant: null,
});

function baseFixture() {
  const db = new Database(":memory:");
  db.exec(
    `CREATE TABLE session (
      id TEXT PRIMARY KEY, parent_id TEXT, slug TEXT, title TEXT,
      directory TEXT, agent TEXT, model TEXT, cost REAL,
      tokens_input INTEGER, tokens_output INTEGER, tokens_reasoning INTEGER,
      tokens_cache_read INTEGER, tokens_cache_write INTEGER,
      time_created INTEGER, time_updated INTEGER, time_archived INTEGER
    );
    CREATE TABLE todo (
      session_id TEXT, content TEXT, status TEXT, priority TEXT,
      position INTEGER, time_created INTEGER, time_updated INTEGER
    );`,
  );
  const ajouter = db.prepare(
    `INSERT INTO session
      (id, parent_id, slug, title, directory, agent, model, cost,
       tokens_input, tokens_output, tokens_reasoning,
       tokens_cache_read, tokens_cache_write,
       time_created, time_updated, time_archived)
     VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, NULL)`,
  );
  const lignes = [
    [
      "s1",
      "slug-1",
      "Titre 1",
      "/tmp/a",
      "hermes-bridge",
      MODELE_DEEPSEEK,
      10.5,
      100,
      10,
      1000,
      1700000000000,
      1700000001000,
    ],
    [
      "s2",
      "slug-2",
      "Titre 2",
      "/tmp/a",
      "build",
      MODELE_SPARK,
      5.25,
      50,
      5,
      500,
      1700000002000,
      1700000003000,
    ],
    [
      "s3",
      "slug-3",
      "Titre 3",
      "/tmp/b",
      null,
      null,
      2.0,
      20,
      2,
      200,
      1700000004000,
      1700000005000,
    ],
  ];
  for (const l of lignes) ajouter.run(...l);
  db.exec(
    `INSERT INTO todo (session_id, content, status, priority, position, time_created, time_updated)
     VALUES ('s1', 'Relire le pont', 'pending', 'normal', 0, 1700000001000, 1700000001000)`,
  );
  return db;
}

describe("T-LEC-05 parsing model avec variant nul", () => {
  it("extrait fournisseur et id sans planter", () => {
    assert.deepEqual(parseModele(MODELE_DEEPSEEK), {
      fournisseur: "deepseek",
      modele: "deepseek-flash",
    });
  });
});

describe("T-LEC-06 parsing model nul", () => {
  it("classe l agent en (inconnu) sans exception", () => {
    assert.deepEqual(parseModele(null), {
      fournisseur: "(inconnu)",
      modele: "(inconnu)",
    });
    assert.equal(normaliserAgent(null), "(inconnu)");
    assert.equal(normaliserAgent("  "), "(inconnu)");
  });
});

describe("T-LEC-01 P1 total", () => {
  it("compte sessions, cout arrondi et tokens separes", () => {
    const db = baseFixture();
    try {
      assert.deepEqual(lireTotaux(db), {
        sessions: 3,
        cout: 17.75,
        tin: 170,
        tout: 17,
        tcr: 1700,
      });
    } finally {
      db.close();
    }
  });
});

describe("T-LEC-02 P2 par agent", () => {
  it("regroupe avec (inconnu) et tri cout decroissant", () => {
    const db = baseFixture();
    try {
      const lignes = lireParAgent(db);
      assert.equal(lignes[0].agent, "hermes-bridge");
      assert.equal(lignes[0].sessions, 1);
      assert.equal(lignes[0].cout, 10.5);
      assert.ok(lignes.some((l) => l.agent === "(inconnu)"));
    } finally {
      db.close();
    }
  });
});

describe("T-LEC-03 P3 par modele", () => {
  it("deserialise provider et id, ignore model nul", () => {
    const db = baseFixture();
    try {
      const lignes = lireParModele(db);
      const cles = lignes.map((l) => `${l.fournisseur}/${l.modele}`);
      assert.ok(cles.includes("deepseek/deepseek-flash"));
      assert.ok(cles.includes("opencode-go/muse-spark-1.3-contributor"));
    } finally {
      db.close();
    }
  });
});

describe("T-LEC-04 somme des lignes egale P1", () => {
  it("ecart de cout inferieur a 0,0001", () => {
    const db = baseFixture();
    try {
      const total = lireTotaux(db).cout;
      const somme = lireParAgent(db).reduce((acc, l) => acc + l.cout, 0);
      assert.ok(Math.abs(total - somme) < 0.0001);
    } finally {
      db.close();
    }
  });
});

describe("T-LEC-11 periode sans session", () => {
  it("renvoie tableaux vides, jamais de zero trompeur", () => {
    const db = baseFixture();
    try {
      const conso = lireConso(db, {
        depuis: "2099-01-01",
        jusqu: "2099-01-31",
      });
      assert.deepEqual(conso.parJour, []);
      assert.deepEqual(conso.parAgent, []);
      assert.deepEqual(conso.parModele, []);
    } finally {
      db.close();
    }
  });
});

describe("US-2.2 sessions et detail", () => {
  it("liste triee par time_updated decroissant, filtre agent borne", () => {
    const db = baseFixture();
    try {
      const toutes = listerSessions(db, {});
      assert.equal(toutes.length, 3);
      assert.equal(toutes[0].id, "s3");
      const filtre = listerSessions(db, { agent: "build", limite: 10 });
      assert.deepEqual(
        filtre.map((s) => s.id),
        ["s2"],
      );
      assert.throws(() => listerSessions(db, { limite: 999 }), /limite/);
    } finally {
      db.close();
    }
  });

  it("detail joint les todos, 404 logique si inconnue", () => {
    const db = baseFixture();
    try {
      const detail = lireSession(db, "s1");
      assert.equal(detail.id, "s1");
      assert.equal(detail.agent, "hermes-bridge");
      assert.equal(detail.todos.length, 1);
      assert.equal(lireSession(db, "absente"), null);
    } finally {
      db.close();
    }
  });
});

describe("T-LEC-07 empreinte inchangee", () => {
  it("lecture seule ne modifie pas le fichier", () => {
    const dir = mkdtempSync(join(tmpdir(), "mc-"));
    const chemin = join(dir, "fixture.db");
    const init = new Database(chemin);
    init.exec("CREATE TABLE session (id TEXT PRIMARY KEY, cost REAL)");
    init.exec("INSERT INTO session VALUES ('a', 1.5)");
    init.close();
    const avant = empreinteFichier(chemin);
    const { db } = ouvrirLecture({ cheminBase: chemin });
    try {
      db.prepare("SELECT COUNT(*) AS n FROM session").get();
    } finally {
      db.close();
    }
    assert.equal(empreinteFichier(chemin), avant);
  });
});

describe("T-LEC-08 ecriture impossible", () => {
  it("connexion readonly refuse INSERT", () => {
    const dir = mkdtempSync(join(tmpdir(), "mc-"));
    const chemin = join(dir, "fixture.db");
    const init = new Database(chemin);
    init.exec("CREATE TABLE session (id TEXT PRIMARY KEY, cost REAL)");
    init.close();
    const { db } = ouvrirLecture({ cheminBase: chemin });
    try {
      assert.throws(() => db.exec("INSERT INTO session VALUES ('b', 2)"));
    } finally {
      db.close();
    }
  });
});

describe("T-LEC-09 base absente et T-LEC-10 repli", () => {
  it("base absente sans instantane : message clair, sans SQL", () => {
    assert.throws(
      () => ouvrirLecture({ cheminBase: join(tmpdir(), "mc-absente.db") }),
      /instantane/,
    );
  });

  it("base absente avec instantane : modeRepli vrai", () => {
    const dir = mkdtempSync(join(tmpdir(), "mc-"));
    const instantane = join(dir, "snapshot.db");
    const init = new Database(instantane);
    init.exec("CREATE TABLE session (id TEXT PRIMARY KEY, cost REAL)");
    init.close();
    const { modeRepli, db } = ouvrirLecture({
      cheminBase: join(dir, "absente.db"),
      cheminInstantane: instantane,
    });
    try {
      assert.equal(modeRepli, true);
    } finally {
      db.close();
    }
  });
});

describe("garde-fous SQL", () => {
  it("textes P1-P4 et P4 par jour conformes au TRD", () => {
    for (const sql of [SQL_P1, SQL_P2, SQL_P3, SQL_P4]) {
      assert.ok(!sql.includes("part"));
      assert.ok(!sql.includes("message"));
    }
    assert.ok(SQL_P4.includes("LIMIT 30"));
    assert.ok(SQL_P2.includes("COALESCE(agent,'(inconnu)')"));
    assert.ok(SQL_P3.includes("json_extract"));
  });

  it("rejette les dates invalides en francais", () => {
    const db = baseFixture();
    try {
      assert.throws(() => lireParJour(db, { depuis: "pas-une-date" }), /date/);
      assert.throws(() => lireConso(db, { depuis: "2026-13-40" }), /date/);
    } finally {
      db.close();
    }
  });
});
