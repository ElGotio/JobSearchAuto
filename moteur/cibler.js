// Du profil aux sources : quelles entreprises suivre, quelles recherches lancer.
// Calculé une fois, écrit dans sources.md, relu par la personne, refait seulement si le profil change.
const { lire, ecrire, ecrireJson, lireJson, empreinte, joindre } = require('./systeme');
const { simple } = require('./texte');
const { charger, lireFiche } = require('./fiches');
const ENTREPRISES = require('../donnees/entreprises.json');
const SECTEURS = require('../donnees/secteurs.json');

const CIBLE = 'etat/cible.json';
const PAR_RECHERCHE = ['linkedin', 'wttj'];
const serre = (s) => simple(s).replace(/[^a-z0-9]/g, '');

// « compagnies aériennes » devient « aérospatial » ; un secteur inconnu garde son nom, pour être signalé.
const secteurDe = (texte) => Object.keys(SECTEURS).find((s) => SECTEURS[s].some((mot) => new RegExp(`\\b${mot}`).test(simple(texte))));
const memeEntreprise = (a, b) => serre(a) === serre(b);
const fiche = (entreprise) => ENTREPRISES.find((e) => memeEntreprise(e.nom, entreprise));

const empreinteDe = ({ choix, criteres }) => empreinte(JSON.stringify([choix, criteres.lieux, criteres.pays, criteres.contrats])).slice(0, 12);

function calculer({ choix, criteres }) {
  const voulus = choix.secteurs.map(secteurDe).filter(Boolean);
  const refuses = choix.secteursRefuses.map(secteurDe).filter(Boolean);
  const reve = (e) => choix.reve.some((r) => memeEntreprise(r, e.nom));
  const voulue = (e) => e.secteurs.some((s) => voulus.includes(s));
  const suivies = ENTREPRISES.filter((e) => !choix.exclues.some((x) => memeEntreprise(x, e.nom)))
    .filter((e) => reve(e) || voulue(e) || (choix.prime === 'metier' && !e.secteurs.some((s) => refuses.includes(s))));

  const ou = criteres.lieux.length ? criteres.lieux : criteres.pays;
  const contrat = criteres.contrats[0] === 'cdi' ? '' : `${criteres.contrats[0]} `;
  return {
    suivies,
    recherches: choix.intitules.flatMap((i) => ou.map((l) => `${contrat}${i} | ${l}`)),
    trous: [
      ...choix.secteurs.filter((s) => !ENTREPRISES.some((e) => e.secteurs.includes(secteurDe(s)))).map((s) => `secteur sans employeur suivi : ${s}`),
      ...choix.reve.filter((r) => !fiche(r)).map((r) => `entreprise de rêve suivie seulement par les recherches (WTTJ, LinkedIn) : ${r}`),
    ],
  };
}

function cibler(dossier) {
  const fiches = charger(dossier);
  const { suivies, recherches, trous } = calculer(fiches);
  const parSource = Object.groupBy(suivies, (e) => e.source);
  const sections = [
    ...Object.entries(parSource).map(([source, liste]) => [source, liste.map((e) => e.nom)]),
    ...PAR_RECHERCHE.map((source) => [source, recherches]),
  ];
  const ajoutees = lireFiche(lire(joindre(dossier, 'sources.md'))).ajoutees?.liste || [];
  if (ajoutees.length) sections.push(['ajoutées', ajoutees]);
  ecrire(joindre(dossier, 'sources.md'), '# Sources\n<!-- Calculé depuis profil.md. Les entreprises ajoutées à la demande de la personne restent en bas. -->\n'
    + sections.map(([nom, lignes]) => `\n## ${nom}\n${lignes.map((l) => `- ${l}\n`).join('')}`).join(''));
  ecrireJson(joindre(dossier, CIBLE), { profil: empreinteDe(fiches), trous });
  return { entreprises: suivies.length, recherches: recherches.length, trous };
}

const cibleAJour = (dossier, fiches) => lireJson(joindre(dossier, CIBLE), {}).profil === empreinteDe(fiches);
const lireCible = (dossier, fiches) => {
  if (!cibleAJour(dossier, fiches)) throw new Error('Le profil a changé : lance « valider » après avoir montré les changements à la personne.');
  return lireJson(joindre(dossier, CIBLE));
};

module.exports = { cibler, calculer, lireCible, cibleAJour, secteurDe, memeEntreprise, fiche };
