import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  enveloppeErr,
  enveloppeOk,
  erreurInterne,
  validerDates,
  validerId,
  validerLimite,
  verifierBoucleLocale,
  verifierOrigine,
} from "../src/mission-control/routes-lecture.js";

describe("T-HTTP-04 route inconnue", () => {
  it("enveloppe {ok:false,errors} sans fuite", () => {
    const corps = enveloppeErr(["ressource inconnue"]);
    assert.equal(corps.ok, false);
    assert.ok(Array.isArray(corps.errors));
    assert.ok(!JSON.stringify(corps).includes("C:\\"));
  });
});

describe("T-HTTP-05 erreur 500", () => {
  it("seul un identifiant de correlation sort", () => {
    const corps = erreurInterne("corr-123");
    assert.equal(corps.ok, false);
    assert.deepEqual(corps.errors, ["erreur interne (corr-123)"]);
    assert.ok(!JSON.stringify(corps).includes("stack"));
  });
});

describe("T-HTTP-01 origine hors liste", () => {
  it("refuse en fail-closed avec forbidden_origin", () => {
    assert.throws(
      () => verifierOrigine("https://tiers.example", ["http://127.0.0.1:7799"]),
      (err) => err?.codeMetier === "forbidden_origin",
    );
    assert.doesNotThrow(() =>
      verifierOrigine(undefined, ["http://127.0.0.1:7799"]),
    );
    assert.doesNotThrow(() =>
      verifierOrigine("http://127.0.0.1:7799", ["http://127.0.0.1:7799"]),
    );
  });
});

describe("T-HTTP-07 ecoute boucle locale", () => {
  it("refuse 0.0.0.0 au demarrage", () => {
    assert.doesNotThrow(() => verifierBoucleLocale("127.0.0.1"));
    assert.doesNotThrow(() => verifierBoucleLocale("::1"));
    assert.throws(() => verifierBoucleLocale("0.0.0.0"), /boucle locale/);
  });
});

describe("validation des entrees", () => {
  it("limite 1-200, defaut 50, message francais", () => {
    assert.equal(validerLimite(undefined), 50);
    assert.equal(validerLimite("10"), 10);
    assert.throws(() => validerLimite("999"), /limite/);
    assert.throws(() => validerLimite("0"), /limite/);
  });

  it("dates ISO strictes, debut avant fin", () => {
    assert.deepEqual(validerDates("2026-11-01", "2026-11-25"), {
      depuis: "2026-11-01",
      jusqu: "2026-11-25",
    });
    assert.deepEqual(validerDates(undefined, undefined), {
      depuis: null,
      jusqu: null,
    });
    assert.throws(() => validerDates("pas-une-date", undefined), /date/);
    assert.throws(() => validerDates("2026-11-25", "2026-11-01"), /date/);
  });

  it("identifiant non vide, sans chemin", () => {
    assert.equal(validerId("abc-123"), "abc-123");
    assert.throws(() => validerId(""), /identifiant/);
    assert.throws(() => validerId("../x"), /identifiant/);
  });

  it("enveloppe ok sans mutation de l entree", () => {
    const entree = { a: 1 };
    const sortie = enveloppeOk(entree);
    assert.deepEqual(sortie, { ok: true, data: { a: 1 } });
    assert.deepEqual(entree, { a: 1 });
  });
});

describe("T-HTTP-06 pont.yaml", () => {
  it("parse OpenAPI 3.1 et couvre les cinq routes lecture", () => {
    const texte = readFileSync(
      new URL("../docs/api/pont.yaml", import.meta.url),
      "utf8",
    );
    assert.ok(texte.includes("openapi: 3.1.0"));
    for (const route of [
      "lireSante",
      "listerAgents",
      "listerSessions",
      "lireSession",
      "lireConsommation",
    ]) {
      assert.ok(texte.includes(route), `operationId manquante: ${route}`);
    }
  });
});
