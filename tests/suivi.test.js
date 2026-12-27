const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { noterAvis } = require('../moteur/avis');
const { charger } = require('../moteur/fiches');
const { reclasser, trouver, cleDe } = require('../moteur/trouver');
const { cibler } = require('../moteur/cibler');
const { dossierDe, offre } = require('./outils');

const poser = (dossier, chemin, objet) => {
  const f = path.join(dossier, chemin);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(objet));
};

test('trois refus semblables proposent une règle, sans rien changer', () => {
  const dossier = dossierDe('stage-paris');
  const avant = fs.readFileSync(path.join(dossier, 'profil.md'), 'utf8');
  for (const i of [1, 2, 3, 4]) poser(dossier, `etat/annonces/x-${i}.json`, { entreprise: 'pigment', lieu: i === 2 ? 'Nanterre' : 'Puteaux', metier: 'Analyse' });
  assert.deepEqual([1, 2, 3].map((i) => noterAvis(dossier, `x-${i}`, false, 'lieu')), ['', '', '']);
  assert.match(noterAvis(dossier, 'x-4', false, 'lieu'), /retirer ce lieu : Puteaux.*À confirmer/);
  assert.equal(fs.readFileSync(path.join(dossier, 'profil.md'), 'utf8'), avant);
  assert.throws(() => noterAvis(dossier, 'x-1', false, 'parce que'), /Raison attendue/);
  for (const i of [5, 6, 7]) poser(dossier, `etat/annonces/x-${i}.json`, { entreprise: 'pigment', lieu: 'Paris' });
  assert.deepEqual([5, 6, 7].map((i) => noterAvis(dossier, `x-${i}`, false, 'métier')), ['', '', ''], 'métier inconnu : aucune règle');
});

test('réglages : valeurs permises, sinon le défaut', () => {
  const lu = (ligne) => charger(dossierDe('stage-paris', { 'reglages.md': [[/envie et chances : .*/, ligne]] })).reglages.repartition;
  assert.deepEqual(['envie et chances : 60/40', 'envie et chances : 40/60', '', 'envie et chances : beaucoup', 'envie et chances : 70/30'].map(lu), ['60/40', '40/60', '50/50', '50/50', '50/50']);
});

// Un passage complet sans IA : l'offre est déjà lue. Puis un réglage change : même relevé, nouvelle note.
test('changer un réglage reclasse sans rappeler Claude', () => {
  const dossier = dossierDe('stage-paris', { 'reglages.md': [[/note minimum : .*/, 'note minimum : 10']] });
  cibler(dossier);
  process.env.CANDIDATURES_CLAUDE = '/bin/false'; // tout appel échouerait
  const o = offre({ id: 7, titre: 'Stage Data Analyst', html: '<p>Tableaux de bord.</p>' });
  const recolte = { offres: [o], bilan: {} };
  assert.throws(() => trouver(dossier, { recolte }), /Claude/);
  const { profil } = videPuisLire(dossier);
  const releve = { missions: [['Tableaux de bord.', 'V1']], exigences: [['SQL', 'E', 'non']], annees: null, secteur: '', piege: false, refus: [], verifier: [] };
  poser(dossier, 'etat/offres-jugees.json', { [o.cle]: { profil, releve } });
  const premier = trouver(dossier, { recolte });
  assert.equal(premier.retenues.length, 1);
  assert.equal(cleDe(dossier, '1'), o.cle);
  const f = path.join(dossier, 'reglages.md');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('50/50', '60/40'));
  const second = reclasser(dossier);
  assert.equal(second.retenues[0].envie, premier.retenues[0].envie);
  assert.equal(second.retenues[0].note, Math.round(second.retenues[0].envie * 0.6));
  assert.equal(premier.retenues[0].note, Math.round(premier.retenues[0].envie * 0.5));
  fs.appendFileSync(path.join(dossier, 'profil.md'), '\nTon plus chaleureux.\n'); // sous « Écriture », la dernière partie
  assert.equal(reclasser(dossier).retenues.length, 1);
  fs.appendFileSync(path.join(dossier, 'cv.md'), '\n## Projets\n### Autre | x | y | 2026\n- Un fait de plus\n');
  assert.throws(() => reclasser(dossier), /Le profil a changé.*lance « trouver »/);
  assert.throws(() => reclasser(dossierDe('stage-paris')), /Pas encore d'offres/);
});
// Un passage sans offre donne l'empreinte du profil.
function videPuisLire(dossier) {
  trouver(dossier, { recolte: { offres: [], bilan: {} } });
  return JSON.parse(fs.readFileSync(path.join(dossier, 'etat', 'dernier-passage.json'), 'utf8'));
}
