// Chaque réglage validé est gardé, daté : on voit ce qui change, on revient en arrière.
// Avec demarrage.js, seul endroit qui écrit dans les fiches de la personne, et seulement à sa demande : un passage n'y touche pas.
const { lire, lireJson, ecrire, ecrireJson, existe, lister, effacer, joindre } = require('./systeme');
const { simple } = require('./texte');
const { charger, lireFiche, empreintes, FICHIERS } = require('./fiches');
const { cibler, cibleAJour } = require('./cibler');
const { alertesCv } = require('./cv');

const RACINE = joindre(__dirname, '..');
const VALIDEES = 'etat/empreintes.json';
const MODELES = ['modeles/cv.html', 'modeles/lettre.html'];
const GARDES = [...FICHIERS, 'cv.en.md', ...MODELES, 'etat/cible.json'];
const LIGNES = 25;
// Retirer une de ces lignes laisserait passer des offres refusées jusque-là : il faut un oui.
const PROTEGEES = ['missions refusees', 'secteurs refuses', 'non negociables'];

const dossierVersions = (dossier) => joindre(dossier, 'etat', 'versions');
const numeros = (dossier) => lister(dossierVersions(dossier)).filter((n) => /^\d+$/.test(n)).map(Number).sort((a, b) => a - b);
const lireEtat = (base) => Object.fromEntries(GARDES.filter((f) => existe(joindre(base, f))).map((f) => [f, lire(joindre(base, f))]));
const memes = (a, b) => GARDES.every((f) => a[f] === b[f]);

function garder(dossier, nom, etat, changements = []) {
  const base = joindre(dossierVersions(dossier), String(nom));
  for (const [f, texte] of Object.entries(etat)) ecrire(joindre(base, f), texte);
  ecrireJson(joindre(base, 'version.json'), { date: new Date().toLocaleString('sv'), changements });
}

// Une valeur « clé : valeur » se compare à elle-même ; une ligne de liste est ajoutée ou retirée.
function comparerFiche(avant = '', apres = '') {
  const [a, b] = [lireFiche(avant), lireFiche(apres)];
  const lignes = [];
  for (const nom of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const [x, y] = [a[nom], b[nom]].map((s) => s || { valeurs: {}, lignes: [] });
    for (const cle of new Set([...Object.keys(x.valeurs), ...Object.keys(y.valeurs)])) {
      const [v, w] = [x.valeurs[cle] || '', y.valeurs[cle] || ''];
      if (v !== w) lignes.push({ section: nom, cle, avant: v, apres: w });
    }
    const reste = (s) => s.lignes.filter((l) => !Object.keys(s.valeurs).some((c) => simple(l).startsWith(`${c} :`)));
    const [r, t] = [reste(x), reste(y)];
    r.filter((l) => !t.includes(l)).forEach((l) => lignes.push({ section: nom, avant: l.replace(/^- /, ''), apres: '' }));
    t.filter((l) => !r.includes(l)).forEach((l) => lignes.push({ section: nom, avant: '', apres: l.replace(/^- /, '') }));
  }
  return lignes;
}

const enPhrase = ({ section, cle, avant, apres }) => (cle ? `${cle} : ${avant || 'vide'} → ${apres || 'vide'}`
  : apres ? `${section}, ajouté : ${apres}` : `${section}, retiré : ${avant}`);

