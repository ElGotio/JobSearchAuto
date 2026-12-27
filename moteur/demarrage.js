// Première installation : dossier de la personne, lecture de ses anciens CV, vérification de l'ordinateur, résumé à valider.
const S = require('./systeme');
const { simple } = require('./texte');
const { charger, lireFiche } = require('./fiches');
const { lireCv, alertesCv } = require('./cv');
const { NOMS: SITES, coupees } = require('./collecte');

const RACINE = S.joindre(__dirname, '..');
const DEPART = S.joindre(RACINE, 'modeles', 'depart');
const CV_MAX = 15000;

// Crée ce qui manque, ne remplace jamais un fichier existant.
function demarrer(dossier, mode) {
  if (!['claude', 'openbot'].includes(mode)) throw new Error('Mode attendu : claude ou openbot.');
  if (`${dossier}/`.startsWith(`${RACINE}/`)) throw new Error('Choisis un dossier hors de l\'outil : une mise à jour effacerait tes fichiers.');
  S.creerDossier(dossier);
  S.creerDossier(S.joindre(dossier, 'Depot'));
  const crees = S.lister(DEPART).filter((f) => !S.existe(S.joindre(dossier, f)));
  for (const f of crees) S.ecrire(S.joindre(dossier, f), S.lire(S.joindre(DEPART, f)).replace('mode : claude', `mode : ${mode}`));
  const actuel = lireFiche(S.lire(S.joindre(dossier, 'reglages.md'))).reglages?.valeurs.mode;
  if (actuel !== mode) throw new Error(`Ce dossier est réglé en mode ${actuel || 'inconnu'} : corrige « mode : ${mode} » dans reglages.md.`);
  return crees;
}

const LECTEURS = {
  pdf: (f) => require('./ats').relire(f).texte,
  docx: (f) => S.lancer('unzip', ['-p', f, 'word/document.xml']).sortie
    .replace(/<w:tab\/>/g, ' ').replace(/<\/w:p>|<w:br[^>]*>/g, '\n').replace(/<[^>]+>/g, ''),
  txt: S.lire, md: S.lire,
};

// Le contact va dans coordonnees.md, jamais dans la conversation.
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const TELEPHONE = /(?<![\d/])(\+\d{1,3}[ .-]?)?(\(0\) ?)?\d([ .-]?\d){8,11}(?![\d/])/g;
const ADRESSE = /\d{1,4}\s?(bis|ter)?,?\s+(rue|avenue|av\.|boulevard|bd|allee|allée|impasse|place|chemin|quai|street|road)\b[^\n|]*/gi;
const NAISSANCE = /(née?|date de naissance|born)\b[^\n|]{0,20}\d{4}/gi;
const PROFIL_EN_LIGNE = /(https?:\/\/)?(www\.)?linkedin\.com\/in\/[\w%-]+((?<=-)\n[\w%-]+)?\/?/gi; // un PDF coupe parfois l'adresse après un tiret
const TITRES = /curriculum|\bcv\b|profil|experience|formation|competence|resume|contact|stage|alternance|recherche/;
const estUnNom = (l) => /^\p{Lu}[\p{L}'-]+(\s+\p{L}[\p{L}'-]*){1,3}$/u.test(l) && !TITRES.test(simple(l));

