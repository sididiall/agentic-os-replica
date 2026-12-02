import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { verifierBoucleLocale } from "../src/mission-control/routes-lecture.js";
import { creerServeur, demarrer } from "../src/server.js";

// Fixture minimale au format TRD 2.1 : table session + table todo.
// Construite en node:sqlite, jamais better-sqlite3.
function construireFixture() {
  const chemin = join(mkdtempSync(join(tmpdir(), "pont-")), "fixture.db");
  const db = new DatabaseSync(chemin);
  db.exec(`CREATE TABLE session (
    id TEXT PRIMARY KEY, parent_id TEXT, slug TEXT, title TEXT,
    directory TEXT, agent TEXT, model TEXT, cost REAL,
    tokens_input INTEGER, tokens_output INTEGER, tokens_reasoning INTEGER,
    tokens_cache_read INTEGER, tokens_cache_write INTEGER,
    time_created INTEGER, time_updated INTEGER, time_archived INTEGER
  );
  CREATE TABLE todo (
    session_id TEXT, content TEXT, status TEXT, priority TEXT,
    position INTEGER, time_created INTEGER, time_updated INTEGER
  );`);
  const ajouter = db.prepare(`INSERT INTO session
    (id, parent_id, slug, title, directory, agent, model, cost,
     tokens_input, tokens_output, tokens_reasoning,
     tokens_cache_read, tokens_cache_write, time_created, time_updated, time_archived)
    VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, NULL)`);
  ajouter.run(
    "s1",
    "slug-1",
    "Titre 1",
    "/tmp/a",
    "build",
    '{"id":"m1","providerID":"deepseek","variant":null}',
    2.5,
    100,
    10,
    1000,
    1700000000000,
    1700000001000,
  );
  ajouter.run(
    "s2",
    "slug-2",
    "Titre 2",
    "/tmp/b",
    "hermes-bridge",
    '{"id":"m2","providerID":"deepseek","variant":null}',
    4.0,
    200,
    20,
    2000,
    1700000002000,
    1700000003000,
  );
  db.exec(`INSERT INTO todo VALUES ('s1','Relire', 'pending','normal',0,1,1)`);
  db.close();
  return chemin;
}

let CHEMIN;

before(() => {
  CHEMIN = construireFixture();
});

function nouveauServeur(options = {}) {
  return creerServeur({
    cheminBase: CHEMIN,
    cheminKanban: ":memory:",
    origines: ["http://127.0.0.1:7799"],
    ...options,
  });
}

describe("T-HTTP-01 origine hors liste", () => {
  it("POST valide refuse 403 avec forbidden_origin", async () => {
    const app = nouveauServeur();
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/cartes",
        headers: { origin: "https://tiers.example" },
        payload: { titre: "Carte venue d ailleurs" },
      });
      assert.equal(res.statusCode, 403);
      const corps = res.json();
      assert.equal(corps.ok, false);
      assert.equal(corps.code, "forbidden_origin");
      assert.match((corps.errors ?? []).join(" "), /origine/);
    } finally {
      await app.close();
    }
  });
});

describe("T-HTTP-02 limite POST", () => {
  it("429 au 21e POST de la minute", async () => {
    const app = nouveauServeur();
    try {
      let code = 0;
      for (let i = 0; i < 21; i += 1) {
        const res = await app.inject({
          method: "POST",
          url: "/api/cartes",
          payload: { titre: `Carte limite ${i} xx` },
        });
        code = res.statusCode;
      }
      assert.equal(code, 429);
    } finally {
      await app.close();
    }
  });
});

describe("T-HTTP-03 limite globale", () => {
  it("429 a la 101e requete GET de la minute", async () => {
    const app = nouveauServeur();
    try {
      let code = 0;
      for (let i = 0; i < 101; i += 1) {
        const res = await app.inject({ method: "GET", url: "/api/agents" });
        code = res.statusCode;
      }
      assert.equal(code, 429);
    } finally {
      await app.close();
    }
  });
});

describe("T-HTTP-04 route inconnue", () => {
  it("404 avec enveloppe sans fuite", async () => {
    const app = nouveauServeur();
    try {
      const res = await app.inject({ method: "GET", url: "/nulle-part" });
      assert.equal(res.statusCode, 404);
      const corps = res.json();
      assert.equal(corps.ok, false);
      assert.ok(Array.isArray(corps.errors));
      assert.ok(!JSON.stringify(corps).includes("C:\\"));
    } finally {
      await app.close();
    }
  });
});

describe("T-HTTP-05 erreur 500", () => {
  it("aucune pile, aucun chemin, aucun SQL", async () => {
    const app = nouveauServeur({
      fabriqueLecture: () => {
        throw new Error("boom /tmp/secret SELECT stack");
      },
    });
    try {
      const res = await app.inject({ method: "GET", url: "/api/agents" });
      assert.equal(res.statusCode, 500);
      const texte = res.body;
      assert.equal(res.json().ok, false);
      assert.ok(!texte.includes("boom"));
      assert.ok(!texte.includes("SELECT"));
      assert.ok(!texte.includes("stack"));
      assert.ok(!texte.includes("tmp"));
    } finally {
      await app.close();
    }
  });
});

describe("T-HTTP-06 pont.yaml", () => {
  it("parse OpenAPI 3.1 et couvre les dix routes du pont", () => {
    const texte = readFileSync(
      new URL("../docs/api/pont.yaml", import.meta.url),
      "utf8",
    );
    assert.ok(texte.includes("openapi: 3.1.0"));
    for (const operationId of [
      "lireSante",
      "listerAgents",
      "listerSessions",
      "lireSession",
      "lireConsommation",
      "listerCartes",
      "creerCarte",
      "modifierCarte",
      "deplacerCarte",
      "lireHistorique",
    ]) {
      assert.ok(
        texte.includes(operationId),
        `operationId manquante: ${operationId}`,
      );
    }
  });
});

describe("T-HTTP-07 ecoute boucle locale", () => {
  it("refuse 0.0.0.0 avant d ouvrir un port", async () => {
    assert.throws(() => verifierBoucleLocale("0.0.0.0"), /boucle locale/);
    await assert.rejects(
      () => demarrer({ hote: "0.0.0.0", port: 0 }),
      /boucle locale/,
    );
  });
});

describe("T-CARTE-01 alignee sur 3 (TRD 2.3 et pont.yaml priment)", () => {
  it("titre de 2 caracteres refuse, titre Faire accepte", async () => {
    const app = nouveauServeur();
    try {
      const court = await app.inject({
        method: "POST",
        url: "/api/cartes",
        payload: { titre: "Fa" },
      });
      assert.equal(court.statusCode, 400);
      const longue = await app.inject({
        method: "POST",
        url: "/api/cartes",
        payload: { titre: "Faire" },
      });
      assert.equal(longue.statusCode, 201);
      assert.equal(longue.json().data.etat, "backlog");
    } finally {
      await app.close();
    }
  });
});
