// Graphe de transitions du kanban (TRD 2.3).
// Forme reprise de tickets/src/store.js:23-25, seules les cles changent.

export const ETATS = ["backlog", "running", "review", "done"];

export const NEXT = {
  backlog: ["running"],
  running: ["review", "backlog"],
  review: ["done", "running"],
  done: ["backlog"],
};

export function canTransition(from, to) {
  return Boolean(NEXT[from]?.includes(to));
}

export function transitionRefusee(de, vers) {
  if (canTransition(de, vers)) return null;
  const autorisees = NEXT[de] ?? [];
  return {
    ok: false,
    errors: [`transition ${de} -> ${vers} refusee`],
    code: "transition_refusee",
    de,
    autorisees: [...autorisees],
  };
}
