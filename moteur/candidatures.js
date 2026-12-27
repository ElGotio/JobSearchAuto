#!/usr/bin/env node
// Commandes, toujours suivies du dossier de la personne ; <offre> est son numéro dans la liste du jour (3), dans les offres d'essai (e3), ou sa clé.
// Installer : demarrer claude|openbot · verifier · depot · echantillon · resume · automatiser
// Chaque jour : trouver [--seul] [--liste] · dossier <offre> [<offre> …] · avis <offre> oui|non [raison], … · page
// Régler : valider [--oui] · annuler · reclasser · suivre <entreprise> · couper <site> · rouvrir <site> · modele cv|lettre
const { resolve } = require('path');
const { maison } = require('./systeme');

const [, , commande, chemin, ...reste] = process.argv;
const dossier = chemin && resolve(chemin.replace(/^~(?=\/|$)/, maison));
const dit = (...lignes) => console.log(lignes.flat().join('\n'));
const puces = (liste) => liste.map((l) => `- ${l}`);

const COMMANDES = {
  demarrer() {
    const { demarrer } = require('./demarrage');
    const crees = demarrer(dossier, reste[0]);
    dit(crees.length ? `Dossier prêt : ${dossier}. Dépose tes anciens CV (PDF, Word .docx ou texte) dans ${dossier}/Depot.` : `Dossier déjà en place : ${dossier}. Rien n'est remplacé.`);
    if (reste[0] === 'openbot') dit('Sur un serveur : LinkedIn est éteint, il refuse les serveurs. Welcome to the Jungle reste actif, « coupe WTTJ » suffit pour l\'arrêter.');
  },
  verifier() {
    const points = require('./demarrage').verifier(dossier);
    dit(points.map((p) => (p.ok ? `✓ ${p.nom}` : `✗ ${p.nom} : ${p.faire}`)));
    if (points.some((p) => !p.ok)) process.exitCode = 1;
  },
  depot() {
    const r = require('./demarrage').lireDepot(dossier);
    if (!r.documents.length) dit(`Aucun CV lisible dans ${dossier}/Depot.`);
    r.documents.forEach((d, i) => dit(`<document n="${i + 1}">`, d, '</document>'));
    r.illisibles.forEach((f) => dit(`Illisible : ${f}. Exporte-le en PDF depuis ton logiciel ; une image ou un scan ne se lit pas.`));
    dit(`Nom et contact rangés dans ${r.fiche}, à relire par la personne.${r.aCompleter.length ? ` À compléter : ${r.aCompleter.join(', ')}.` : ''}`);
  },
  echantillon() {
    const { liste, vues } = require('./echantillon').echantillon(dossier);
    if (!liste.length) return dit(`${vues} offres vues, aucune ne passe les critères : élargis les lieux, le contrat ou les intitulés.`);
    dit(`${liste.length} offres d'essai, choisies différentes entre elles, sur ${vues} vues.`);
    dit(liste.map((o, i) => `e${i + 1}. ${o.titre} · ${o.entreprise} · ${o.lieu} · ${o.lien}`));
    dit(`Page à remplir : ${require('./page').ecrireEssai(dossier, liste)}`);
  },
  resume() { dit(require('./demarrage').resumer(dossier)); },
  automatiser() { dit(require('./automatiser').automatiser(dossier)); },

  trouver() {
    const r = require('./trouver').trouver(dossier, { seul: reste.includes('--seul') });
    dire(r);
    const voulus = require('./fiches').charger(dossier).reglages.preparer ? r.retenues : [];
    // Le bac à sable de Claude Code empêche Chrome de démarrer : le passage programmé s'arrête à la liste.
    if (reste.includes('--liste')) { if (voulus.length) dit(`CV et lettres à créer dans une conversation Claude : « prépare les dossiers ${voulus.map((_, i) => i + 1).join(', ')} ».`); }
    else for (const o of voulus) preparer(o.cle, o.titre);
    page();
  },
  reclasser() { dire(require('./trouver').reclasser(dossier)); page(); },
  dossier() {
    const offres = reste.join(' ').split(/[\s,]+/).filter(Boolean).map(cle);
    if (!offres.length) throw new Error('À écrire ainsi : dossier <dossier> 2');
    offres.forEach((o, i) => preparer(o, offres.length > 1 ? `offre ${i + 1} de ta demande` : ''));
    page();
  },
  avis() {
    const { noterAvis } = require('./avis');
    const avis = reste.join(' ').split(',').map((a) => a.trim().split(/\s+/)).filter(([o]) => o);
    const suites = avis.map(([offre, oui, raison]) => {
      if (!['oui', 'non'].includes(oui)) throw new Error('À écrire ainsi : avis <dossier> 2 oui, 3 non lieu');
      return noterAvis(dossier, cle(offre), oui === 'oui', raison);
    });
    dit(`${avis.length} avis noté(s).`, [...new Set(suites.filter(Boolean))]);
  },
  page,

  valider() { dit('Validé.', puces(require('./versions').valider(dossier, { oui: reste.includes('--oui') }))); },
  annuler() { const r = require('./versions').annuler(dossier); dit(`Retour à la version du ${r.date}.`, puces(r.phrases)); },
  suivre() { dit(require('./suivre').suivre(dossier, reste.join(' '))); },
  couper() { require('./collecte').couper(dossier, reste[0]); dit(`Site coupé : ${reste[0]}. Il ne sera plus consulté.`); },
  rouvrir() { require('./collecte').rouvrir(dossier, reste[0]); dit(`Site rouvert : ${reste[0]}.`); },
  modele() { dit(`Mise en page à modifier : ${require('./versions').modele(dossier, reste[0])}`); },
};

