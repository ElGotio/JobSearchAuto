const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { valider, annuler, valide, modele } = require('../moteur/versions');
const { charger } = require('../moteur/fiches');
const { cibler } = require('../moteur/cibler');
const { collecter, couper, rouvrir } = require('../moteur/collecte');
const { suivre } = require('../moteur/suivre');
const { droits, automatiser } = require('../moteur/automatiser');
const { ecrirePage, ecrireEssai } = require('../moteur/page');
const { trouver } = require('../moteur/trouver');
const { resumer } = require('../moteur/demarrage');
const { dossierDe, offre } = require('./outils');

const lire = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
const changer = (d, f, avant, apres) => {
  assert.notEqual(lire(d, f).replace(avant, apres), lire(d, f), `${avant} absent de ${f}`);
  fs.writeFileSync(path.join(d, f), lire(d, f).replace(avant, apres));
};
const pret = (exemple = 'stage-paris', changements) => { const d = dossierDe(exemple, changements); valider(d); return d; };

test('« 3 par jour » : appliqué, avant et après affichés, réversible', () => {
  const d = pret();
  changer(d, 'reglages.md', /offres par jour : .*/, 'offres par jour : 3');
  assert.ok(!valide(d));
  assert.deepEqual(valider(d), ['offres par jour : 5 → 3']);
  assert.ok(valide(d));
  assert.deepEqual(annuler(d).phrases, ['offres par jour : 3 → 5']);
  assert.equal(charger(d).reglages.objectif, 5);
  assert.throws(() => annuler(d), /pas de version plus ancienne/);
});

test('revenir en arrière plusieurs fois, et abandonner un changement non validé', () => {
  const d = pret();
  for (const n of [4, 3, 2]) { changer(d, 'reglages.md', /offres par jour : .*/, `offres par jour : ${n}`); if (n > 2) valider(d); }
  assert.deepEqual([1, 2, 3].map(() => { annuler(d); return charger(d).reglages.objectif; }), [3, 4, 5]);
});

test('un nouveau métier recalcule les sources ; le passage automatique attend la validation', () => {
  const d = pret();
  changer(d, 'profil.md', '## Intitulés\n', '## Intitulés\n- urban planner\n');
  assert.throws(() => trouver(d, { seul: true, recolte: { offres: [], bilan: {} } }), /sans validation/);
  const dit = valider(d).join('\n');
  assert.match(dit, /intitules, ajouté : urban planner/);
  assert.match(dit, /sources recalculées : \d+ ligne/);
  assert.match(lire(d, 'sources.md'), /stage urban planner \| Paris/);
});

