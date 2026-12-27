const test = require('node:test');
const assert = require('node:assert/strict');
const { filtrer } = require('../moteur/filtres');
const { charger } = require('../moteur/fiches');
const { dossierDe, offre } = require('./outils');

const criteresDe = (exemple) => {
  const { criteres, choix } = charger(dossierDe(exemple));
  return { ...criteres, exclues: choix.exclues, reve: choix.reve, secteursRefuses: choix.secteursRefuses };
};
const STAGE = criteresDe('stage-paris');
const CDI = { ...criteresDe('cdi-etranger') };
const COMMERCE = { ...STAGE, diplome: 'bac+5', domaines: ['commerce'] };
const stage = (texte, plus = {}) => offre({ titre: 'Stage Data Analyst', html: `<p>${texte}</p>`, ...plus });
const cdi = (texte, plus = {}) => offre({ titre: 'Project Manager', lieux: ['Berlin'], html: `<p>${texte}</p>`, ...plus });

const cas = (nom, avis, attendu) => test(nom, () => {
  const [genre, motif] = attendu;
  if (genre === 'gardée') assert.equal(avis.ecarte, undefined);
  if (genre === 'écartée') assert.match(avis.ecarte || 'gardée', motif);
  if (genre === 'à vérifier') { assert.equal(avis.ecarte, undefined); assert.match(avis.verifier.join(' ; '), motif); }
  if (genre === 'réserve') { assert.equal(avis.ecarte, undefined); assert.match(avis.reserves.join(' ; '), motif); }
});

// Diplôme : niveau et domaine
for (const [phrase, attendu] of [
  ['De formation ingénieur, obligatoire.', ['écartée', /diplôme.*De formation ingénieur, obligatoire/]],
  ['Diplôme d\'ingénieur exigé (bac+5).', ['écartée', /diplôme.*ingénieur exigé/]],
  ['Master in Computer Science required.', ['écartée', /diplôme.*Computer Science required/]],
  ['Master\'s degree (or equivalent) in Aerospace Engineering, Mechanical Engineering, or similar.', ['écartée', /diplôme/]],
  ['PhD required.', ['écartée', /bac\+8/]],
  ['Vous êtes en école d\'ingénieur ou de commerce.', ['gardée']],
  ['Vous préparez un bac+5.', ['gardée']],
  ['Master\'s degree in Business, Engineering or a related field.', ['gardée']],
  ['Bachelor\'s or Master\'s degree in any field.', ['gardée']],
  ['Idéalement diplômé d\'une école d\'ingénieur.', ['réserve', /diplôme souhaité/]],
  ['Engineering degree is a plus.', ['réserve', /diplôme souhaité/]],
]) cas(`diplôme, profil commerce bac+5 : ${phrase}`, filtrer(stage(phrase), COMMERCE), attendu);
cas('diplôme : « Stage Ingénieur » est réservé', filtrer(stage('Six mois.', { titre: 'Stage Ingénieur qualité' }), COMMERCE), ['écartée', /métier réservé/]);
cas('diplôme : « Ingénieur commercial » ne l\'est pas', filtrer(stage('Six mois.', { titre: 'Stage Ingénieur commercial' }), COMMERCE), ['gardée']);

// Contrat, durée, début
cas('contrat : un CDI n\'est pas un stage', filtrer(offre({ titre: 'Data Analyst CDI' }), STAGE), ['écartée', /contrat : cdi/]);
cas('contrat : une alternance n\'est pas un stage', filtrer(offre({ titre: 'Alternance Data Analyst' }), STAGE), ['écartée', /contrat : alternance/]);
cas('contrat : internship est un stage', filtrer(offre({ titre: 'Data Analyst Internship' }), STAGE), ['gardée']);
cas('contrat : « KYC/CDD » n\'est pas un CDD', filtrer(cdi('Work.', { titre: 'KYC/CDD Project Manager' }), CDI), ['gardée']);
// Un texte qui s'adresse à un stagiaire ; citer un stagiaire ne suffit pas.
const SUITE = ' Vous rejoindrez une équipe de six personnes et vous suivrez les projets de nos clients, du premier échange au bilan. '.repeat(2);
const CHERCHE_CDI = { ...STAGE, contrats: ['cdi'], duree: '', debut: '' };
const annonce = (phrase) => offre({ titre: 'Chargé de communication', html: `<p>${phrase}</p><p>${SUITE}</p>` });
for (const phrase of ['Nous recherchons un·e stagiaire communication.', 'Notre agence recherche actuellement un(e) stagiaire.', 'Le ou la stagiaire sera autonome.', 'Le/la stagiaire participera aux salons.',
  'En tant que stagiaire communication, tu seras au contact des clients.', '(Stage) Chargé de communication', 'We are looking for a marketing intern to join us.', 'As our communications intern, you will write.']) {
  cas(`contrat : pas un CDI, « ${phrase} »`, filtrer(annonce(phrase), CHERCHE_CDI), ['écartée', /contrat : stage/]);
  cas(`contrat : bien un stage, « ${phrase} »`, filtrer(annonce(phrase), { ...STAGE, duree: '', debut: '' }), ['gardée']);
}
for (const phrase of ['Vous saurez encadrer un stagiaire.', 'Une expérience en stage est appréciée.', 'Stage ou première expérience en agence.', 'Vous recrutez des stagiaires chaque année.', 'Vous avez une première expérience en tant que stagiaire, vous écrivez bien.',
  'Vous formerez le ou la stagiaire du service.', 'You will mentor an intern.', 'Durée de la période d\'essai : 4 mois.']) {
  test(`contrat : reste un emploi, « ${phrase} »`, () => assert.deepEqual(filtrer(annonce(phrase), CHERCHE_CDI), { verifier: [], reserves: [] }));
}
cas('contrat : « Durée : 6 mois » seule laisse un doute', filtrer(annonce('Durée : 6 mois'), CHERCHE_CDI), ['à vérifier', /type de contrat/]);
cas('durée : 3 mois au lieu de 5 à 6', filtrer(stage('Stage d\'une durée de 3 mois.'), STAGE), ['écartée', /durée : 3 mois/]);
cas('durée : 6 months', filtrer(stage('This internship lasts 6 months.'), STAGE), ['gardée']);
cas('début : passé depuis longtemps', filtrer(stage('Début : septembre 2026.'), STAGE), ['écartée', /début/]);
cas('début : un peu tôt', filtrer(stage('Start date: January 2027.'), STAGE), ['à vérifier', /début annoncé/]);
cas('candidatures closes', filtrer(stage('Date limite de candidature : 3 novembre 2026.'), STAGE), ['écartée', /closes le 2026-11-03/]);
cas('candidature spontanée', filtrer(stage('Six mois.', { titre: 'Unsolicited Application - Internship' }), STAGE), ['écartée', /aucun poste précis/]);

