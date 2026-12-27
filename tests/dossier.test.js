const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { controler } = require('../moteur/controles');
const { lireCv, enTexte } = require('../moteur/cv');
const { langueDe, nomPropre, donneesCv, complementDe, noteDeRelecture, pertes } = require('../moteur/dossier');
const { charger } = require('../moteur/fiches');
const { filtrer } = require('../moteur/filtres');
const { rubriques, dates } = require('../moteur/ats');
const { remplir } = require('../moteur/pdf');
const { dossierDe, offre } = require('./outils');
const LANGUES = require('../donnees/langues.json');

const cv = lireCv(fs.readFileSync(path.join(__dirname, '..', 'exemples', 'stage-paris', 'cv.md'), 'utf8'));
const annonce = 'Stage analyste de données chez Exemple à Paris. Vous construirez des tableaux de bord pour nos équipes, vous écrirez des requêtes SQL chaque jour et vous présenterez vos résultats.';
const lettre = Array(16).fill('Pendant mon stage, je préparais chaque semaine des tableaux de bord utiles.').join(' ');
const BON = {
  accroche: 'Étudiante en master 2, analyse de données et produit.',
  experiences: [{ id: 'E1', points: [{ de: 'E1.1', texte: 'Construction de 4 tableaux de bord Metabase pour l\'équipe produit' }] }, { id: 'E2', points: [{ de: 'E2.1', texte: 'Accueil et conseil des clients, 12 heures par semaine' }] }],
  projets: [], competences: ['C1'], objet: 'Stage analyste de données', lettre: [lettre],
  liens: [{ annonce: 'tableaux de bord', cv: 'E1.1' }, { annonce: 'requêtes SQL', cv: 'E1.2' }, { annonce: 'présenterez vos résultats', cv: 'E1.4' }], manques: [],
};
const erreurs = (plus) => controler({ ...BON, ...plus }, { cv, annonce, langue: 'fr' }).join(' | ');
const point = (texte) => ({ experiences: [{ id: 'E1', points: [{ de: 'E1.1', texte }] }, BON.experiences[1]] });

test('un dossier fidèle passe', () => assert.equal(erreurs({}), ''));
test('un chiffre inventé est refusé', () => assert.match(erreurs(point('Construction de 9 tableaux de bord Metabase pour l\'équipe produit')), /nombre 9/));
test('un outil inventé est refusé', () => assert.match(erreurs(point('Construction de tableaux de bord Tableau et Metabase pour l\'équipe')), /« Tableau »/));
test('un point trop loin du fait est refusé', () => assert.match(erreurs(point('Direction stratégique internationale et pilotage budgétaire')), /trop éloigné/));
test('un fait ou une compétence inconnus sont refusés', () => {
  assert.match(erreurs({ competences: ['C9'] }), /C9/);
  assert.match(erreurs({ experiences: [...BON.experiences, { id: 'E7', points: [] }] }), /E7/);
});
test('une lettre courte, recopiée ou avec une adresse est refusée', () => {
  assert.match(erreurs({ lettre: ['Trop court.'] }), /mots/);
  assert.match(erreurs({ lettre: [`${lettre} ${annonce}`] }), /recopie/);
  assert.match(erreurs({ lettre: [`${lettre} Voir www.exemple.fr`] }), /adresse/);
});
test('moins de trois liens précis : refusé', () => assert.match(erreurs({ liens: BON.liens.slice(0, 2) }), /il en faut trois/));

test('la langue du dossier suit celle de l\'annonce', () => {
  assert.equal(langueDe('You will work with the team and our partners.'), 'en');
  assert.equal(langueDe('Vous travaillez avec les équipes pour nous.'), 'fr');
});
test('rubriques et dates reconnues en français et en anglais', () => {
  assert.equal(rubriques('Expériences\nFormation\nCompétences\nLangues').length, 4);
  assert.equal(rubriques('Work experience\nEducation\nKey skills\nLanguages').length, 4);
  assert.equal(dates('September 2024 to present, février à juillet 2025').length, 2);
});
test('le texte est échappé dans le PDF', () => assert.equal(remplir('<p>{{x}}</p>', { x: '<b>&' }), '<p>&lt;b&gt;&amp;</p>'));

test('le nom d\'entreprise venu d\'un site est écrit comme un nom', () => {
  assert.equal(nomPropre('the-exploration-company'), 'The Exploration Company');
  assert.equal(nomPropre('Saint-Gobain'), 'Saint-Gobain');
});

