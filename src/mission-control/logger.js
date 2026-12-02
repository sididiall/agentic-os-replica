// Journal unique de la brique. Toute requete y passe, sortie via stdout.
// Ligne : methode, route, code, duree en millisecondes. Aucun contenu.
export function journaliser({ methode, route, code, dureeMs }) {
  const ligne = `${methode} ${route} ${code} ${Math.round(dureeMs)}ms`;
  process.stdout.write(`${ligne}\n`);
  return ligne;
}
