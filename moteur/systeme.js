// Seul fichier qui touche à la machine (fichiers, réseau, programmes).
// Tout est synchrone : la version macOS (osascript) n'a que ce fichier à réécrire.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const crypto = require('crypto');

const existe = (f) => fs.existsSync(f);
const lire = (f) => fs.readFileSync(f, 'utf8');
const lister = (d) => (existe(d) ? fs.readdirSync(d).sort() : []);
const lireJson = (f, defaut) => (existe(f) ? JSON.parse(lire(f)) : defaut);

function ecrire(f, contenu) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', contenu);
  fs.renameSync(f + '.tmp', f);
}
const ecrireJson = (f, objet) => ecrire(f, JSON.stringify(objet, null, 1));

function ajouter(f, ligne) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.appendFileSync(f, ligne + '\n');
}

function lancer(programme, args, { entree = '', cwd, env, secondes = 180 } = {}) {
  const r = spawnSync(programme, args, {
    input: entree, cwd, env, encoding: 'utf8', timeout: secondes * 1000, maxBuffer: 2 ** 28,
  });
  return { ok: r.status === 0, sortie: r.stdout || '', erreur: r.error?.message || r.stderr || '' };
}

// Plusieurs programmes en même temps, par le shell : même commande sur Mac et sur serveur. Rend leurs sorties dans l'ordre.
const guillemets = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;
function lancerEnsemble(taches, { env, secondes = 240 }) {
  const vide = dossierVide();
  const lignes = taches.map(({ programme, args, entree }, i) => {
    fs.mkdirSync(path.join(vide, `${i}`));
    fs.writeFileSync(path.join(vide, `${i}.entree`), entree);
    return `(cd ${i} && exec ${[programme, ...args].map(guillemets).join(' ')} < ../${i}.entree > ../${i}.sortie 2>&1) &`;
  });
  lancer('/bin/sh', ['-c', `trap 'kill $(jobs -p)' TERM\n${lignes.join('\n')}\nwait`], { cwd: vide, env, secondes });
  const sorties = taches.map((_, i) => lire(path.join(vide, `${i}.sortie`)));
  effacer(vide);
  return sorties;
}

// curl est livré avec macOS. Ni redirection suivie, ni déguisement en navigateur.
const CURL = ['-sS', '--proto', '=https', '--max-redirs', '0', '-A', 'Candidatures/0.1'];

// Avec un fichier, la réponse y est gardée ; c'est alors une archive .gz, rendue ouverte.
function telecharger(url, fichier = '') {
  if (fichier) fs.mkdirSync(path.dirname(fichier), { recursive: true });
  const r = lancer('curl', [...CURL, '-m', '50', '-w', '\n%{http_code}', ...(fichier ? ['-o', fichier] : []), '--', url], { secondes: 55 });
  if (!r.ok) { effacer(fichier); return { code: 0, corps: '', erreur: r.erreur.trim() }; }
  const fin = r.sortie.lastIndexOf('\n');
  const code = Number(r.sortie.slice(fin + 1));
  if (fichier && code !== 200) effacer(fichier);
  return { code, corps: fichier ? lireArchive(fichier, 1) : r.sortie.slice(0, fin) };
}

// Le même fichier n'est pas redemandé à chaque passage : '' s'il est absent, trop vieux ou illisible.
const lireArchive = (fichier, heures) => (existe(fichier) && Date.now() - fs.statSync(fichier).mtimeMs < heures * 36e5
  ? lancer('gzip', ['-dc', fichier]).sortie : '');

const creerDossier = (d) => { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); fs.chmodSync(d, 0o700); }; // lisible par son seul propriétaire
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const empreinte = (texte) => crypto.createHash('sha256').update(texte).digest('hex');
const dossierVide = () => fs.mkdtempSync(path.join(require('os').tmpdir(), 'candidatures-'));
const effacer = (chemin) => chemin && fs.rmSync(chemin, { recursive: true, force: true });

const premier = (liste) => liste.filter(Boolean).find(existe);
const maison = process.env.HOME || '';

const NAVIGATEURS = `${maison}/.cache/ms-playwright`; // là où OpenBot range le sien
const chrome = () => premier([
  process.env.CANDIDATURES_CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  ...lister(NAVIGATEURS).map((d) => `${NAVIGATEURS}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`).reverse(),
]);
const claude = () => premier([
  process.env.CANDIDATURES_CLAUDE, process.env.CLAUDE_CODE_EXECPATH,
  `${maison}/.local/bin/claude`, '/opt/homebrew/bin/claude', '/usr/local/bin/claude',
]);

module.exports = {
  existe, lire, lister, lireJson, creerDossier, ecrire, ecrireJson, ajouter, lancer, lancerEnsemble, telecharger, lireArchive, pause, empreinte,
  dossierVide, effacer, chrome, claude, node: process.execPath, maison, joindre: path.join,
};