function comparer(avant, apres) {
  const phrases = [], accords = [];
  for (const f of ['profil.md', 'reglages.md']) {
    for (const l of comparerFiche(avant[f], apres[f])) {
      phrases.push(enPhrase(l));
      const filtre = PROTEGEES.includes(l.section) && l.avant || l.section === 'criteres' && l.avant && !l.apres;
      const exclue = l.cle === 'entreprises exclues' && l.avant.split(',').some((e) => e.trim() && !simple(l.apres).includes(simple(e)));
      const serveur = l.cle === 'mode' && simple(l.avant).includes('openbot');
      if (filtre || exclue || serveur) accords.push(`filtre retiré ou affaibli : ${enPhrase(l)}`);
    }
  }
  const sources = comparerFiche(avant['sources.md'], apres['sources.md']);
  sources.filter((l) => l.section === 'ajoutees').forEach((l) => { phrases.push(enPhrase(l)); if (l.apres) accords.push(`nouvelle source : ${l.apres}`); });
  const calculees = sources.filter((l) => l.section !== 'ajoutees');
  const compte = (quoi) => calculees.filter((l) => l[quoi]).length;
  if (calculees.length) phrases.push(`sources recalculées : ${compte('apres')} ligne(s) ajoutée(s), ${compte('avant')} retirée(s)`);
  for (const f of ['cv.md', 'cv.en.md']) phrases.push(...comparerFiche(avant[f], apres[f]).map((l) => `${f}, ${enPhrase(l)}`));
  if (avant['coordonnees.md'] !== apres['coordonnees.md']) phrases.push('coordonnées modifiées');
  for (const f of MODELES) if (avant[f] !== apres[f]) phrases.push(`${f} : ${!apres[f] ? 'retour au modèle d\'origine' : avant[f] ? 'mise en page modifiée' : 'ta propre mise en page'}`);
  return { phrases, accords };
}

const abreger = (phrases) => (phrases.length > LIGNES ? [...phrases.slice(0, LIGNES), `et ${phrases.length - LIGNES} autre(s) ligne(s)`] : phrases);

// Rend les changements en clair. Un filtre retiré ou une source nouvelle demande « --oui », donné après l'accord de la personne.
function valider(dossier, { oui = false } = {}) {
  const derniere = numeros(dossier).at(-1);
  const avant = derniere ? lireEtat(joindre(dossierVersions(dossier), String(derniere))) : null;
  const { accords } = avant ? comparer(avant, lireEtat(dossier)) : { accords: [] };
  if (accords.length && !oui) {
    throw new Error(`Rien n'est validé. À confirmer par la personne :\n- ${accords.join('\n- ')}\nAprès son oui : valider --oui. Sinon : annuler.`);
  }
  const fiches = charger(dossier);
  if (!cibleAJour(dossier, fiches)) cibler(dossier);
  const apres = lireEtat(dossier);
  const phrases = avant ? comparer(avant, apres).phrases : ['première version'];
  if (!avant || !memes(avant, apres)) garder(dossier, (derniere || 0) + 1, apres, phrases);
  ecrireJson(joindre(dossier, VALIDEES), empreintes(dossier));
  return [...abreger(phrases), ...alertesCv(dossier)]; // une ligne perdue n'est jamais abrégée
}

// Revient à la version d'avant ; la version quittée est rangée à côté, rien n'est perdu.
function annuler(dossier) {
  const versions = numeros(dossier);
  const base = (n) => joindre(dossierVersions(dossier), String(n));
  const actuel = lireEtat(dossier);
  const enCours = versions.length && !memes(actuel, lireEtat(base(versions.at(-1))));
  const cible = versions.at(enCours ? -1 : -2);
  if (!cible) throw new Error('Il n\'y a pas de version plus ancienne.');
  const voulu = lireEtat(base(cible));
  garder(dossier, `annulee-${versions.at(-1)}-${Date.now()}`, actuel);
  if (!enCours) effacer(base(versions.at(-1)));
  for (const f of GARDES) voulu[f] === undefined ? effacer(joindre(dossier, f)) : ecrire(joindre(dossier, f), voulu[f]);
  ecrireJson(joindre(dossier, VALIDEES), empreintes(dossier));
  return { date: lireJson(joindre(base(cible), 'version.json')).date.slice(0, 16).replace(' ', ' à '), phrases: abreger(comparer(actuel, voulu).phrases) };
}

const valide = (dossier) => JSON.stringify(empreintes(dossier)) === JSON.stringify(lireJson(joindre(dossier, VALIDEES), {}));

// Copie la mise en page d'origine chez la personne, pour la changer sans toucher à l'outil.
function modele(dossier, nom) {
  if (!['cv', 'lettre'].includes(nom)) throw new Error('Modèle attendu : cv ou lettre.');
  const chemin = joindre(dossier, 'modeles', `${nom}.html`);
  if (!existe(chemin)) ecrire(chemin, lire(joindre(RACINE, 'modeles', `${nom}.html`)));
  return chemin;
}

module.exports = { valider, annuler, valide, modele, comparer };
