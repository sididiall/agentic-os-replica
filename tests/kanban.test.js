import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { canTransition, NEXT } from "../src/kanban/transitions.js";
import {
  ouvrirKanban,
  creerCarte,
  modifierCarte,
  deplacerCarte,
  lireHistorique,
  listerCartes,
} from "../src/kanban/cartes.js";

const ETATS = ["backlog", "running", "review", "done"];
const ACCEPTEES = [
  ["backlog", "running"],
  ["running", "review"],
  ["review", "done"],
  ["done", "backlog"],
  ["running", "backlog"],
  ["review", "running"],
];

describe("T-KAN graphe de transitions (TRD 2.3)", () => {
  it("boucle sur les 16 couples : 6 acceptes, 10 refuses", () => {
    let acceptes = 0;
    let refuses = 0;
    for (const de of ETATS) {
      for (const vers of ETATS) {
        const attendu = ACCEPTEES.some(([a, b]) => a === de && b === vers);
        assert.equal(canTransition(de, vers), attendu, `${de} -> ${vers}`);
        if (attendu) acceptes += 1;
        else refuses += 1;
      }
    }
    assert.equal(acceptes, 6);
    assert.equal(refuses, 10);
  });

  it("T-KAN-07 backlog->review refuse avec de et autorisees", async (t) => {
    const db = ouvrirKanban(":memory:");
    t.after(() => db.close());
    const cree = creerCarte(
      db,
      { titre: "Tresorerie du mois" },
      { acteur: "humain" },
    );
    assert.equal(cree.ok, true);
    const res = deplacerCarte(db, cree.data.id, {
      vers: "review",
      acteur: "humain",
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, "transition_refusee");
    assert.equal(res.de, "backlog");
    assert.deepEqual(res.autorisees, ["running"]);
  });

  it("T-KAN-01..06 transitions acceptees ecrites en historique", async (t) => {
    const db = ouvrirKanban(":memory:");
    t.after(() => db.close());
    const cree = creerCarte(
      db,
      { titre: "Carte de parcours" },
      { acteur: "humain" },
    );
    const id = cree.data.id;
    const chemin = [
      ["running", "humain"],
      ["review", "humain"],
      ["done", "humain"],
    ];
    for (const [vers, acteur] of chemin) {
      const res = deplacerCarte(db, id, { vers, acteur });
      assert.equal(res.ok, true);
      assert.equal(res.data.etat, vers);
    }
    const hist = lireHistorique(db, id);
    assert.equal(hist.ok, true);
    assert.equal(hist.data.length, 4);
  });

  it("T-KAN-04 done->backlog reouverture explicite", async (t) => {
    const db = ouvrirKanban(":memory:");
    t.after(() => db.close());
    const cree = creerCarte(
      db,
      { titre: "Carte a rouvrir" },
      { acteur: "humain" },
    );
    const id = cree.data.id;
    for (const vers of ["running", "review", "done"]) {
      assert.equal(deplacerCarte(db, id, { vers, acteur: "humain" }).ok, true);
    }
    const re = deplacerCarte(db, id, {
      vers: "backlog",
      acteur: "humain",
      motif: "reouverture demandee",
    });
    assert.equal(re.ok, true);
    assert.equal(re.data.etat, "backlog");
  });

  it("T-KAN-08..12 autres refus 409", async (t) => {
    const db = ouvrirKanban(":memory:");
    t.after(() => db.close());
    const passeEn = (id, vers) =>
      deplacerCarte(db, id, { vers, acteur: "humain" });
    const cas = [
      { de: "backlog", vers: "done" },
      { de: "done", vers: "running" },
      { de: "running", vers: "running" },
      { de: "running", vers: "done" },
      { de: "review", vers: "backlog" },
    ];
    const amener = {
      backlog: [],
      running: ["running"],
      review: ["running", "review"],
      done: ["running", "review", "done"],
    };
    for (const { de, vers } of cas) {
      const cree = creerCarte(
        db,
        { titre: `Carte ${de} vers ${vers} x` },
        { acteur: "humain" },
      );
      const id = cree.data.id;
      for (const etape of amener[de]) passeEn(id, etape);
      const res = passeEn(id, vers);
      assert.equal(res.ok, false, `${de} -> ${vers}`);
      assert.equal(res.code, "transition_refusee");
      assert.deepEqual(res.autorisees, NEXT[de]);
    }
  });
});

describe("T-CARTE creation et edition (plan-test 2)", () => {
  let db;
  beforeEach(() => {
    db = ouvrirKanban(":memory:");
  });

  it("T-CARTE-01 titre de 2 caracteres refuse, Faire accepte (TRD 2.3 et pont.yaml priment)", () => {
    const court = creerCarte(db, { titre: "Fa" });
    assert.equal(court.ok, false);
    assert.match(court.errors.join(" "), /titre/);
    const accepte = creerCarte(db, { titre: "Faire" });
    assert.equal(accepte.ok, true);
    db.close();
  });

  it("T-CARTE-02 titre vide refuse 400", () => {
    const res = creerCarte(db, { titre: "" });
    assert.equal(res.ok, false);
    db.close();
  });

  it("T-CARTE-03 titre de 201 caracteres refuse 400", () => {
    const res = creerCarte(db, { titre: "x".repeat(201) });
    assert.equal(res.ok, false);
    db.close();
  });

  it("T-CARTE-04 priorite urgent creee en backlog", () => {
    const res = creerCarte(
      db,
      { titre: "Urgence declaree", priorite: "urgent" },
      { acteur: "humain" },
    );
    assert.equal(res.ok, true);
    assert.equal(res.data.etat, "backlog");
    assert.equal(res.data.priorite, "urgent");
    db.close();
  });

  it("T-CARTE-05 priorite critique refusee hors enumeration", () => {
    const res = creerCarte(db, {
      titre: "Carte critique X",
      priorite: "critique",
    });
    assert.equal(res.ok, false);
    db.close();
  });

  it("T-CARTE-06 champ inconnu foo refuse additionalProperties", () => {
    const res = creerCarte(db, { titre: "Carte avec intrus", foo: "bar" });
    assert.equal(res.ok, false);
    assert.match(res.errors.join(" "), /foo/);
    db.close();
  });

  it("T-CARTE-07 budget negatif refuse 400", () => {
    const res = creerCarte(db, { titre: "Carte budgetee", budgetTokens: -5 });
    assert.equal(res.ok, false);
    db.close();
  });

  it("T-CARTE-08 trois transitions donnent trois lignes plus initiale", () => {
    const cree = creerCarte(
      db,
      { titre: "Carte suivie pas a pas" },
      { acteur: "humain" },
    );
    const id = cree.data.id;
    deplacerCarte(db, id, { vers: "running", acteur: "humain" });
    deplacerCarte(db, id, { vers: "review", acteur: "agent" });
    deplacerCarte(db, id, { vers: "done", acteur: "humain" });
    const hist = lireHistorique(db, id);
    assert.equal(hist.ok, true);
    assert.equal(hist.data.length, 4);
    assert.deepEqual(
      hist.data.map((l) => l.acteur),
      ["humain", "humain", "agent", "humain"],
    );
    assert.ok(
      hist.data.every(
        (l) => typeof l.horodate === "string" && l.horodate.length > 0,
      ),
    );
    db.close();
  });

  it("T-CARTE-09 acteur agent accepte et consigne", () => {
    const cree = creerCarte(
      db,
      { titre: "Carte confiee a un agent" },
      { acteur: "agent" },
    );
    const res = deplacerCarte(db, cree.data.id, {
      vers: "running",
      acteur: "agent",
    });
    assert.equal(res.ok, true);
    const hist = lireHistorique(db, cree.data.id);
    assert.equal(hist.data.at(-1).acteur, "agent");
    db.close();
  });

  it("T-CARTE-10 PATCH avec etat refuse 400", () => {
    const cree = creerCarte(
      db,
      { titre: "Carte a proteger" },
      { acteur: "humain" },
    );
    const res = modifierCarte(db, cree.data.id, {
      titre: "Nouveau titre valide",
      etat: "done",
    });
    assert.equal(res.ok, false);
    assert.match(res.errors.join(" "), /etat/);
    db.close();
  });

  it("listerCartes groupe par etat avec compteurs", () => {
    creerCarte(db, { titre: "Premiere carte du lot" }, { acteur: "humain" });
    creerCarte(db, { titre: "Seconde carte du lot" }, { acteur: "humain" });
    const res = listerCartes(db);
    assert.equal(res.ok, true);
    assert.equal(res.data.backlog.length, 2);
    assert.equal(res.data.running.length, 0);
    db.close();
  });
});
