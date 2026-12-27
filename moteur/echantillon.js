// Dix vraies offres très différentes entre elles, pour apprendre des oui et des non de la personne avant le premier passage.
const { lireJson, ecrireJson, joindre } = require('./systeme');
const { simple } = require('./texte');
const { charger } = require('./fiches');
const { collecter, sansDoublons, preparerTextes } = require('./collecte');
const { filtrer } = require('./filtres');
const { alerte } = require('./garde');
const { trierTitres } = require('./juger');
const { cibler, cibleAJour, fiche } = require('./cibler');
const { ouvrir, resumer } = require('./trouver');

const NOMBRE = 10;
const POIDS = { entreprise: 3, secteur: 2, intitule: 2, type: 1, lieu: 1 };

// À chaque tour, l'offre qui apporte le plus de nouveau ; à égalité, la mieux classée.
function varier(offres, intitules, nombre = NOMBRE) {
  const traits = (o) => {
    const f = fiche(o.entreprise);
    const intitule = intitules.find((i) => simple(i).split(/\W+/).every((m) => simple(o.titre).includes(m))) || '';
    return { entreprise: simple(o.entreprise), secteur: f?.secteurs[0] || '', intitule, type: f?.type || '', lieu: simple(o.lieux[0] || '') };
  };
  const reste = offres.map((o) => ({ o, t: traits(o) }));
  const choisies = [];
  const neuf = ({ t }) => Object.entries(POIDS).reduce((s, [k, p]) => s + (t[k] && !choisies.some((c) => c.t[k] === t[k]) ? p : 0), 0);
  while (choisies.length < nombre && reste.length) {
    const meilleur = reste.reduce((m, x) => (neuf(x) > neuf(m) ? x : m));
    choisies.push(...reste.splice(reste.indexOf(meilleur), 1));
  }
  return choisies.map(({ o, t }) => ({ ...o, metier: t.intitule }));
}

function echantillon(dossier, { recolte } = {}) {
  if (!cibleAJour(dossier, charger(dossier))) cibler(dossier);
  const fiches = charger(dossier);
  const { criteres, contexte } = ouvrir(dossier);
  const { offres, bilan } = recolte || collecter(dossier, fiches.sources, { surServeur: fiches.reglages.surServeur });
  const gardees = preparerTextes(sansDoublons(offres)).filter((o) => {
    const avis = filtrer(o, criteres);
    return !avis.ecarte && o.texte && !alerte(o) && Object.assign(o, avis);
  });
  const triees = gardees.length ? trierTitres(gardees, contexte) : [];
  // Variées, mais prises parmi les plus proches du métier : une offre absurde n'apprend rien.
  const liste = varier(triees.slice(0, 3 * NOMBRE), fiches.choix.intitules).map((o) => {
    const annonce = { ...resumer(o), metier: o.metier, texte: o.utile };
    ecrireJson(joindre(dossier, 'etat', 'annonces', `${o.cle.replace(/\W/g, '-')}.json`), annonce);
    return annonce;
  });
  ecrireJson(joindre(dossier, 'etat', 'echantillon.json'), liste.map((o) => o.cle));
  return { liste, vues: offres.length, bilan };
}

module.exports = { echantillon, varier };
