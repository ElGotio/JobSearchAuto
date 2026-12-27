// Relit le PDF comme le ferait un logiciel de tri : texte extractible, rubriques, dates, contact.
// L'extraction vient d'audit-cv-ats (copie figée). Ses rubriques et ses dates ne valent qu'en français : ici, les deux langues.
const { lancer, lireJson, lire, node, joindre, dossierVide, effacer } = require('./systeme');
const { simple } = require('./texte');
const LANGUES = require('../donnees/langues.json');

const AUDIT = joindre(__dirname, '..', 'externe', 'audit-cv-ats', 'analyse-cv.mjs');
const RUBRIQUES = {
  experiences: /^((work|professional|relevant|employment) )?(experiences?|history)( professionnelles?)?$|^employment( history)?$|^(career|parcours)( history| professionnel)?$/,
  formation: /^(formations?|etudes|diplomes?|cursus|education( and training)?|academic background|qualifications)$/,
  competences: /^((key|core|technical|professional) )?(competences?|skills?|competencies|expertise)( (cles?|techniques?))?$/,
  langues: /^(langues?|languages?)$/,
};
// Remplacés par nos contrôles, ou sans objet : « trop court » et « sigles » sont des avis, pas des défauts de lecture.
const REMPLACEES = /^(SECTION_|PEU_DE_SECTIONS|DATES_ABSENTES|TITRE_|CV_TROP_COURT|ABREVIATIONS)/;

function dates(texte) {
  const mois = Object.values(LANGUES).flatMap((l) => l.mois.flatMap((m) => [simple(m), simple(m).slice(0, 3)])).join('|');
  return simple(texte).match(new RegExp(`\\b((${mois})\\.? )?(19|20)\\d\\d\\b|\\b\\d{2}/(19|20)\\d\\d\\b`, 'g')) || [];
}

function rubriques(texte) {
  const lignes = texte.split('\n').map((l) => simple(l).replace(/[^a-z ]/g, '').trim());
  return Object.keys(RUBRIQUES).filter((r) => lignes.some((l) => RUBRIQUES[r].test(l)));
}

function relire(pdf) {
  const sortie = dossierVide();
  const r = lancer(node, [AUDIT, pdf, '--out', sortie], { secondes: 60 });
  const rapport = lireJson(joindre(sortie, 'analyse.json'), null);
  const texte = rapport ? lire(joindre(sortie, 'texte-extrait.txt')) : '';
  effacer(sortie);
  if (!rapport) throw new Error(`Le PDF n'a pas pu être relu : ${r.erreur.slice(0, 200)}`);
  return { texte, alertes: rapport.alertes.filter((a) => !REMPLACEES.test(a.code)) };
}

// attendus : les phrases qui doivent ressortir du PDF, dans cet ordre ; rubriques : celles que le CV de la personne remplit.
function controlerPdf(pdf, attendus, { cv = true, rubriques: remplies = [] } = {}) {
  const { texte, alertes } = relire(pdf);
  const erreurs = alertes.filter((a) => a.gravite !== 'mineur').map((a) => `lecture du PDF : ${a.code}`);
  const serre = (t) => simple(t).replace(/[^a-z0-9]/g, '');
  const lu = serre(texte);
  let ou = 0;
  for (const phrase of attendus) {
    const i = lu.indexOf(serre(phrase), ou);
    if (i < 0) { erreurs.push(`lecture du PDF : « ${phrase.slice(0, 40)}… » absent ou mal placé`); continue; }
    ou = i;
  }
  if (cv) {
    const vues = rubriques(texte);
    for (const nom of Object.keys(RUBRIQUES)) if (remplies.includes(nom) && !vues.includes(nom)) erreurs.push(`lecture du PDF : rubrique ${nom} non reconnue`);
    if (dates(texte).length < 2) erreurs.push('lecture du PDF : dates non reconnues');
  }
  return erreurs;
}

module.exports = { controlerPdf, rubriques, dates, relire };
