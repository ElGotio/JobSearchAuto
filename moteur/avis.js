// Retient les oui et les non de la personne, et propose une règle quand ils se répètent. Ne change jamais un réglage.
const { lire, lireJson, ecrireJson, existe, joindre } = require('./systeme');
const { lireSources } = require('./fiches');
const { fiche } = require('./cibler');
const ENTREPRISES = require('../donnees/entreprises.json');

const RAISONS = ['lieu', 'contrat', 'métier', 'missions', 'secteur', 'niveau', 'entreprise', 'autre'];
const SEUIL = 3;
const PROPOSITIONS = {
  lieu: (l) => `retirer ce lieu : ${l}`, contrat: () => 'revoir les contrats acceptés',
  métier: (m) => `retirer ou reclasser ce métier : ${m}`, missions: () => 'ajouter une mission refusée',
  secteur: (s) => `refuser ce secteur : ${s}`, niveau: () => 'préciser le niveau d\'expérience', entreprise: (e) => `exclure cette entreprise : ${e}`,
};

// Ce qui se répète, selon la raison : trois refus « lieu » pour trois villes différentes ne font pas une règle.
const sujet = (a) => ({ lieu: a.lieu, secteur: a.secteur, entreprise: a.entreprise, métier: a.metier })[a.raison] ?? '';

function noterAvis(dossier, cle, oui, raison = '') {
  if (!oui && !RAISONS.includes(raison)) throw new Error(`Raison attendue : ${RAISONS.join(', ')}.`);
  const annonce = joindre(dossier, 'etat', 'annonces', `${cle.replace(/\W/g, '-')}.json`);
  if (!existe(annonce)) throw new Error(`Offre introuvable : ${cle}.`);
  const { entreprise, lieu, metier = '' } = lireJson(annonce);
  const secteur = fiche(entreprise)?.secteurs[0] || '';
  const fichier = joindre(dossier, 'etat', 'avis.json');
  const avis = lireJson(fichier, []).filter((a) => a.cle !== cle);
  const nouveau = { cle, oui, raison: oui ? '' : raison, entreprise, lieu, secteur, metier };
  avis.push(nouveau);
  ecrireJson(fichier, avis);
  return oui ? proches(dossier, secteur) : regle(avis, nouveau);
}

function regle(avis, nouveau) {
  const propose = PROPOSITIONS[nouveau.raison];
  if (propose?.length && !sujet(nouveau)) return ''; // métier ou secteur inconnu : rien à proposer
  const semblables = avis.filter((a) => !a.oui && a.raison === nouveau.raison && sujet(a) === sujet(nouveau));
  return propose && semblables.length === SEUIL ? `${SEUIL} refus semblables. Règle possible : ${propose(sujet(nouveau))}. À confirmer.` : '';
}

function proches(dossier, secteur) {
  const suivies = Object.values(lireSources(lire(joindre(dossier, 'sources.md')))).flatMap((s) => s.liste);
  const autres = ENTREPRISES.filter((e) => secteur && e.secteurs.includes(secteur) && !suivies.includes(e.nom)).map((e) => e.nom);
  return autres.length ? `Entreprises proches à suivre : ${autres.slice(0, 5).join(', ')}. À confirmer.` : '';
}

module.exports = { noterAvis, RAISONS };