const MODELE = fs.readFileSync(path.join(__dirname, '..', 'modeles', 'cv.html'), 'utf8');
const page = (lu) => remplir(MODELE, donneesCv(BON, lu, { rubriques: LANGUES.fr.rubriques, nom: 'Zoé Corrigé' }));
const cvAvec = (formation) => lireCv(fs.readFileSync(path.join(__dirname, '..', 'exemples', 'stage-paris', 'cv.md'), 'utf8')
  .replace(/## Formation\n[\s\S]*?(?=## Compétences)/, `## Formation\n${formation}\n\n`));

test('une formation en simple tiret est gardée, jusque dans la page du CV', () => {
  const lu = cvAvec('- Master Marketing, Rennes, 2021\n- Licence Gestion | Université de Rennes | Rennes | 2019\n### BTS | Lycée Ker | Brest | 2016\n- Mention bien');
  assert.deepEqual(lu.formation.map((b) => [b.id, b.poste, b.dates, b.points.length]),
    [['F1', 'Master Marketing, Rennes, 2021', '', 0], ['F2', 'Licence Gestion', '2019', 0], ['F3', 'BTS', '2016', 1]]);
  assert.match(enTexte(lu), /^F1 Master Marketing, Rennes, 2021$/m);
  assert.match(page(lu), /<h2>Formation<\/h2>\s*<div class="bloc"><h3>Master Marketing, Rennes, 2021<\/h3>/);
});
test('une rubrique vide n\'a pas de titre dans le CV', () => {
  const html = page({ ...cvAvec(''), langues: [] });
  assert.doesNotMatch(html, /<h2>(Formation|Projets|Langues)?<\/h2>/);
  assert.match(html, /<h2>Expérience professionnelle<\/h2>[\s\S]*<h2>Compétences<\/h2>/);
});
test('un fait du CV perdu à la lecture : le dossier n\'est pas « Prêt »', () => {
  const lire = (d, f) => lireCv(fs.readFileSync(path.join(d, f), 'utf8'));
  const bon = dossierDe('cdi-etranger');
  assert.deepEqual([pertes(bon, 'cv.md', lire(bon, 'cv.md')), pertes(bon, 'cv.en.md', lire(bon, 'cv.en.md'))], [[], []]);
  const d = dossierDe('cdi-etranger', { 'cv.md': [[/(## Formation\n)[\s\S]*?(?=## Compétences)/, '$1Master Marketing, Rennes, 2021\n\n']], 'cv.en.md': [[/## Formation\n[\s\S]*?(?=\n## )/, '']] });
  assert.match(pertes(d, 'cv.md', lire(d, 'cv.md')).join('\n'), /« Master Marketing, Rennes, 2021 » : ligne non comprise[\s\S]*CV sans formation/);
  assert.deepEqual(pertes(d, 'cv.en.md', lire(d, 'cv.en.md')), ['CV sans formation, alors que cv.md en contient une.']);
});
test('un nombre ne se coupe pas en fin de ligne', () => {
  const dit = (x) => remplir('{{x}}', { x });
  assert.equal(dit('90 000 euros, 1 200 000 lignes, 12 % et 30 €'), '90\u00a0000 euros, 1\u00a0200\u00a0000 lignes, 12\u00a0% et 30\u00a0€');
  assert.equal(dit('de 2019 à 2021, 3 équipes, le 12 2024, 06 12 34 56 78'), 'de 2019 à 2021, 3 équipes, le 12 2024, 06 12 34 56 78');
  assert.equal(remplir('{{#l}}<li>{{.}}</li>{{/l}}', { l: ['2 000 clients'] }), '<li>2\u00a0000 clients</li>');
});

test('la lettre fait 160 à 240 mots', () => {
  const de = (n) => erreurs({ lettre: [Array(21).fill(lettre).join(' ').split(' ').slice(0, n).join(' ')] });
  assert.deepEqual([159, 160, 240, 241].map(de), ['lettre : 159 mots, il en faut 170 à 230.', '', '', 'lettre : 241 mots, il en faut 170 à 230.']);
});
test('le lieu écrit deux fois n\'apparaît qu\'une fois, les dates sont à part', () => {
  const lu = cvAvec('### Master Statistique | Université de Rennes | Rennes | 2021 à 2023\n### Licence Gestion | Rennes | Rennes | 2020');
  const { formation } = donneesCv(BON, lu, { rubriques: LANGUES.fr.rubriques });
  assert.deepEqual(formation.map((b) => [b.employeur, b.dates]), [['Université de Rennes | Rennes', '2021 à 2023'], ['Rennes', '2020']]);
  assert.match(page(lu), /<h3>Licence Gestion<\/h3><div class="tete cadre"><p>Rennes<\/p><p class="dates">2020<\/p><\/div>/);
  // Un modèle de CV copié avant la 1.0.1 garde sa ligne entière.
  assert.equal(remplir('{{#formation}}{{cadre}};{{/formation}}', { formation }), 'Université de Rennes | Rennes | 2021 à 2023;Rennes | 2020;');
});
test('un début d\'annonce différent est à vérifier avant d\'envoyer', () => {
  const { criteres, choix } = charger(dossierDe('stage-paris'));
  const note = (html) => {
    const o = offre({ titre: 'Stage Data Analyst', html });
    return noteDeRelecture({ annonce: { ...o, ...filtrer(o, { ...criteres, ...choix }) }, texte: BON, erreurs: [], cv });
  };
  assert.match(note('<p>Stage de 6 mois. Début : septembre 2027.</p>'), /## À vérifier avant d'envoyer\n- début annoncé : septembre 2027\n/);
  assert.match(note('<p>Stage de 6 mois. Début : mars 2027.</p>'), /## À vérifier avant d'envoyer\n- rien\n/);
});
test('un début vide est dit « non précisé », pas « libre »', () => {
  const de = (changer) => complementDe(charger(dossierDe('stage-paris', changer)));
  assert.match(de({}), /\nDébut : mars 2027\. Durée : 5 à 6 mois\.$/);
  assert.match(de({ 'profil.md': [[/^début : .*$/m, 'début :']] }), /\nDébut : non précisé\. Durée/);
});