for (const [quoi, f, avant, apres] of [
  ['mission refusée retirée', 'profil.md', '- Vente', '- Achat'],
  ['non négociable retiré', 'profil.md', /(## Non négociables\n)- .*\n/, '$1'],
  ['critère vidé', 'profil.md', /^diplôme : .*/m, 'diplôme :'],
  ['mode serveur quitté', 'reglages.md', 'mode : openbot', 'mode : claude'],
]) test(`${quoi} : refusé sans le oui de la personne`, () => {
  const exemple = quoi.includes('serveur') || quoi.includes('négociable') ? 'cdi-etranger' : 'stage-paris';
  const d = pret(exemple, quoi.includes('mission') ? { 'profil.md': [['## Missions refusées\n', '## Missions refusées\n- Vente\n']] } : {});
  changer(d, f, avant, apres);
  assert.throws(() => valider(d), /Rien n'est validé[\s\S]*filtre retiré/);
  assert.ok(!valide(d));
  assert.ok(valider(d, { oui: true }).length);
});

test('ajouter une entreprise : connue, trouvée sur un site, absente, exclue', () => {
  const d = pret();
  const absente = JSON.parse(lire(path.join(__dirname, '..'), 'donnees/entreprises.json')).find((e) => !lire(d, 'sources.md').includes(`- ${e.nom}\n`));
  assert.match(suivre(d, absente.nom), new RegExp(`Ajoutée : ${absente.nom}`));
  assert.throws(() => valider(d), /nouvelle source/);
  valider(d, { oui: true });
  assert.ok(charger(d).sources[absente.source].liste.includes(absente.nom));
  cibler(d);
  assert.ok(charger(d).sources[absente.source].liste.includes(absente.nom), 'gardée après un nouveau calcul');
  assert.match(suivre(d, absente.nom), /déjà suivie/);
  const chercher = (_, sources) => ({ offres: sources.lever.liste.includes('petite-boite') ? [{ source: 'lever', entreprise: 'petite-boite', lien: 'https://jobs.lever.co/petite-boite/1' }] : [] });
  assert.match(suivre(d, 'Petite Boîte', { chercher }), /sur lever. 1 offre[\s\S]*même nom : https/);
  assert.match(suivre(d, 'Nulle Part', { chercher }), /entreprises de rêve/);
  assert.throws(() => suivre(pret('stage-paris', { 'profil.md': [[/entreprises exclues :.*/, 'entreprises exclues : Alan']] }), 'alan'), /exclues/);
});

test('« coupe LinkedIn » : plus aucune requête, jusqu\'à la réouverture', () => {
  const d = pret();
  let appels = 0;
  const passer = () => collecter(d, { linkedin: { liste: ['x'] } }, { charger: () => ({ plafond: 1, lister: () => { appels += 1; return []; } }) }).bilan.linkedin;
  couper(d, 'linkedin');
  assert.match(passer().coupee, /à ta demande/);
  rouvrir(d, 'linkedin');
  assert.equal(passer().coupee, undefined);
  assert.equal(appels, 1);
  assert.throws(() => couper(d, 'monsite'), /Site inconnu/);
});

test('mise en page : la personne a sa copie, l\'ancienne revient', () => {
  const d = pret();
  const f = modele(d, 'cv');
  fs.appendFileSync(f, '<!-- sobre -->');
  assert.deepEqual(valider(d), ['modeles/cv.html : ta propre mise en page']);
  annuler(d);
  assert.ok(!fs.existsSync(f));
});

test('passage automatique : une commande, écriture limitée, réglages intouchables', () => {
  const d = pret();
  const { commande, reglages: { permissions: p, sandbox: s } } = droits(d);
  assert.deepEqual(p.allow, [`Bash(${commande})`]);
  assert.match(commande, /^\S+\/candidatures trouver \S+ --seul --liste$/);
  assert.deepEqual([p.defaultMode, p.disableBypassPermissionsMode], ['dontAsk', 'disable']);
  for (const outil of ['Read', 'Edit', 'Write', 'WebFetch', 'WebSearch', 'Skill', 'Agent', 'mcp__*']) assert.ok(p.deny.includes(outil), outil);
  assert.deepEqual([s.enabled, s.failIfUnavailable, s.allowUnsandboxedCommands], [true, true, false]);
  assert.deepEqual(s.filesystem.allowWrite, [d]);
  for (const f of ['profil.md', 'reglages.md', 'coordonnees.md', 'automatique', 'etat/empreintes.json']) assert.ok(s.filesystem.denyWrite.includes(path.join(d, f)), f);
  assert.ok(s.network.allowedDomains.every((h) => !h.includes('*')));
  assert.match(automatiser(d), /Only on this computer : activé/);
  changer(d, 'reglages.md', /offres par jour : .*/, 'offres par jour : 3');
  assert.throws(() => automatiser(d), /Valide d'abord/);
});

const PIEGE = '<img src=x onerror=alert(1)>"\'';
test('page : tout est échappé, aucun lien douteux, aucun chargement possible', () => {
  const d = pret('stage-paris', { 'reglages.md': [[/note minimum : .*/, 'note minimum : 1']] });
  const o = { cle: 'x:1', entreprise: PIEGE, titre: PIEGE, lieu: PIEGE, lien: 'javascript:alert(1)', reserves: [], verifier: [PIEGE] };
  const passage = { date: '2026-12-01', sources: { linkedin: { coupee: PIEGE } }, comptes: { collectees: 1234, uniques: 9, filtrees: 1, horsSujet: 2, lues: 1 } };
  const lignes = { envie: [{ critere: 'missions', constat: '2 voulues sur 3', sur: 3, points: 2 }], chances: [] };
  const retenue = { ...o, note: 58, envie: 67, chances: 50, etiquettes: [], ambition: '', repond: [PIEGE], manques: [PIEGE], exigences: [[PIEGE, 'S', 'partie']], calcul: lignes };
  fs.mkdirSync(path.join(d, 'Sorties/2026-12-01'), { recursive: true });
  fs.writeFileSync(path.join(d, 'etat/dernier-passage.json'), JSON.stringify(passage));
  fs.writeFileSync(path.join(d, 'Sorties/2026-12-01/offres.json'), JSON.stringify({ ...passage, retenues: [retenue], ambitieuses: [], aOuvrir: [o], illisibles: [], misesDeCote: [], nonRetenues: [],
    ecartees: [{ ...o, filtre: 'lieu', raison: PIEGE }], manque: [PIEGE] }));
  for (const f of [ecrirePage(d), ecrireEssai(d, [{ ...o, texte: PIEGE }])]) {
    const page = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(page, /<img|href="javascript/);
    assert.match(page, /default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-/);
    assert.doesNotMatch(page.replace(/<script>[\s\S]*?<\/script>/, ''), / on\w+="/);
  }
  const page = fs.readFileSync(ecrirePage(d), 'utf8');
  assert.match(page, /<b>1 234<\/b> trouvées/);
  assert.match(page, /1 offre pour toi/);
  assert.match(page, /<b>en partie<\/b> \(souhaité\)/);
  assert.match(page, /67 × 50 % \+ 50 × 50 % = <b>58<\/b>/);
  assert.match(page, /Pourquoi 3 offres écartées/);
});

test('page : aucun passage, ou aucune offre', () => {
  const d = pret();
  assert.throws(() => ecrirePage(d), /Aucun passage à montrer/);
  trouver(d, { recolte: { offres: [], bilan: {} } });
  const page = fs.readFileSync(ecrirePage(d), 'utf8');
  assert.match(page, /aucune offre pour toi/);
  assert.doesNotMatch(page, /offres écartées \?/);
});

test('une ligne du CV non comprise est dite par valider et par le résumé', () => {
  const d = dossierDe('cdi-etranger');
  assert.deepEqual(valider(d), ['première version']);
  assert.doesNotMatch(resumer(d), /Pas compris/);
  changer(d, 'cv.md', '## Expériences\n', '## Expériences\n- Bénévolat à la ressourcerie\n');
  changer(d, 'cv.md', '## Compétences\n', '## Compétences\nPhotographie\n');
  changer(d, 'cv.md', '## Langues\n', '## Certifications\n- Permis B\n\n## Langues\nItalien : notions\n');
  changer(d, 'cv.en.md', '## Formation\n', '## Formation\n* MBA, 2025\n');
  const dites = [/cv\.md : experiences, « - Bénévolat à la ressourcerie » : ligne non comprise/, /cv\.md : competences, « Photographie »/, /cv\.md : « ## Certifications » : rubrique inconnue/,
    /cv\.md : langues, « Italien : notions »/, /cv\.en\.md : formation, « \* MBA, 2025 »/];
  const avis = valider(d).filter((l) => /^cv(\.en)?\.md : /.test(l));
  assert.equal(avis.length, 5);
  for (const attendu of dites) { assert.match(avis.join('\n'), attendu); assert.match(resumer(d), attendu); }
});

test('« il manque » compte ce que le moteur a compris, pas les lignes', () => {
  const d = dossierDe('stage-paris', { 'cv.md': [[/(## Formation\n)[\s\S]*?(?=## Compétences)/, '$1Master Marketing, Rennes, 2021\n\n']] });
  assert.match(resumer(d), /Il manque\*\* : .*cv\.md : formation/);
});