const cle = (offre) => require('./trouver').cleDe(dossier, offre);
function page() { dit(`Page à ouvrir : ${require('./page').ecrirePage(dossier)}`); }

// Un dossier qui échoue ne bloque ni la liste ni les autres dossiers.
function preparer(offre, titre = '') {
  try {
    const r = require('./dossier').preparer(dossier, offre);
    dit(`${r.statut} : ${r.dossier}`, puces(r.problemes));
  } catch (e) {
    if (!titre) throw e;
    dit(`Dossier non préparé : ${titre}. ${e.message}`);
  }
}

function dire({ comptes: c, sources, retenues, ambitieuses, aOuvrir, illisibles, misesDeCote, manque }) {
  const ligne = (o) => `${o.note}/100 (envie ${o.envie}, chances ${o.chances}${o.etiquettes.map((e) => `, ${e}`).join('')}${o.ambition ? ` : ${o.ambition}` : ''}) · ${o.titre} · ${o.entreprise} · ${o.lieu}${o.verifier.length ? ` · à vérifier : ${o.verifier.join(', ')}` : ''} · ${o.lien}`;
  const bloc = (titre, liste) => { if (liste.length) dit(titre, puces(liste)); };
  dit(`${c.collectees} offres vues, ${c.filtrees} écartées par les critères, ${c.horsSujet} hors sujet, ${c.lues} lues, ${retenues.length} retenues.`);
  dit(retenues.map((o, i) => `${i + 1}. ${ligne(o)}`));
  bloc('Ambitieuses, à part :', ambitieuses.slice(0, 5).map(ligne));
  bloc('À ouvrir toi-même, le site ne laisse pas lire l\'annonce (ni note, ni diplôme vérifié) :', [...illisibles, ...aOuvrir].map((o) => `${o.titre} · ${o.entreprise} · ${o.lieu} · ${o.lien}`));
  dit(manque);
  if (misesDeCote.length) dit(`${misesDeCote.length} annonce(s) suspecte(s) mise(s) de côté, à regarder soi-même.`);
  for (const [nom, s] of Object.entries(sources)) if (s.coupee) dit(`Site non consulté : ${require('./collecte').NOMS[nom]} (${s.coupee}).`);
}

try {
  if (!Object.hasOwn(COMMANDES, commande) || !dossier) throw new Error(`Commandes : ${Object.keys(COMMANDES).join(', ')}. Exemple : trouver ~/Candidatures`);
  COMMANDES[commande]();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