// Lieu
test('lieu : une offre à l\'étranger n\'est pas comptée comme une ville à élargir', () => {
  const pour = (lieux, plus = {}) => filtrer(stage('', { lieux }), { ...STAGE, ...plus }).filtre;
  assert.deepEqual([pour(['Lyon']), pour(['London, UK']), pour(['Berlin', 'New York, NY']), pour(['Berlin', 'Lyon'])], ['lieu', 'pays', 'pays', 'lieu']);
  assert.equal(pour(['London, UK'], { pays: [] }), 'pays'); // le pays se déduit de la ville voulue
});
for (const [lieu, attendu] of [
  ['9th arrondissement of Paris, 75009', ['gardée']], ['Puteaux', ['gardée']], ['Lyon', ['écartée', /lieu/]],
  ['Paris, Texas, United States', ['écartée', /lieu/]], ['Worldwide', ['à vérifier', /lieu/]], ['Bourbourg, Hauts-de-France', ['écartée', /lieu/]], ['Mantes, France', ['à vérifier', /ville/]],
]) cas(`lieu, Paris voulu : ${lieu}`, filtrer(stage('Six mois.', { lieux: [lieu] }), STAGE), attendu);
for (const [lieu, attendu] of [
  ['Munich', ['gardée']], ['Madrid, Spain', ['gardée']], ['Albuquerque, NM', ['écartée', /lieu/]], ['Macao', ['écartée', /lieu/]], ['Palo Alto, CA', ['écartée', /lieu/]],
]) cas(`lieu, Europe voulue : ${lieu}`, filtrer(cdi('You will plan.', { lieux: [lieu] }), CDI), attendu);

// Langues et droit de travailler
cas('langue exigée et absente du profil', filtrer(cdi('Fluent German is required.'), CDI), ['écartée', /langue exigée : allemand/]);
for (const phrase of ['Comfortable communicating in Spanish and English, both written and spoken.', 'À l\'aise en espagnol et en anglais.', 'You speak Dutch and English.', 'Excellent written and spoken English and Dutch.', 'Bon niveau à l\'écrit comme à l\'oral en italien.', 'Arabic speaker.']) {
  cas(`langue demandée sans le mot « exigé » : ${phrase}`, filtrer(cdi(phrase), CDI), ['écartée', /langue exigée/]);
}
for (const phrase of ['Comfortable communicating in Spanish is a plus.', 'Être à l\'aise en espagnol serait un atout.', 'You speak German or English.', 'You will grow our German-speaking market.', 'Comfortable working in an international team on the Spanish market.', 'You speak English and French.']) {
  cas(`langue non exigée : ${phrase}`, filtrer(cdi(phrase), CDI), ['gardée']);
}
cas('langue souhaitée', filtrer(cdi('German is a plus.'), CDI), ['gardée']);
cas('annonce écrite dans une langue inconnue', filtrer(cdi('Wir suchen dich und die Teams mit der Logistik. '.repeat(6)), CDI), ['écartée', /écrite en allemand/]);
cas('lieu : « Remote » suit le pays écrit à côté', filtrer(stage('Six mois.', { lieux: ['Patras, Greece', 'Remote'] }), STAGE), ['écartée', /lieu/]);
cas('lieu : une région garde ses villes', filtrer(stage('Six mois.', { lieux: ['Somain, Hauts-de-France'] }), { ...STAGE, lieux: ['Lille'] }), ['à vérifier', /ville/]);
cas('lieu : une région voulue prend sa grande ville', filtrer(stage('Six mois.', { lieux: ['Rennes'] }), { ...STAGE, lieux: ['Bretagne'] }), ['gardée']);
cas('lieu : Dijon voulu, Brest écartée', filtrer(stage('Six mois.', { lieux: ['Brest'] }), { ...STAGE, lieux: ['Dijon'] }), ['écartée', /lieu/]);
cas('visa : signalé, jamais écarté', filtrer(cdi('You must have the right to work in the UK.', { lieux: ['London'] }), { ...CDI, pays: ['Royaume-Uni'] }), ['à vérifier', /droit de travailler : Royaume-Uni/]);
cas('visa : rien à dire dans l\'Union européenne', filtrer(cdi('No visa sponsorship.'), CDI), ['gardée']);

// Annonce sans texte
cas('sans texte : le détail est à ouvrir', filtrer(stage('', { html: '' }), STAGE), ['à vérifier', /détail à ouvrir : missions et diplôme non vérifiés/]);
cas('sans texte : un lieu inconnu écarte', filtrer(stage('', { html: '', lieux: ['Trifouillis'] }), STAGE), ['écartée', /lieu/]);
