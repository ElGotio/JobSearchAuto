// Prépare le CV et la lettre d'une offre retenue. Claude écrit, le code contrôle et ajoute les coordonnées.
const { lire, lireJson, ecrireJson, ecrire, existe, joindre } = require('./systeme');
const { enHtml, simple } = require('./texte');
const { charger, lireFiche } = require('./fiches');
const { extrait } = require('./extrait');
const { situer } = require('./filtres');
const { lireCv, enTexte, alertesCv } = require('./cv');
const { demander } = require('./modele');
const { controler } = require('./controles');
const { imprimer } = require('./pdf');
const { controlerPdf } = require('./ats');

const RACINE = joindre(__dirname, '..');
const LANGUES = require('../donnees/langues.json');
const PAYS = require('../donnees/pays.json');
const ANNONCE = 7000;
const PREPARES = 'etat/dossiers.json';

const compter = (t, motif) => (simple(t).match(motif) || []).length;
// Les sites donnent « the-exploration-company » : la lettre écrit « The Exploration Company ».
const nomPropre = (nom) => (nom === nom.toLowerCase() ? nom.replace(/-/g, ' ').replace(/(^| )\p{L}/gu, (l) => l.toUpperCase()) : nom);
const langueDe = (texte) => (compter(texte, /\b(the|and|you|with|our)\b/g) > compter(texte, /\b(les|des|vous|nous|pour|avec)\b/g) ? 'en' : 'fr');

function retrouver(dossier, choix) {
  const annonces = joindre(dossier, 'etat', 'annonces');
  const fichier = (cle) => joindre(annonces, `${String(cle).replace(/\W/g, '-')}.json`);
  if (existe(fichier(choix))) return lireJson(fichier(choix));
  throw new Error(`Offre introuvable : ${choix}. Donne son numéro dans la liste du jour.`);
}

// Ce que la lettre peut dire de la recherche. Un début vide n'est pas « libre » : la lettre n'en parle pas.
const complementDe = ({ recherche, criteres: c }) => `${recherche}\nDébut : ${c.debut || 'non précisé'}. Durée : ${c.duree || 'sans objet'}.`;

function redaction({ dossier, fiches, cv, annonce, langue, regles }) {
  const consigne = lire(joindre(RACINE, 'consignes', 'ecrire.md'));
  const { mois, nombres, interdits } = LANGUES[langue];
  const texteAnnonce = extrait(annonce.texte, ANNONCE);
  const complement = complementDe(fiches);
  const base = `Langue du CV et de la lettre : ${langue === 'en' ? `anglais, orthographe ${regles.anglais}` : 'français'}. « manques » : toujours en français.
Mots interdits : ${interdits.join(', ')}.
<cv>\n${enTexte(cv)}\n</cv>
<recherche>\n${complement}\n</recherche>
<style>\n${fiches.ecriture}\n</style>
<annonce>\n${enHtml(annonce.titre)} (${enHtml(annonce.entreprise)}, ${enHtml(annonce.lieu)})\n${enHtml(texteAnnonce)}\n</annonce>`;
  const sources = { cv, langue, annonce: `${annonce.titre} ${annonce.entreprise} ${annonce.lieu}\n${annonce.texte}`, complement: `${complement} ${mois.join(' ')} ${nombres.join(' ')}` };
  let texte, erreurs = [], entree = base;
  for (let essai = 1; essai <= 2; essai++) {
    texte = demander({ dossier, etape: essai === 1 ? 'dossier' : 'dossier, reprise', modele: 'sonnet', consigne, entree });
    erreurs = controler(texte, sources);
    if (!erreurs.length) break;
    entree = `${base}\n<version_precedente>\n${JSON.stringify(texte)}\n</version_precedente>\nCorrige seulement ces points et rends l'objet complet :\n- ${erreurs.join('\n- ')}`;
  }
  return { texte, erreurs };
}

function donneesCv(texte, cv, commun) {
  const choisis = (origine, choix) => (choix || []).map((x) => ({ ...origine.find((b) => b.id === x.id), points: x.points.map((p) => p.texte) }));
  const joints = (...parties) => [...new Set(parties)].filter(Boolean).join(' | '); // « Lyon | Lyon » s'écrit une fois
  // cadre : tout sur une ligne, pour un modèle de CV copié avant la 1.0.1.
  const montrer = (blocs) => blocs.map(({ poste, entreprise, lieu, dates, points }) => ({ poste, employeur: joints(entreprise, lieu), dates, cadre: joints(entreprise, lieu, dates), points }));
  const ordre = (liste) => cv.experiences.map((b) => liste.find((x) => x.id === b.id)).filter(Boolean); // toujours antéchronologique
  const projets = montrer(choisis(cv.projets, texte.projets).filter((b) => b.points.length));
  const contenu = {
    experiences: montrer(ordre(choisis(cv.experiences, texte.experiences))),
    projets,
    formation: montrer(cv.formation.map((b) => ({ ...b, points: b.points.map((p) => p.texte) }))),
    competences: texte.competences.map((id) => cv.competences.find((c) => c.id === id).texte), langues: cv.langues,
  };
  // Une rubrique vide n'a pas de titre.
  const vides = Object.keys(contenu).filter((r) => !contenu[r].length).map((r) => [r, '']);
  return { ...commun, titre: cv.titre, accroche: texte.accroche, ...contenu, rubriques: { ...commun.rubriques, ...Object.fromEntries(vides) } };
}

