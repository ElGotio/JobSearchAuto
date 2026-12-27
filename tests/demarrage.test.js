const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { demarrer, lireDepot, resumer, separerContact } = require('../moteur/demarrage');
const { couper } = require('../moteur/collecte');
const { echantillon, varier } = require('../moteur/echantillon');
const { filtrer } = require('../moteur/filtres');
const { ouvrir } = require('../moteur/trouver');
const { dossierDe, offre } = require('./outils');

const RACINE = path.join(__dirname, '..');
const neuf = () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-neuf-'));
  process.on('exit', () => fs.rmSync(base, { recursive: true, force: true }));
  return path.join(base, 'Mes Candidatures');
};
const lire = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');

test('démarrer crée un dossier privé, n\'écrase rien, refuse le dossier de l\'outil', () => {
  const d = neuf();
  assert.deepEqual(demarrer(d, 'openbot'), ['coordonnees.md', 'cv.md', 'profil.md', 'reglages.md', 'sources.md']);
  assert.equal(fs.statSync(d).mode & 0o777, 0o700);
  assert.match(lire(d, 'reglages.md'), /^mode : openbot$/m);
  fs.writeFileSync(path.join(d, 'cv.md'), 'à moi');
  assert.deepEqual(demarrer(d, 'openbot'), []);
  assert.equal(lire(d, 'cv.md'), 'à moi');
  assert.throws(() => demarrer(d, 'claude'), /mode openbot/);
  assert.throws(() => demarrer(path.join(RACINE, 'moi'), 'claude'), /hors de l'outil/);
});

const CV = `Zoé Martin-Lopez
Chargée de mission
12 rue des Exemples, 69000 Lyon | 06 00 00 00 00 | zoe@example.org | linkedin.com/in/zoe-exemple
Née le 3 mai 2001
Expérience
Assistante, Exemple, de 2023 à 2025 : 120 dossiers suivis par Zoé Martin-Lopez, budget de 250 000 euros
`;
test('ancien CV : contact rangé à part, jamais affiché', () => {
  const { contact, masque } = separerContact(CV);
  assert.deepEqual(contact, { nom: 'Zoé Martin-Lopez', telephone: '06 00 00 00 00', email: 'zoe@example.org', lien: 'linkedin.com/in/zoe-exemple' });
  assert.doesNotMatch(masque, /Zoé|06 00|example|Exemples|linkedin|2001/);
  assert.match(masque, /2023 à 2025 : 120 dossiers suivis par \[nom\], budget de 250 000 euros/);
  assert.equal(separerContact('linkedin.com/in/zoe-\nexemple\nLyon').contact.lien, 'linkedin.com/in/zoe-exemple');
  for (const tel of ['+33 6 00 00 00 00', '0600000000', '06.00.00.00.00', '+33 (0)6 00 00 00 00']) assert.doesNotMatch(separerContact(`x ${tel} y`).masque, /00 00|0000|00\.00/, tel);
});

test('dépôt : Word et texte lus, image signalée, lignes déjà remplies gardées', () => {
  const d = neuf();
  demarrer(d, 'claude');
  fs.writeFileSync(path.join(d, 'coordonnees.md'), lire(d, 'coordonnees.md').replace('nom :', 'nom : Zoé Corrigé'));
  fs.writeFileSync(path.join(d, 'Depot', 'photo.jpg'), 'x');
  const mot = path.join(path.dirname(d), 'word');
  fs.mkdirSync(mot);
  fs.writeFileSync(path.join(mot, 'document.xml'), `<w:document><w:body>${CV.split('\n').map((l) => `<w:p><w:r><w:t>${l}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`);
  execFileSync('python3', ['-c', 'import zipfile,sys; zipfile.ZipFile(sys.argv[1],"w").write(sys.argv[2],"word/document.xml")', path.join(d, 'Depot', 'cv.docx'), path.join(mot, 'document.xml')]);
  const r = lireDepot(d);
  assert.equal(r.documents.length, 1);
  assert.match(r.documents[0], /Chargée de mission\n/);
  assert.deepEqual([r.illisibles, r.aCompleter], [['photo.jpg'], ['ville']]);
  assert.match(lire(d, 'coordonnees.md'), /nom : Zoé Corrigé\ntéléphone : 06 00 00 00 00\nemail : zoe@example.org/);
});

test('résumé : ce que le moteur lira, et ce qui manque', () => {
  const r = resumer(dossierDe('stage-paris'));
  assert.match(r, /\*\*Ce que tu cherches\*\* : stage/);
  assert.match(r, /équilibré \(50\/50\) ; offres ambitieuses : quelques-unes/);
  const d = dossierDe('cdi-etranger', { 'coordonnees.md': [[/ville : .*/, 'ville :']] });
  assert.match(resumer(d), /Il manque\*\* : coordonnees\.md : ville/);
  assert.match(resumer(d), /LinkedIn est éteint sur un serveur/);
  couper(d, 'wttj');
  assert.match(resumer(d), /Coupés : Welcome to the Jungle\./);
  assert.doesNotMatch(resumer(d), /Welcome to the Jungle \(/);
});

test('offres d\'essai : entreprises, secteurs et métiers variés', () => {
  const liste = [
    ...Array.from({ length: 12 }, (_, i) => offre({ id: i, entreprise: 'alan', titre: 'Data Analyst' })),
    offre({ id: 20, entreprise: 'voodoo', titre: 'Product Analyst' }), offre({ id: 21, entreprise: 'backmarket', titre: 'Data Analyst' }), offre({ id: 22, entreprise: 'inconnue', titre: 'BI', lieux: ['Lyon'] }),
  ];
  assert.deepEqual(new Set(varier(liste, ['data analyst', 'product analyst'], 4).map((o) => o.entreprise)), new Set(['alan', 'voodoo', 'backmarket', 'inconnue']));
});

test('offres d\'essai : aucune annonce ne passe les critères, rien n\'est inventé', () => {
  const d = dossierDe('stage-paris');
  const r = echantillon(d, { recolte: { offres: [offre({ lieux: ['Berlin'] })], bilan: {} } });
  assert.deepEqual([r.liste, r.vues], [[], 1]);
});

test('langue des annonces choisie : les autres sont écartées', () => {
  const anglaise = offre({ titre: 'Stage Data', html: `<p>${'You will work with the team and our partners for the data you need. '.repeat(12)}</p>` });
  const verdict = (ligne) => filtrer(anglaise, ouvrir(dossierDe('stage-paris', { 'profil.md': [[/^langues : .*/m, `langues : français, anglais\nannonces en : ${ligne}`]] })).criteres);
  assert.equal(verdict('français, anglais').ecarte, undefined);
  assert.equal(verdict('').ecarte, undefined);
  assert.match(verdict('français').ecarte, /anglais/);
});

test('le lanceur marche depuis un autre dossier et refuse une commande inconnue', () => {
  const lance = (...args) => spawnSync(path.join(RACINE, 'candidatures'), args, { cwd: '/', encoding: 'utf8' });
  assert.match(lance('nimporte', '/tmp').stderr, /Commandes : demarrer/);
  assert.match(lance('toString', '/tmp').stderr, /Commandes/);
  const d = neuf();
  assert.match(lance('demarrer', d, 'claude').stdout, /Dépose tes anciens CV/);
  assert.match(lance('trouver', d).stderr, /contrat : » est vide/);
});
