const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { collecter, duJour, sansDoublons, rouvrir } = require('../moteur/collecte');
const { calculer } = require('../moteur/cibler');
const { charger } = require('../moteur/fiches');
const { simple } = require('../moteur/texte');
const { dossierDe } = require('./outils');

const demander = (pages) => (chemin) => pages[chemin.split('?')[0]] ?? null;

test('Welcome to the Jungle : l\'adresse donne le titre, l\'entreprise et la ville', () => {
  const plan = '/sitemaps/job-listings.0.xml.gz';
  const base = 'https://www.welcometothejungle.com';
  const url = (x) => `<url><loc>${base}/fr/companies/${x}</loc><lastmod>2026-12-20</lastmod></url>`;
  const offres = require('../moteur/sources/wttj').lister({
    simple, entrees: ['stage data analyst | Paris'],
    demander: demander({
      '/sitemaps/index.xml.gz': `<sitemap><loc>${base}${plan}</loc></sitemap><sitemap><loc>https://ailleurs.fr/job-listings.1.xml.gz</loc></sitemap>`,
      [plan]: url('exemple-orgues/jobs/stagiaire-data-analyst-h-f_neuilly-sur-seine') + url('exemple-orgues/jobs/data-analyst-cdi_paris') + url('exemple-forges-2/jobs/analyste-data-stage_paris_EF_abc'),
    }),
  });
  assert.deepEqual(offres.map((o) => [o.entreprise, o.titre, o.lieux[0], o.html]), [
    ['exemple-orgues', 'Stagiaire data analyst h f', 'Neuilly sur seine', ''],
    ['exemple-forges', 'Analyste data stage', 'Paris', ''],
  ]);
});

test('LinkedIn : lecture d\'une page (fictive)', () => {
  const page = fs.readFileSync(path.join(__dirname, 'pieces', 'linkedin.html'), 'utf8');
  const [o, autre] = require('../moteur/sources/linkedin').lister({ entrees: ['data analyst | Paris'], demander: () => page });
  assert.deepEqual([o.id, o.titre, o.entreprise, o.publie], ['1000000001', 'Stage - Analyste de données (H/F)', 'Exemple Voiles & Cie', '2026-11-26']);
  assert.equal(autre.entreprise, 'Exemple Moulins');
  assert.match(o.lieux[0], /^Paris/);
});

test('LinkedIn : éteint sur un serveur, allumée sur l\'ordinateur de la personne', () => {
  const appels = [];
  const faux = { ...require('../moteur/sources/linkedin'), lister: () => { appels.push(1); return []; } };
  const lancer = (surServeur) => collecter(dossierDe('stage-paris'), { linkedin: { liste: ['a | Paris'] } }, { surServeur, charger: () => faux });
  assert.match(lancer(true).bilan.linkedin.coupee, /serveur/);
  assert.equal(appels.length, 0);
  lancer(false);
  assert.equal(appels.length, 1);
});

// Le site est remplacé par une réponse toute faite : rien ne sort.
function avecSite(reponse, faire, source = {}) {
  const systeme = require('../moteur/systeme');
  const collecte = require.resolve('../moteur/collecte');
  const vrai = systeme.telecharger;
  let requetes = 0;
  systeme.telecharger = () => { requetes += 1; return { corps: '', ...reponse }; };
  delete require.cache[collecte];
  try {
    const { collecter: lancer } = require('../moteur/collecte');
    const passer = (dossier, nom) => lancer(dossier, { [nom]: { liste: ['a | Paris', 'b | Paris'] } }, {
      charger: (n) => ({ ...require(`../moteur/sources/${n}`), pauseMs: 0, ...source }) }).bilan[nom];
    return faire(passer, () => requetes);
  } finally { systeme.telecharger = vrai; delete require.cache[collecte]; }
}
const DEFI = { code: 200, corps: '<html><title>Just a moment...</title><body>Vérification que vous êtes humain</body></html>' };
for (const [cas, reponse] of [['429', { code: 429 }], ['302', { code: 302 }], ['301', { code: 301 }], ['503', { code: 503 }], ['page de défi en 200', DEFI]]) {
  for (const nom of ['linkedin', 'wttj']) {
    test(`${nom}, ${cas} : coupée à la première requête, jusqu'au oui de la personne`, () => avecSite(reponse, (passer, requetes) => {
      const dossier = dossierDe('stage-paris');
      assert.match(passer(dossier, nom).coupee, /refus du site/);
      passer(dossier, nom);
      assert.equal(requetes(), 1);
      rouvrir(dossier, nom);
      passer(dossier, nom);
      assert.equal(requetes(), 2);
    }));
  }
}
test('une recherche sans résultat ne coupe pas LinkedIn', () => avecSite({ code: 200, corps: '<!DOCTYPE html><!---->' }, (passer) => {
  assert.equal(passer(dossierDe('stage-paris'), 'linkedin').coupee, undefined);
}));
test('le plafond vaut pour la journée, même en relançant', () => avecSite({ code: 200, corps: '<!DOCTYPE html>' }, (passer, requetes) => {
  const dossier = dossierDe('stage-paris');
  passer(dossier, 'linkedin');
  assert.equal(requetes(), 2);
  assert.equal(passer(dossier, 'linkedin').plafond, true);
  assert.equal(requetes(), 2);
}));
test('un lien d\'annonce qui n\'est pas en https:// n\'est pas gardé', () => {
  const liens = ['https://exemple.fr/1', 'http://exemple.fr/1', 'javascript:alert(1)', 'https://exemple.fr/"onclick=', undefined];
  const { offres } = collecter(dossierDe('stage-paris'), { ashby: { liste: ['x'] } }, { charger: () => ({ hote: 'exemple.fr', plafond: 1, lister: () => liens.map((lien, id) => ({ id, lien, lieux: [] })) }) });
  assert.deepEqual(offres.map((o) => o.lien), ['https://exemple.fr/1', '', '', '', '']);
});

test('les recherches tournent d\'un jour à l\'autre', () => {
  const l = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual([duJour(l, 2, 0), duJour(l, 2, 1), duJour(l, 2, 2)], [['a', 'b'], ['c', 'd'], ['e', 'a']]);
});
test('la même offre vue deux fois n\'en fait qu\'une, avec ses lieux', () => {
  const r = sansDoublons([{ entreprise: 'Exemple', titre: 'Data Analyst (H/F)', lieux: ['Paris'] }, { entreprise: 'exemple', titre: 'Data analyst h f', lieux: ['Lyon'] }, { entreprise: 'exemple', titre: 'Data analyst senior', lieux: [] }]);
  assert.deepEqual(r.map((o) => o.lieux), [['Paris', 'Lyon'], []]);
});

test('ciblage : secteurs voulus suivis, secteur refusé absent, rêve suivi ou signalé', () => {
  const r = calculer(charger(dossierDe('cdi-etranger')));
  const noms = r.suivies.map((e) => e.nom);
  assert.ok(noms.includes('isaraerospace'));
  assert.ok(!noms.includes('pigment'));
  assert.match(r.trous.join(' '), /rêve.*Airbus/);
  const stage = calculer(charger(dossierDe('stage-paris')));
  assert.ok(stage.suivies.some((e) => e.nom === 'doctolib'));
  assert.ok(stage.recherches.includes('stage data analyst | Paris'));
});
