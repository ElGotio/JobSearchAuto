const test = require('node:test');
const assert = require('node:assert/strict');
const { calculer, metierAccepte, classer, choisir } = require('../moteur/calcul');
const { classement, expliquerManque } = require('../moteur/classement');
const { charger } = require('../moteur/fiches');
const { fiche } = require('../moteur/cibler');
const { simple } = require('../moteur/texte');
const { dossierDe } = require('./outils');

const missions = (voulues, total) => Array.from({ length: total }, (_, i) => [`mission ${i}`, i < voulues ? 'V1' : '']);
const exigences = (genre, tenues, total) => Array.from({ length: total }, (_, i) => [`${genre} ${i}`, genre, i < tenues ? 'oui' : 'non']);
const CHOIX = { ordre: ['missions', 'secteur', 'entreprise'], secteurs: ['a', 'b', 'c'], types: ['start-up'], reve: [], annees: 2, ouverture: 'seul' };
const noter = (releve, { choix = {}, repartition = '50/50', titre = 'Analyste' } = {}) => calculer(
  { missions: missions(5, 6), exigences: [], annees: null, secteur: '', ...releve }, { entreprise: 'doctolib', titre },
  { choix: { ...CHOIX, ...choix }, reglages: { repartition } });
const CAHIER = { secteur: 'S2', exigences: [...exigences('E', 3, 4), ...exigences('S', 2, 4)], annees: 2 };

test('l\'exemple du cahier : Envie 81, Chances 71, note 76', () => {
  const n = noter(CAHIER, { choix: { types: [simple(fiche('doctolib').type)] } });
  assert.deepEqual([n.envie, n.chances, n.note, n.ambitieuse], [81, 71, 76, '']);
});

test('le calcul affiché se refait à la main', () => {
  const n = noter(CAHIER);
  for (const [cle, valeur] of [['envie', n.envie], ['chances', n.chances]]) {
    const somme = (champ) => n.calcul[cle].reduce((s, l) => s + l[champ], 0);
    assert.equal(Math.round((somme('points') / somme('sur')) * 100), valeur);
  }
});

test('un critère sans préférence sort du calcul, le reste garde ses parts', () => {
  const n = noter({}, { choix: { secteurs: [], types: [] } });
  assert.deepEqual(n.calcul.envie.map((l) => l.critere), ['missions']);
  assert.equal(n.envie, 83);
});

test('l\'ordre de la personne change les parts : 3, 2, 1', () => {
  const n = noter({ secteur: 'S1' }, { choix: { ordre: ['secteur', 'missions', 'entreprise'] } });
  assert.deepEqual(n.calcul.envie.map((l) => [l.critere, l.sur]), [['secteur', 3], ['missions', 2], ['entreprise', 1]]);
});

test('secteur : 3/3, 2/3, 1/3, sinon 0', () => {
  const points = (secteur) => noter({ secteur }).calcul.envie[1].points;
  assert.deepEqual(['S1', 'S2', 'S3', ''].map(points), [2, 1.33, 0.67, 0]);
});

test('« en partie » compte la moitié, une année manquante aussi, trois rien', () => {
  const chances = (r) => noter(r).chances;
  assert.equal(chances({ exigences: [['x', 'E', 'partie']] }), 50);
  assert.equal(chances({ annees: 3 }), 50);
  assert.equal(chances({ annees: 5 }), 0);
});

test('une annonce qui n\'exige rien : 50, et c\'est dit', () => {
  const n = noter({});
  assert.deepEqual([n.chances, n.muette], [50, true]);
});

test('ambitieuse : chances sous 50, ou plus de deux ans manquants', () => {
  assert.equal(noter({ exigences: exigences('E', 1, 3) }).ambitieuse, 'chances sous 50');
  assert.equal(noter({ exigences: exigences('E', 8, 8), annees: 5 }).ambitieuse, '5 ans demandés');
  assert.equal(noter({ exigences: exigences('E', 8, 8), annees: 4 }).ambitieuse, '');
});

