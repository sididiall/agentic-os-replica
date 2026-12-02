// Validation des corps kanban (conception-kanban.md 5, pont.yaml).
// Schema retenu = TRD 2.3 : priorites low/normal/high/urgent.
// Messages en francais, sans chemin ni SQL (securite M6).

import { ETATS } from "./transitions.js";

export const PRIORITES = ["low", "normal", "high", "urgent"];
export const ACTEURS = ["humain", "agent"];

const CHAMPS_CREATION = new Set([
  "titre",
  "description",
  "priorite",
  "agent",
  "skill",
  "budgetTokens",
  "sessionId",
  "position",
]);

const CHAMPS_MODIFICATION = new Set([
  "titre",
  "description",
  "priorite",
  "agent",
  "skill",
  "budgetTokens",
  "sessionId",
  "position",
]);

function estTexte(v) {
  return typeof v === "string";
}

// Seuil retenu : TRD 2.3 (CHECK 3..200) et pont.yaml (minLength 3).
// Arbitrage d assemblage : ces deux references priment sur le plan de test.
// Le cas T-CARTE-01 historique (« Faire » refuse) est donc obsolete :
// voir docs/decisions-assemblage.md. Le DDL reste au literal du TRD.
const TITRE_MIN = 3;
const TITRE_MAX = 200;

function validerTitre(titre, errors) {
  if (!estTexte(titre) || titre.length < TITRE_MIN) {
    errors.push(`titre : ${TITRE_MIN} caracteres au minimum`);
    return;
  }
  if (titre.length > TITRE_MAX)
    errors.push(`titre : ${TITRE_MAX} caracteres au maximum`);
}

function validerPriorite(priorite, errors) {
  if (priorite !== undefined && !PRIORITES.includes(priorite)) {
    errors.push(`priorite : valeur attendue parmi ${PRIORITES.join(", ")}`);
  }
}

function validerBudget(budgetTokens, errors) {
  if (budgetTokens === undefined || budgetTokens === null) return;
  if (!Number.isInteger(budgetTokens) || budgetTokens < 1) {
    errors.push("budgetTokens : entier superieur ou egal a 1");
  }
}

export function validerCreation(corps) {
  const errors = [];
  if (!corps || typeof corps !== "object") return ["corps : objet attendu"];
  for (const cle of Object.keys(corps)) {
    if (!CHAMPS_CREATION.has(cle)) errors.push(`champ inconnu : ${cle}`);
  }
  validerTitre(corps.titre, errors);
  validerPriorite(corps.priorite, errors);
  validerBudget(corps.budgetTokens, errors);
  validerTexteborne(corps.description, "description", 5000, errors);
  validerTexteborne(corps.agent, "agent", 80, errors);
  validerTexteborne(corps.skill, "skill", 80, errors);
  return errors;
}

function validerTexteborne(valeur, champ, max, errors) {
  if (valeur === undefined || valeur === null) return;
  if (typeof valeur !== "string") {
    errors.push(`${champ} : texte attendu`);
    return;
  }
  if (valeur.length > max)
    errors.push(`${champ} : ${max} caracteres au maximum`);
}

export function validerModification(corps) {
  const errors = [];
  if (!corps || typeof corps !== "object") return ["corps : objet attendu"];
  if (Object.keys(corps).length === 0)
    return ["corps : au moins un champ attendu"];
  if ("etat" in corps) {
    errors.push("etat : l'etat ne change que par la route de transition");
  }
  for (const cle of Object.keys(corps)) {
    if (cle === "etat") continue;
    if (!CHAMPS_MODIFICATION.has(cle)) errors.push(`champ inconnu : ${cle}`);
  }
  if ("titre" in corps) validerTitre(corps.titre, errors);
  if ("priorite" in corps) validerPriorite(corps.priorite, errors);
  if ("budgetTokens" in corps) validerBudget(corps.budgetTokens, errors);
  if ("description" in corps)
    validerTexteborne(corps.description, "description", 5000, errors);
  if ("agent" in corps) validerTexteborne(corps.agent, "agent", 80, errors);
  if ("skill" in corps) validerTexteborne(corps.skill, "skill", 80, errors);
  return errors;
}

export function validerTransition(corps) {
  const errors = [];
  if (!corps || typeof corps !== "object") return ["corps : objet attendu"];
  for (const cle of Object.keys(corps)) {
    if (!["vers", "acteur", "motif"].includes(cle))
      errors.push(`champ inconnu : ${cle}`);
  }
  if (!ETATS.includes(corps.vers)) {
    errors.push(`vers : valeur attendue parmi ${ETATS.join(", ")}`);
  }
  if (!ACTEURS.includes(corps.acteur)) {
    errors.push(`acteur : valeur attendue parmi ${ACTEURS.join(", ")}`);
  }
  validerTexteborne(corps.motif, "motif", 500, errors);
  return errors;
}
