// Lit les fichiers de la personne : des titres « ## », des lignes « clé : valeur », des listes « - ».
const { lire, existe, joindre, empreinte } = require('./systeme');
const { simple } = require('./texte');
const POIDS = require('../donnees/poids.json');

const FICHIERS = ['profil.md', 'reglages.md', 'sources.md', 'cv.md', 'coordonnees.md'];

function lireFiche(texte) {
  const sections = {};
  let courante = null;
  for (const ligne of texte.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const titre = ligne.match(/^##\s+(.+)/);
    if (titre) {
      courante = sections[simple(titre[1])] = { valeurs: {}, liste: [], lignes: [] };
      continue;
    }
    if (!courante || !ligne.trim()) continue;
    courante.lignes.push(ligne);
    const valeur = ligne.match(/^([\p{L} ]+?)\s*:\s*(.*)$/u);
    if (valeur) courante.valeurs[simple(valeur[1])] = valeur[2].trim();
    const point = ligne.match(/^-\s+(.+)/);
    if (point) courante.liste.push(point[1].trim());
  }
  return sections;
}

const ORDRE = ['missions', 'secteur', 'entreprise'];
const enListe = (v) => (v || '').split(',').map((x) => x.trim()).filter(Boolean);
const texteDe = (section) => (section?.lignes || []).join('\n');

function charger(dossier) {
  const f = (nom) => joindre(dossier, nom);
  for (const nom of FICHIERS) {
    if (!existe(f(nom))) throw new Error(`Il manque ${nom} dans ${dossier}.`);
  }
  const profil = lireFiche(lire(f('profil.md')));
  const reglages = lireFiche(lire(f('reglages.md'))).reglages?.valeurs || {};
  const c = profil.criteres?.valeurs || {};
  const p = profil.preferences?.valeurs || {};
  const liste = (nom) => profil[nom]?.liste || [];
  if (!c.contrat) throw new Error('profil.md : la ligne « contrat : » est vide.');
  if (!liste('metiers').length || !liste('intitules').length) throw new Error('profil.md : il faut au moins un métier et un intitulé.');
  const dit = enListe(p['ce qui compte']).map(simple).filter((x) => ORDRE.includes(x));
  const ordre = [...new Set([...dit, ...ORDRE])];
  const parmi = (valeur, permises, defaut) => permises.find((v) => simple(valeur || '') === v) || defaut;
  const choix = {
    metiers: liste('metiers'), intitules: liste('intitules'), missions: liste('missions voulues'),
    refus: liste('missions refusees'), secteurs: liste('secteurs voulus'), secteursRefuses: liste('secteurs refuses'),
    nonNegociables: liste('non negociables'),
    ordre, prime: ordre.indexOf('secteur') < ordre.indexOf('missions') ? 'secteur' : 'metier',
    ouverture: ['voisins', 'surprises'].find((o) => simple(p.ouverture || '').includes(o)) || 'seul',
    annees: Number(simple(c.experience || '').match(/\d+/)?.[0]) || 0,
    types: enListe(p.types).map(simple), reve: enListe(p['entreprises de reve']), exclues: enListe(p['entreprises exclues']),
  };
  return {
    dossier,
    criteres: {
      contrats: enListe(c.contrat).map(simple),
      duree: c.duree || '', debut: c.debut || '',
      lieux: enListe(c.lieux), pays: enListe(c.pays),
      langues: enListe(c.langues).map(simple), diplome: c.diplome || '', domaines: enListe(c.domaines), sansVisa: enListe(c['sans visa']),
      annonces: enListe(c['annonces en']).map(simple), distance: simple(c.teletravail || '') !== 'non',
    },
    choix, ...numeroter(choix, texteDe(profil.niveau), `${c.diplome || 'non précisé'}, domaines : ${c.domaines || 'non précisés'}`),
    ecriture: texteDe(profil.ecriture),
    reglages: {
      surServeur: simple(reglages.mode || '').includes('openbot'),
      objectif: Number(reglages['offres par jour']) || 5,
      noteMinimum: Number(reglages['note minimum']) || 65,
      repartition: parmi(reglages['envie et chances'], POIDS.repartitions, POIDS.repartitionParDefaut),
      ambitieuses: parmi(reglages['offres ambitieuses'], ['oui', 'quelques-unes', 'non'], 'quelques-unes'),
      completer: simple(reglages['si pas assez'] || '') !== 'arreter',
      preparer: simple(reglages['preparer les dossiers'] || '').startsWith('oui'),
      lectureMax: Number(reglages['offres lues au plus']) || 40,
    },
    sources: lireSources(lire(f('sources.md'))),
  };
}

// Les entreprises ajoutées par la personne (« ashby : nabla ») rejoignent leur source ; « cibler » n'y touche pas.
function lireSources(texte) {
  const { ajoutees, ...sources } = lireFiche(texte);
  for (const ligne of ajoutees?.liste || []) {
    const [source, nom] = ligne.split(' : ');
    const { liste } = sources[source] ||= { valeurs: {}, liste: [], lignes: [] };
    if (nom && !liste.includes(nom)) liste.push(nom);
  }
  return sources;
}

// Chaque choix a un numéro : Claude répond par numéros, le code retrouve le texte.
function numeroter(choix, niveau, diplome) {
  const libelles = {};
  const groupe = (lettre, textes, debut = 0) => textes.map((t, i) => { libelles[`${lettre}${debut + i + 1}`] = t; return `${lettre}${debut + i + 1} ${t}`; }).join(' ; ') || 'aucun';
  const recherche = [
    `Ce qui passe d'abord : ${choix.prime === 'secteur' ? 'le secteur' : 'le métier'}`,
    `Métiers, par ordre de préférence : ${groupe('M', choix.metiers)}`,
    `Missions voulues : ${groupe('V', choix.missions)}`,
    `Secteurs voulus, par ordre de préférence : ${groupe('S', choix.secteurs)}`,
    `Missions refusées : ${groupe('R', choix.refus)}`,
    `Secteurs refusés : ${groupe('R', choix.secteursRefuses, choix.refus.length)}`,
    `Non négociable : ${groupe('N', choix.nonNegociables)}`,
    `Diplôme : ${diplome}`,
    `Niveau : ${niveau}`,
  ].join('\n');
  return { recherche, libelles };
}

const empreintes = (dossier) => Object.fromEntries(
  [...FICHIERS, 'cv.en.md'].filter((nom) => existe(joindre(dossier, nom))).map((nom) => [nom, empreinte(lire(joindre(dossier, nom)))]));

module.exports = { charger, lireFiche, lireSources, empreintes, texteDe, FICHIERS };