// Un fait du CV perdu à la lecture : le dossier n'est pas « Prêt ».
function pertes(dossier, nomCv, cv) {
  const francais = lireFiche(lire(joindre(dossier, 'cv.md'))).formation?.lignes.length;
  return [...alertesCv(dossier, [nomCv]),
    ...(francais && !cv.formation.length ? ['CV sans formation, alors que cv.md en contient une.'] : [])];
}

function preparer(dossier, choix) {
  const fiches = charger(dossier);
  const annonce = retrouver(dossier, choix);
  const langue = langueDe(annonce.texte);
  const nomCv = langue === 'en' ? 'cv.en.md' : 'cv.md';
  const fichierCv = joindre(dossier, nomCv);
  if (!existe(fichierCv)) throw new Error('Annonce en anglais : il faut d\'abord ton CV en anglais (cv.en.md), relu par toi.');
  const cv = lireCv(lire(fichierCv));
  const regles = PAYS[situer(annonce.lieu).pays] || PAYS.ailleurs;
  const { texte, erreurs } = redaction({ dossier, fiches, cv, annonce, langue, regles });
  if (!texte?.lettre) throw new Error(`Rédaction impossible : ${erreurs.join(' ')}`);

  // Les coordonnées n'entrent qu'ici, après Claude.
  const contact = lireFiche(lire(joindre(dossier, 'coordonnees.md'))).coordonnees.valeurs;
  const L = LANGUES[langue];
  const d = new Date();
  const commun = { langue, format: regles.format, rubriques: L.rubriques, ...contact, ville: langue === 'en' && contact['ville en anglais'] || contact.ville };
  const sortie = joindre(dossier, 'Sorties', d.toLocaleDateString('sv'), `${annonce.entreprise} ${annonce.titre}`.replace(/[^\p{L}\d]+/gu, '-').slice(0, 60).replace(/-$/, ''));
  const modele = (nom) => (existe(joindre(dossier, 'modeles', nom)) ? lire(joindre(dossier, 'modeles', nom)) : lire(joindre(RACINE, 'modeles', nom)));
  const nomFichier = contact.nom.replace(/\s+/g, '-');
  const pdfCv = joindre(sortie, `CV-${nomFichier}.pdf`);
  const pdfLettre = joindre(sortie, `${langue === 'en' ? 'Cover-letter' : 'Lettre'}-${nomFichier}.pdf`);
  ecrireJson(joindre(sortie, 'redaction.json'), { annonce, langue, ...texte });

  const dCv = donneesCv(texte, cv, commun);
  const pagesCv = imprimer(modele('cv.html'), dCv, pdfCv, regles.pages);
  const pagesLettre = imprimer(modele('lettre.html'), {
    ...commun, entreprise: nomPropre(annonce.entreprise), date: `${d.getDate()} ${L.mois[d.getMonth()]} ${d.getFullYear()}`,
    objet: texte.objet, salut: L.salut, fin: L.fin, paragraphes: texte.lettre,
  }, pdfLettre, 1);
  if (pagesCv > regles.pages) erreurs.push(`CV : ${pagesCv} pages, ${regles.pages} au plus.`);
  if (pagesLettre > 1) erreurs.push('lettre : plus d\'une page.');
  erreurs.push(...pertes(dossier, nomCv, cv));
  const phrases = (blocs) => blocs.flatMap((b) => [b.poste, ...b.points]);
  erreurs.push(...controlerPdf(pdfCv, [contact.nom, contact.email, dCv.accroche, ...phrases(dCv.experiences), ...phrases(dCv.formation), ...dCv.competences],
    { rubriques: Object.keys(dCv.rubriques).filter((r) => cv[r]?.length) }));
  erreurs.push(...controlerPdf(pdfLettre, [contact.nom, ...texte.lettre], { cv: false }));

  ecrire(joindre(sortie, 'a-relire.md'), noteDeRelecture({ annonce, texte, erreurs, cv }));
  const statut = erreurs.length ? 'À relire' : 'Prêt';
  const registre = joindre(dossier, PREPARES);
  const ici = (f) => f.slice(dossier.length).replace(/^\/+/, '');
  ecrireJson(registre, { ...lireJson(registre, {}), [annonce.cle]: { statut, cv: ici(pdfCv), lettre: ici(pdfLettre), problemes: erreurs } });
  return { statut, dossier: sortie, problemes: erreurs };
}

const noteDeRelecture = ({ annonce, texte, erreurs, cv }) => {
  const faits = Object.fromEntries([...cv.experiences, ...cv.projets, ...cv.formation].flatMap((b) => [[b.id, b.poste], ...b.points.map((p) => [p.id, p.texte])]).concat(cv.competences.map((c) => [c.id, c.texte])));
  const liste = (l) => l.map((x) => `- ${x}`).join('\n') || '- rien';
  return `# ${annonce.titre} · ${nomPropre(annonce.entreprise)}\n${annonce.lien}\n\n## Contrôles\n${liste(erreurs.length ? erreurs : ['tous passés'])}\n\n`
    + `## À vérifier avant d'envoyer\n${liste(annonce.verifier || [])}\n\n`
    + `## Liens entre l'offre et le CV\n${liste((texte.liens || []).map((l) => `« ${l.annonce} » : ${faits[l.cv] || l.cv}`))}\n\n`
    + `## Demandé par l'annonce, absent du CV\n${liste((texte.manques || []).filter(Boolean))}\n`;
};

module.exports = { PREPARES, preparer, donneesCv, complementDe, noteDeRelecture, pertes, langueDe, nomPropre };