function separerContact(texte) {
  const lignes = texte.split('\n').map((l) => l.trim()).filter(Boolean);
  const nom = lignes.slice(0, 6).find(estUnNom) || '';
  const contact = { nom, telephone: texte.match(TELEPHONE)?.[0] || '', email: texte.match(EMAIL)?.[0] || '', lien: (texte.match(PROFIL_EN_LIGNE)?.[0] || '').replace('\n', '') };
  let masque = texte.replace(EMAIL, '[e-mail]').replace(PROFIL_EN_LIGNE, '[lien]').replace(ADRESSE, '[adresse]').replace(NAISSANCE, '[naissance]').replace(TELEPHONE, '[téléphone]');
  if (nom) masque = masque.replace(new RegExp(nom.replace(/[^\p{L}\s'-]/gu, '').replace(/\s+/g, '\\s+'), 'giu'), '[nom]');
  return { contact, masque };
}

function lireDepot(dossier) {
  const depot = S.joindre(dossier, 'Depot');
  const fichiers = S.lister(depot).filter((f) => !f.startsWith('.'));
  const trouve = {}, documents = [], illisibles = [];
  for (const f of fichiers) {
    const lecteur = LECTEURS[f.split('.').pop().toLowerCase()];
    let texte = '';
    try { texte = lecteur ? lecteur(S.joindre(depot, f)) : ''; } catch { /* dit plus bas */ }
    if (texte.trim().length < 80) { illisibles.push(f); continue; }
    const { contact, masque } = separerContact(texte);
    for (const [cle, v] of Object.entries(contact)) trouve[cle] ||= v;
    documents.push(masque.trim().slice(0, CV_MAX));
  }
  // Seules les lignes vides sont remplies.
  const fiche = S.joindre(dossier, 'coordonnees.md');
  const LIGNES = { nom: 'nom', telephone: 'téléphone', email: 'email', lien: 'lien' };
  const avant = S.lire(fiche);
  S.ecrire(fiche, Object.entries(LIGNES).reduce((t, [cle, mot]) => t.replace(new RegExp(`^${mot} :[ \\t]*$`, 'm'), () => `${mot} : ${trouve[cle] || ''}`.trimEnd()), avant));
  const valeurs = lireFiche(S.lire(fiche)).coordonnees.valeurs;
  return { documents, illisibles, aCompleter: ['nom', 'telephone', 'email', 'ville'].filter((c) => !valeurs[c]).map((c) => LIGNES[c] || c), fiche };
}

// Ce qu'il faut sur l'ordinateur. Un petit appel prouve que Claude répond.
function verifier(dossier) {
  const essai = () => { try { return require('./modele').demander({ dossier, etape: 'vérification', modele: 'haiku', consigne: 'Réponds seulement {"ok":true}', entree: 'ok ?' })?.ok === true; } catch { return false; } };
  return [
    ['Node.js 22 ou plus récent', Number(process.versions.node.split('.')[0]) >= 22, 'installe la version LTS depuis https://nodejs.org'],
    ['Claude répond', Boolean(S.claude()) && essai(), 'ouvre un terminal, installe Claude Code (https://code.claude.com/docs/fr/setup), lance « claude » et connecte-toi'],
    ['Chrome ou Edge, pour créer les PDF', Boolean(S.chrome()), 'installe Google Chrome'],
    ['ton dossier', S.existe(S.joindre(dossier, 'profil.md')), 'lance « demarrer »'],
  ].map(([nom, ok, faire]) => ({ nom, ok, faire }));
}

// Une page, tirée des fichiers : ce que la personne valide est ce que le moteur lira.
function resumer(dossier) {
  const { criteres: c, choix, reglages: r, ecriture, sources: suivies } = charger(dossier);
  const profil = lireFiche(S.lire(S.joindre(dossier, 'profil.md')));
  const dit = { ...profil.criteres.valeurs, ...profil.preferences?.valeurs }; // les mots de la personne
  const ou = [...c.lieux, ...c.pays].join(', ') || 'partout';
  const suite = (l) => l.join(' ; ') || 'rien';
  const REPARTITION = { '60/40': 'ce qui me plaît d\'abord', '50/50': 'équilibré', '40/60': 'mes chances d\'abord' };
  const reglages = lireFiche(S.lire(S.joindre(dossier, 'reglages.md'))).reglages.valeurs;
  const eteintes = coupees(dossier);
  const sources = Object.entries(suivies).filter(([nom, s]) => s.liste.length && !eteintes.includes(nom) && !(r.surServeur && nom === 'linkedin'));
  const cv = lireCv(S.lire(S.joindre(dossier, 'cv.md')));
  const contact = lireFiche(S.lire(S.joindre(dossier, 'coordonnees.md'))).coordonnees?.valeurs || {};
  const manque = [
    ...['nom', 'telephone', 'email', 'ville'].filter((k) => !contact[k]).map((k) => `coordonnees.md : ${k}`),
    ...['experiences', 'formation', 'competences', 'langues'].filter((k) => !cv[k].length).map((k) => `cv.md : ${k}`),
    ...(!choix.missions.length ? ['missions voulues'] : []), ...(!c.diplome ? ['diplôme'] : []),
    ...(!c.annonces.length || c.annonces.some((a) => a.startsWith('anglais'))
      ? (S.existe(S.joindre(dossier, 'cv.en.md')) ? [] : ['CV anglais (cv.en.md), pour répondre aux annonces en anglais']) : []),
  ];
  const perdues = alertesCv(dossier);
  return [
    '# Ta recherche',
    `**Ce que tu cherches** : ${dit.contrat}, ${choix.metiers.join(', puis ')}. Où : ${ou}${c.distance ? ', télétravail accepté' : ''}.${c.duree ? ` Durée : ${c.duree}.` : ''}${c.debut ? ` Début : ${c.debut}.` : ''}`,
    `**Intitulés cherchés** : ${choix.intitules.join(', ')}. Ouverture : ${{ seul: 'ce métier seulement', voisins: 'métiers voisins', surprises: 'surprises' }[choix.ouverture]}.`,
    `**Tu veux faire** : ${suite(choix.missions)}.`,
    `**Secteurs, dans l'ordre** : ${suite(choix.secteurs)}. Types : ${dit.types || 'tous'}. De rêve : ${suite(choix.reve)}.`,
    `**Non négociable** : ${suite(choix.nonNegociables)}.`,
    `**Refusé d'office** : ${suite([...choix.refus, ...choix.secteursRefuses.map((s) => `secteur ${s}`), ...choix.exclues])}.`,
    `**Ton niveau** : ${c.diplome || 'diplôme à préciser'} (${c.domaines.join(', ') || 'domaine à préciser'}), ${choix.annees} an${choix.annees > 1 ? 's' : ''} d'expérience. Langues : ${dit.langues || 'à préciser'}. Annonces en : ${dit['annonces en'] || 'tes langues'}.`,
    `**La note** : importance dans l'ordre ${choix.ordre.join(', ')} ; ${REPARTITION[r.repartition]} (${r.repartition}) ; offres ambitieuses : ${r.ambitieuses} ; note minimum ${r.noteMinimum}.`,
    `**Chaque passage** : ${reglages.passage || 'à la demande'}, ${r.objectif} offres, ${r.preparer ? 'CV et lettre préparés' : 'CV et lettre à ta demande'} ; s'il en manque : ${r.completer ? 'compléter' : 's\'arrêter'}.`,
    `**Sites suivis** : ${sources.map(([nom, s]) => `${SITES[nom] || nom} (${s.liste.length})`).join(', ') || 'calculés à la validation'}.${r.surServeur ? ' LinkedIn est éteint sur un serveur.' : ''}${eteintes.length ? ` Coupés : ${eteintes.map((n) => SITES[n] || n).join(', ')}.` : ''}`,
    `**Lettres** : ${ecriture || 'ton non précisé'}`,
    ...(manque.length ? [`**Il manque** : ${manque.join(' ; ')}.`] : []),
    ...(perdues.length ? [`**Pas compris dans ton CV, à corriger** :\n${perdues.map((l) => `- ${l}`).join('\n')}`] : []),
  ].join('\n\n');
}

module.exports = { demarrer, lireDepot, verifier, resumer, separerContact };