test('poste de responsable sans durée écrite : étiquette « ambitieux », même note', () => {
  const ambition = (titre, releve = {}, annees = 2) => noter({ exigences: exigences('E', 8, 8), ...releve }, { titre, choix: { annees } });
  const responsables = ['Manager Value Stream (m/f/d)', 'Production System Leader', 'Senior Project Manager', 'Head of Operations', 'Responsable logistique', 'Director, Supply Chain', 'Team Lead Operations'];
  for (const t of responsables) assert.equal(ambition(t).ambitieuse, 'poste de responsable, durée non écrite', t);
  const metiers = ['Project Manager', 'Product manager (H/F)', 'Key Account Manager', 'Community Manager', 'Assistant du directeur logistique', 'Stage, équipe du responsable achats', 'Lead Generation Specialist'];
  for (const t of metiers) assert.equal(ambition(t).ambitieuse, '', t);
  assert.equal(ambition('Head of Operations', { annees: 2 }).ambitieuse, '');
  assert.equal(ambition('Head of Operations', {}, 3).ambitieuse, '');
  assert.equal(ambition('Head of Operations').note, ambition('Project Manager').note);
});

test('envie 95 / chances 60 contre envie 50 / chances 95, selon la répartition', () => {
  const note = (envie, chances, r) => r.split('/').map(Number).reduce((s, p, i) => s + p * [envie, chances][i], 0) / 100;
  // Mêmes chiffres par le vrai calcul : 19 missions voulues sur 20 et 3 exigences sur 5 ; 10 sur 20 et 19 sur 20.
  const seules = { choix: { secteurs: [], types: [] } };
  const a = (r) => noter({ missions: missions(19, 20), exigences: exigences('E', 3, 5) }, { ...seules, repartition: r });
  const b = (r) => noter({ missions: missions(10, 20), exigences: exigences('E', 19, 20) }, { ...seules, repartition: r });
  assert.deepEqual([a('50/50').envie, a('50/50').chances, b('50/50').envie, b('50/50').chances], [95, 60, 50, 95]);
  for (const r of ['60/40', '50/50', '40/60']) {
    assert.equal(a(r).note, Math.round(note(95, 60, r)));
    assert.equal(a(r).note > b(r).note, r !== '40/60', r);
  }
});

test('le métier exigé : plus de la moitié, un tiers si « voisins », sinon « découverte »', () => {
  assert.equal(metierAccepte(missions(4, 8), 'seul'), 'non');
  assert.equal(metierAccepte(missions(5, 8), 'seul'), 'oui');
  assert.equal(metierAccepte(missions(3, 8), 'voisins'), 'oui');
  assert.equal(metierAccepte(missions(3, 8), 'surprises'), 'découverte');
  assert.equal(metierAccepte(missions(1, 8), 'surprises'), 'non');
  assert.equal(metierAccepte([], 'surprises'), 'non');
});

const o = (nom, note, plus = {}) => ({ nom, note, accord: 'oui', ambitieuse: false, offre: { publie: '2026-12-01', limite: '', ...plus.offre }, ...plus, ...(plus.offre && { offre: { limite: '', ...plus.offre } }) });

test('à moins de 5 points, la plus récente ou la plus urgente passe devant', () => {
  const noms = (l) => classer(l).map((n) => n.nom);
  assert.deepEqual(noms([o('a', 80), o('b', 76, { offre: { publie: '2026-12-20' } })]), ['b', 'a']);
  assert.deepEqual(noms([o('a', 80), o('b', 75, { offre: { publie: '2026-12-20' } })]), ['a', 'b']);
  assert.deepEqual(noms([o('a', 80, { offre: { publie: '2026-12-20' } }), o('b', 78, { offre: { publie: '2026-11-01', limite: '2027-01-05' } })]), ['b', 'a']);
  assert.deepEqual(noms([o('a', 80, { offre: { publie: '' } }), o('b', 78)]), ['a', 'b']);
});

test('une découverte au plus sur cinq, et jamais à la place d\'une offre du métier', () => {
  const d = (nom, note) => o(nom, note, { accord: 'découverte' });
  const reglage = { objectif: 5, noteMinimum: 65, ambitieuses: 'oui' };
  assert.deepEqual(choisir([o('a', 70), d('d1', 90), d('d2', 85)], reglage).retenues.map((n) => n.nom), ['d1', 'a']);
  const cinq = [1, 2, 3, 4, 5].map((i) => o(`a${i}`, 70));
  assert.ok(choisir([...cinq, d('d1', 90)], reglage).retenues.every((n) => n.accord === 'oui'));
});

