// Un passage : collecte, filtres, tri, relevé, classement. Tout s'écrit dans le dossier de la personne.
const { lire, lireJson, ecrire, ecrireJson, ajouter, existe, joindre, empreinte } = require('./systeme');
const { charger, lireFiche, empreintes, texteDe } = require('./fiches');
const { lireCible } = require('./cibler');
const { collecter, sansDoublons, preparerTextes } = require('./collecte');
const { filtrer } = require('./filtres');
const { alerte } = require('./garde');
const { trierTitres, relever, OFFRES_PAR_LOT } = require('./juger');
const { classement } = require('./classement');
const { valide } = require('./versions');

const JUGEES = 'etat/offres-jugees.json';
const DERNIER = 'etat/dernier-passage.json';
const COLONNES = ['date', 'cle', 'entreprise', 'titre', 'lieu', 'note', 'statut', 'raison', 'lien'];

const jour = () => new Date().toLocaleDateString('sv'); // AAAA-MM-JJ, heure locale
const court = (s, max = 90) => String(s).replace(/\s+/g, ' ').trim().slice(0, max);
const cellule = (s) => `"${court(s, 300).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
const identiques = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const resumer = (o) => ({
  cle: o.cle, entreprise: court(o.entreprise, 60), titre: court(o.titre), lieu: court(o.lieux.slice(0, 3).join(', ')),
  publie: (o.publie || '').slice(0, 10), limite: o.limite || '', lien: o.lien, reserves: o.reserves || [], verifier: o.verifier || [],
});

// Ce que Claude sait de la personne : ses choix, son niveau, ce qu'elle sait faire. Ni nom, ni contact, ni employeur.
function profilPourClaude(fiches, cv) {
  const faits = [cv.experiences, cv.projets].flatMap((s) => s?.liste || []).map((l) => `- ${l}`);
  return `${fiches.recherche}\nCompétences :\n${texteDe(cv.competences)}\nDéjà fait :\n${faits.join('\n')}`;
}

function ouvrir(dossier) {
  const fiches = charger(dossier);
  const { choix, libelles } = fiches;
  const recherche = profilPourClaude(fiches, lireFiche(lire(joindre(dossier, 'cv.md'))));
  const criteres = { ...fiches.criteres, exclues: choix.exclues, reve: choix.reve, secteursRefuses: choix.secteursRefuses };
  return { fiches, criteres, contexte: { dossier, libelles, recherche }, profil: empreinte(recherche + JSON.stringify(criteres)).slice(0, 12) };
}

function trouver(dossier, { seul = false, recolte } = {}) {
  const avant = empreintes(dossier);
  if (seul && !valide(dossier)) {
    throw new Error('Les réglages ont changé sans validation. Passage annulé : relis-les avec la personne, puis « valider ».');
  }
  const { fiches, criteres, contexte, profil } = ouvrir(dossier);
  const { trous } = lireCible(dossier, fiches);
  const { libelles, reglages } = fiches;

  // 1. Collecte et filtres, sans IA
  const { offres, bilan } = recolte || collecter(dossier, fiches.sources, { surServeur: reglages.surServeur });
  const uniques = preparerTextes(sansDoublons(offres));
  const jugees = lireJson(joindre(dossier, JUGEES), {});
  const ecartees = [], misesDeCote = [], aLire = [], lues = [];
  for (const o of uniques) {
    const avis = filtrer(o, criteres);
    if (avis.ecarte) { ecartees.push({ ...resumer(o), filtre: avis.filtre, raison: avis.ecarte }); continue; }
    const probleme = alerte(o);
    if (probleme) { misesDeCote.push({ ...resumer(o), raison: probleme }); continue; }
    Object.assign(o, avis); // verifier et reserves
    const deja = jugees[o.cle];
    if (deja?.montree) continue;
    if (deja?.profil !== profil) aLire.push(o);
    else if (deja.releve) lues.push({ offre: resumer(o), releve: deja.releve });
  }

  // 2. Titres, puis lecture par vagues jusqu'à l'objectif
  const triees = aLire.length ? trierTitres(aLire, contexte) : [];
  for (const o of aLire) if (!triees.includes(o)) jugees[o.cle] = { profil, horsSujet: true };
  // Annonces dont le site refuse la lecture : proposées à part, jamais notées.
  const aOuvrir = triees.filter((o) => !o.texte).sort((a, b) => a.verifier.length - b.verifier.length || b.publie.localeCompare(a.publie));
  const ordre = triees.filter((o) => o.texte);
  const vague = OFFRES_PAR_LOT * 3;
  const limite = Math.min(ordre.length, reglages.completer ? reglages.lectureMax : vague);
  let lu = 0;
  while (lu < limite && classement({ lues }, fiches).retenues.length < reglages.objectif) {
    for (const { offre, releve } of relever(ordre.slice(lu, Math.min(lu + vague, limite)), contexte)) {
      lues.push({ offre: resumer(offre), releve });
      jugees[offre.cle] = { profil, releve };
    }
    lu += vague;
  }
  lu = Math.min(lu, limite);

  // 3. Résultat
  const passage = {
    date: jour(), profil, sources: bilan, trous, lues, misesDeCote, ecartees,
    aOuvrir: aOuvrir.slice(0, reglages.objectif).map(resumer),
    comptes: { collectees: offres.length, uniques: uniques.length, filtrees: ecartees.length, misesDeCote: misesDeCote.length,
      horsSujet: aLire.length - triees.length, aOuvrir: aOuvrir.length, lues: lu, resteALire: ordre.length - lu },
  };
  if (!identiques(avant, empreintes(dossier))) throw new Error('Un fichier de réglages a changé pendant le passage. Rien n\'a été enregistré.');
  for (const o of ordre.slice(0, lu)) {
    const code = jugees[o.cle].releve?.missions.map(([, c]) => c).find((c) => c[0] === 'M');
    ecrireJson(joindre(dossier, 'etat', 'annonces', `${o.cle.replace(/\W/g, '-')}.json`), { ...resumer(o), metier: libelles[code] || '', texte: o.utile });
  }
  ecrireJson(joindre(dossier, DERNIER), passage);
  return enregistrer(dossier, passage, fiches, jugees);
}

// Un réglage de classement a changé : mêmes offres, mêmes relevés, nouvelle liste. Claude n'est pas rappelé.
function reclasser(dossier) {
  const passage = lireJson(joindre(dossier, DERNIER));
  const { fiches, profil } = ouvrir(dossier);
  if (!passage) throw new Error('Pas encore d\'offres : lance « trouver ».');
  if (passage.profil !== profil) throw new Error('Le profil a changé depuis le dernier passage : lance « trouver » pour relire les annonces.');
  return enregistrer(dossier, passage, fiches, lireJson(joindre(dossier, JUGEES), {}));
}

function enregistrer(dossier, passage, fiches, jugees) {
  const resultat = { date: passage.date, comptes: passage.comptes, sources: passage.sources, ...classement(passage, fiches) };
  const nouvelles = [...resultat.retenues, ...resultat.aOuvrir].filter((r) => !jugees[r.cle]?.montree);
  for (const { cle } of nouvelles) jugees[cle] = { ...jugees[cle], montree: passage.date };
  ecrireJson(joindre(dossier, 'Sorties', passage.date, 'offres.json'), resultat);
  ecrireJson(joindre(dossier, JUGEES), jugees);
  const suivi = joindre(dossier, 'suivi.csv');
  if (!existe(suivi)) ecrire(suivi, COLONNES.join(';') + '\n');
  for (const r of nouvelles) ajouter(suivi, COLONNES.map((c) => cellule({ ...r, date: passage.date, statut: 'proposée', raison: '' }[c] ?? '')).join(';'));
  return resultat;
}

// L'offre désignée par son numéro dans la liste du jour, « e3 » dans les offres d'essai, ou sa clé.
function cleDe(dossier, choix = '') {
  if (/^e\d+$/i.test(choix)) return lireJson(joindre(dossier, 'etat', 'echantillon.json'), [])[choix.slice(1) - 1] || choix;
  if (!/^\d+$/.test(choix)) return choix;
  const { date } = lireJson(joindre(dossier, DERNIER), {});
  return lireJson(joindre(dossier, 'Sorties', String(date), 'offres.json'), { retenues: [] }).retenues[choix - 1]?.cle || choix;
}

module.exports = { trouver, reclasser, cleDe, ouvrir, resumer };
