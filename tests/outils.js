// Un dossier de personne fictive, dans un endroit temporaire, et de quoi fabriquer des offres.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { preparerTextes } = require('../moteur/collecte');

function dossierDe(exemple, changer = {}) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-candidatures-'));
  process.on('exit', () => fs.rmSync(dossier, { recursive: true, force: true }));
  fs.cpSync(path.join(__dirname, '..', 'exemples', exemple), dossier, { recursive: true });
  for (const [fichier, remplacements] of Object.entries(changer)) {
    const f = path.join(dossier, fichier);
    fs.writeFileSync(f, remplacements.reduce((t, [avant, apres]) => t.replace(avant, apres), fs.readFileSync(f, 'utf8')));
  }
  return dossier;
}

const offre = (champs = {}) => preparerTextes([{
  cle: `essai:${champs.id || 1}`, titre: 'Data Analyst', entreprise: 'Exemple', lieux: ['Paris'], pays: '', contrats: [],
  teletravail: false, publie: '2026-12-01', lien: 'https://exemple.fr/1', html: '<p>Vous construirez des tableaux de bord.</p>', ...champs,
}])[0];

module.exports = { dossierDe, offre };