// Une même liste, les trois choix « offres ambitieuses ».
const releve = (envie, tenues) => ({ missions: missions(envie, 10), exigences: exigences('E', tenues, 10), annees: null, secteur: 'S1', piege: false, refus: [], verifier: [] });
const LISTE = [['a', 10, 9], ['b', 9, 8], ['c', 9, 7], ['d', 8, 7], ['e', 8, 6], ['f', 7, 6], ['amb1', 10, 4], ['amb2', 9, 4]];
const passage = () => ({ lues: LISTE.map(([cle, e, t]) => ({ offre: { cle, titre: cle, entreprise: 'inconnue', publie: '', limite: '', verifier: [] }, releve: releve(e, t) })) });
function liste(valeur) {
  const fiches = charger(dossierDe('stage-paris', { 'reglages.md': [[/offres ambitieuses : .*/, valeur]] }));
  const r = classement(passage(), fiches);
  const cles = (l) => l.map((x) => x.cle);
  return { retenues: cles(r.retenues), aPart: cles(r.ambitieuses), ecartees: r.ecartees, etiquette: r.retenues.find((x) => x.cle === 'amb1')?.etiquettes };
}

test('offres ambitieuses « oui » : dans le classement normal, avec l\'étiquette', () => {
  const r = liste('offres ambitieuses : oui');
  assert.deepEqual([r.retenues, r.aPart, r.ecartees.length, r.etiquette], [['a', 'b', 'c', 'd', 'e'], [], 0, undefined]);
  // Une ambitieuse mieux notée entre à sa place, sans quota.
  const fiches = charger(dossierDe('stage-paris', { 'reglages.md': [[/offres ambitieuses : .*/, 'offres ambitieuses : oui'], ['offres par jour : 5', 'offres par jour : 8']] }));
  const tout = classement(passage(), fiches).retenues;
  assert.deepEqual(tout.filter((x) => x.etiquettes.includes('ambitieux')).map((x) => x.cle), ['amb1', 'amb2']);
});

test('offres ambitieuses « quelques-unes », ou réglage absent : une place sur cinq, les autres à part', () => {
  for (const valeur of ['offres ambitieuses : quelques-unes', '', 'offres ambitieuses : peut-être']) {
    const r = liste(valeur);
    assert.equal(r.retenues.length, 5);
    assert.deepEqual(r.retenues.filter((c) => c.startsWith('amb')), ['amb1']);
    assert.deepEqual([r.aPart, r.etiquette], [['amb2'], ['ambitieux']]);
  }
});

test('offres ambitieuses « non » : écartées, avec la raison', () => {
  const r = liste('offres ambitieuses : non');
  assert.deepEqual([r.retenues, r.aPart], [['a', 'b', 'c', 'd', 'e'], []]);
  assert.deepEqual(r.ecartees.map((e) => [e.cle, e.filtre]), [['amb1', 'ambition'], ['amb2', 'ambition']]);
  assert.match(r.ecartees[0].raison, /exigences essentielles 4 sur 10/);
});

test('un refus prouvé ou un piège élimine, quelle que soit la note', () => {
  const p = passage();
  p.lues[0].releve.refus = ['refus : Vente (« vendre »)'];
  p.lues[1].releve.piege = true;
  const r = classement(p, charger(dossierDe('stage-paris')));
  assert.ok(!r.retenues.some((x) => ['a', 'b'].includes(x.cle)));
  assert.equal(r.ecartees[0].raison, 'refus : Vente (« vendre »)');
  assert.equal(r.misesDeCote[0].cle, 'b');
});

test('pas assez d\'offres : ce qui bloque est dit, rien n\'est ajouté', () => {
  const r = classement({ lues: [], ecartees: [{ titre: 'Data Analyst', filtre: 'lieu', raison: 'lieu : Lyon' }], comptes: { uniques: 9 } }, charger(dossierDe('stage-paris')));
  assert.equal(r.retenues.length, 0);
  assert.match(r.manque.join(' '), /1 pour le lieu \(Lyon\).*élargir : le lieu/);
});

test('pas assez d\'offres : l\'étranger ne compte pas dans le conseil sur le lieu', () => {
  const { choix } = charger(dossierDe('stage-paris'));
  const o = (filtre, raison) => ({ titre: choix.intitules[0], filtre, raison });
  const etranger = [o('pays', 'lieu : London'), o('pays', 'lieu : Berlin'), o('pays', 'lieu : US')];
  const dit = (ecartees) => expliquerManque(0, ecartees, choix, 5, 900, []).join(' ');
  assert.match(dit([...etranger, o('lieu', 'lieu : Lyon'), o('contrat', 'contrat : cdi'), o('contrat', 'contrat : cdi')]), /écartées : 2 pour le contrat \(cdi\) ; 1 pour le lieu \(Lyon\)\. Le plus utile à élargir : le contrat/);
  assert.match(dit(etranger), /dans un autre pays : 3\. Le plus utile : ajouter des intitulés ou des entreprises/);
  assert.doesNotMatch(dit(etranger), /London|le lieu/);
});
