// Fait trier les titres et relever le contenu des offres par Claude, puis vérifie chaque réponse contre l'annonce.
const { lire, joindre } = require('./systeme');
const { enHtml } = require('./texte');
const { lignes } = require('./extrait');
const { demanderEnsemble } = require('./modele');

const TITRES_PAR_LOT = 150;
const OFFRES_PAR_LOT = 6;
const EXTRAIT = 4500;
const MAXIMUM = 8;

const consigne = (nom) => lire(joindre(__dirname, '..', 'consignes', nom));
const lots = (liste, taille) => Array.from({ length: Math.ceil(liste.length / taille) }, (_, i) => liste.slice(i * taille, (i + 1) * taille));
const enLigne = (s, max) => enHtml(String(s).replace(/\s+/g, ' ').slice(0, max));

// Rend les offres au titre proche, puis possible. Les autres sont hors sujet.
// Une annonce sans texte n'est gardée que si son titre est proche : rien d'autre ne pourrait lever le doute.
function trierTitres(offres, { dossier, recherche }) {
  const choisies = { proches: [], possibles: [] };
  const paquets = lots(offres, TITRES_PAR_LOT);
  const reponses = demanderEnsemble(paquets.map((lot) => ({
    dossier, etape: 'tri des titres', modele: 'haiku', offres: lot.length, consigne: consigne('trier.md'),
    entree: `<recherche>\n${recherche}\n</recherche>\n<titres>\n${lot.map((o, i) => `${i + 1}. ${enLigne(o.titre, 110)} (${enLigne(o.entreprise, 40)})`).join('\n')}\n</titres>`,
  })));
  paquets.forEach((lot, p) => {
    for (const rang of ['proches', 'possibles']) {
      // Réponse illisible : tout le lot reste « possible », rien ne se perd.
      const numeros = reponses[p] ? reponses[p][rang] || [] : rang === 'possibles' ? lot.map((_, i) => i + 1) : [];
      choisies[rang].push(...[...new Set(numeros)].map((n) => lot[n - 1]).filter(Boolean));
    }
  });
  const proches = new Set(choisies.proches);
  const possibles = choisies.possibles.filter((o) => !proches.has(o) && o.texte);
  // À rang égal, les offres sans doute passent devant.
  const cout = (o) => (proches.has(o) ? 0 : 2) + o.verifier.length;
  return [...proches, ...possibles].sort((a, b) => cout(a) - cout(b));
}

// Claude répond par numéros de lignes et par codes, jamais par du texte : rien d'inventé ni de dicté par une annonce ne passe.
function lireReleve(j, annonce, libelles) {
  if (![j?.missions, j?.exigences, j?.refus, j?.diplome].every(Array.isArray)) return null;
  const ligne = (n) => annonce[n - 1];
  const code = (c, lettres) => (typeof c === 'string' && lettres.includes(c[0]) && libelles[c] ? c : '');
  const uniques = (liste) => [...new Map(liste.filter((l) => Array.isArray(l) && ligne(l[0])).map((l) => [l[0], l])).values()].slice(0, MAXIMUM);
  const objections = j.refus.filter((r) => Array.isArray(r) && code(r[0], 'RN')).map(([c, n]) => [`refus : ${libelles[c]}`, ligne(n)]);
  const missions = uniques(j.missions).map(([n, c]) => [ligne(n), code(c, 'MVR')]);
  objections.push(...missions.filter(([, c]) => c[0] === 'R').map(([t, c]) => [`refus : ${libelles[c]}`, t]));
  if (j.diplome[0] === 'non') objections.unshift(['diplôme', ligne(j.diplome[1])]);
  return {
    missions, exigences: uniques(j.exigences.filter((e) => !j.missions.some((m) => m?.[0] === e?.[0]))).filter(([, g, t]) => ['E', 'S'].includes(g) && ['oui', 'partie', 'non'].includes(t)).map(([n, g, t]) => [ligne(n), g, t]),
    annees: j.annees > 0 && j.annees < 40 ? j.annees : null,
    secteur: code(j.secteur, 'S'), piege: j.piege === true,
    // Avec la ligne de l'annonce, l'objection écarte. Sans elle, elle s'affiche.
    refus: [...new Set(objections.filter(([, t]) => t).map(([nom, t]) => `${nom} (« ${t.slice(0, 160)} »)`))],
    verifier: [...new Set(objections.filter(([, t]) => !t).map(([nom]) => nom.replace(/^refus : /, '')))],
  };
}

function releverLots(paquets, { dossier, recherche, libelles }) {
  const annonces = paquets.map((lot) => lot.map((o) => lignes(o.utile, EXTRAIT)));
  const texte = (o, i, p) => `<offre n="${i + 1}">\n${enLigne(o.titre, 120)} (${enLigne(o.entreprise, 60)})\n`
    + `${annonces[p][i].map((l, k) => `${k + 1} ${enHtml(l)}`).join('\n')}\n</offre>`;
  const reponses = demanderEnsemble(paquets.map((lot, p) => ({
    dossier, etape: 'lecture des offres', modele: 'haiku', offres: lot.length, consigne: consigne('relever.md'),
    entree: `<recherche>\n${recherche}\n</recherche>\n${lot.map((o, i) => texte(o, i, p)).join('\n')}`,
  })));
  return paquets.flatMap((lot, p) => lot.map((offre, i) => (
    { offre, releve: lireReleve(reponses[p]?.offres?.find?.((x) => x.n === i + 1), annonces[p][i], libelles) })));
}

// Une réponse illisible est redemandée une fois, offre par offre. Deux échecs : null, à lire soi-même.
function relever(offres, contexte) {
  const lues = releverLots(lots(offres, OFFRES_PAR_LOT), contexte);
  const ratees = lues.filter((l) => !l.releve);
  const reprises = ratees.length ? releverLots(ratees.map((l) => [l.offre]), contexte) : [];
  return lues.map((l) => reprises.find((r) => r.offre === l.offre) || l);
}

module.exports = { trierTitres, relever, lireReleve, OFFRES_PAR_LOT };
