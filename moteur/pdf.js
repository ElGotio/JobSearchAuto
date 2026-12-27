// Remplit un modèle HTML et l'imprime en PDF, en réduisant un peu le texte s'il dépasse.
const { ecrire, lire, lancer, chrome, joindre, dossierVide, effacer } = require('./systeme');
const { enHtml } = require('./texte');

const TAILLES = [10.5, 10, 9.6, 9.2];

const valeur = (o, chemin) => (chemin === '.' ? o : chemin.split('.').reduce((x, k) => x?.[k], o));

// « 90 000 » et « 12 % » ne se coupent pas en fin de ligne.
const insecable = (t) => String(t).replace(/(?<!\d)(\d{1,3}) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/(?<=\d) (?=[%€])/g, '\u00a0');

// {{nom}} insère une valeur échappée ; {{#liste}}…{{/liste}} répète le contenu.
function remplir(modele, donnees) {
  const liste = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  return modele
    .replace(/\{\{#([\w.]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, nom, dedans) => liste(valeur(donnees, nom)).map((x) => remplir(dedans, x)).join(''))
    .replace(/\{\{([\w.]+)\}\}/g, (_, nom) => enHtml(insecable(valeur(donnees, nom) ?? '')));
}

const pages = (pdf) => (lire(pdf).match(/\/Type\s*\/Page\b(?!s)/g) || []).length;

function imprimer(modele, donnees, pdf, pagesMax) {
  const programme = chrome();
  if (!programme) throw new Error('Il faut Google Chrome ou Microsoft Edge pour créer le PDF.');
  const travail = dossierVide();
  const html = joindre(travail, 'page.html');
  let total = 0;
  for (const corps of TAILLES) {
    ecrire(html, remplir(modele, { ...donnees, corps }));
    const r = lancer(programme, ['--headless', '--disable-gpu', '--host-resolver-rules=MAP * ~NOTFOUND', `--user-data-dir=${travail}/navigateur`, '--no-pdf-header-footer', `--print-to-pdf=${pdf}`, `file://${html}`], { secondes: 60 });
    if (!r.ok) throw new Error(`Le PDF n'a pas été créé : ${r.erreur.slice(-200)}`);
    total = pages(pdf);
    if (total <= pagesMax) break;
  }
  effacer(travail);
  return total;
}

module.exports = { imprimer, remplir, pages };
