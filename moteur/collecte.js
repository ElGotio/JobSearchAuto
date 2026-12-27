// Interroge les sources choisies, sur leur seul site, dans la limite de leur plafond.
const { telecharger, lireArchive, effacer, pause, lireJson, ecrireJson, joindre } = require('./systeme');
const { sansHtml, simple } = require('./texte');

const COUPURES = 'etat/sources-coupees.json';
const REQUETES = 'etat/requetes-du-jour.json';
const REFUS = [401, 403, 407, 429, 451, 999];
const NOMS = { ashby: 'Ashby', lever: 'Lever', greenhouse: 'Greenhouse', linkedin: 'LinkedIn', wttj: 'Welcome to the Jungle' };
const CONNUES = Object.keys(NOMS);

class Refus extends Error {}

// Chez une source prudente, tout ce qui n'est pas la page attendue vaut refus : redirection, 503, page de défi ou de connexion.
const refuse = (source, { code, corps }) => REFUS.includes(code)
  || (source.prudente && ((code >= 300 && code < 400) || code === 503 || (code === 200 && !source.attendu.test(corps))));

// Le plafond d'une source prudente vaut pour la journée : relancer un passage ne redonne pas droit à des requêtes.
function compteurDuJour(dossier, nom) {
  const f = joindre(dossier, REQUETES);
  const jour = new Date().toLocaleDateString('sv');
  const lu = lireJson(f, {});
  const compte = lu.jour === jour ? lu : { jour };
  return { deja: compte[nom] || 0, ajouter() { compte[nom] = (compte[nom] || 0) + 1; ecrireJson(f, compte); } };
}

function demandeur(source, compte, dossier, nom) {
  const jour = source.prudente ? compteurDuJour(dossier, nom) : { deja: 0, ajouter() {} };
  return (chemin) => {
    const plein = jour.deja + compte.requetes >= source.plafond;
    const fichier = source.cacheHeures ? joindre(dossier, 'etat', 'cache', chemin.split('/').pop()) : '';
    const garde = fichier && lireArchive(fichier, plein ? Infinity : source.cacheHeures);
    if (garde) return garde;
    if (plein) { compte.plafond = true; return null; }
    if (compte.requetes) pause(source.pauseMs);
    compte.requetes += 1;
    jour.ajouter();
    const r = telecharger(`https://${source.hote}${chemin}`, fichier);
    if (refuse(source, r)) {
      effacer(fichier);
      throw new Refus(`refus du site (${r.code === 200 ? 'page inattendue' : r.code})`);
    }
    if (r.code !== 200) { compte.erreurs.push(`${chemin.split('?')[0]} : ${r.erreur || r.code}`); return null; }
    if (source.brut) return r.corps;
    try { return JSON.parse(r.corps); } catch { compte.erreurs.push(`${chemin} : réponse illisible`); return null; }
  };
}

// Une source prudente reçoit peu de requêtes : les recherches tournent d'un jour à l'autre.
const duJour = (liste, plafond, jour = Math.floor(Date.now() / 864e5)) => Array.from(
  { length: Math.min(plafond, liste.length) }, (_, i) => liste[(jour * plafond + i) % liste.length]);

// Un lien vient du site : seul le https:// est montré.
const lienSur = (lien) => (/^https:\/\/[^\s"'<>]+$/.test(lien || '') ? lien : '');
const separer = (lieux) => lieux.filter(Boolean).flatMap((l) => l.split(/\s*[;|]\s*/)).filter(Boolean);

function collecter(dossier, sources, { surServeur = false, charger = (nom) => require(`./sources/${nom}`) } = {}) {
  const coupures = lireJson(joindre(dossier, COUPURES), {});
  const offres = [];
  const bilan = {};
  for (const [nom, section] of Object.entries(sources)) {
    if (!CONNUES.includes(nom) || !section.liste.length) continue;
    const compte = bilan[nom] = { requetes: 0, offres: 0, erreurs: [] };
    if (coupures[nom]) { compte.coupee = coupures[nom]; continue; }
    const source = charger(nom);
    if (surServeur && source.refuseLesServeurs) { compte.coupee = 'éteint sur un serveur, le site le refuse'; continue; }
    try {
      const recues = source.lister({ demander: demandeur(source, compte, dossier, nom), simple, entrees: source.rotation ? duJour(section.liste, source.plafond) : section.liste });
      compte.offres = recues.length;
      offres.push(...recues.map((o) => ({ ...o, lien: lienSur(o.lien), lieux: separer(o.lieux), source: nom, cle: `${nom}:${o.id}` })));
    } catch (e) {
      if (!(e instanceof Refus)) throw e;
      compte.erreurs.push(e.message);
      if (source.prudente) {
        coupures[nom] = `${new Date().toISOString().slice(0, 10)}, ${e.message}`;
        ecrireJson(joindre(dossier, COUPURES), coupures);
        compte.coupee = coupures[nom];
      }
    }
  }
  return { offres, bilan };
}

// Même entreprise, même titre : une seule offre, avec tous ses lieux.
function sansDoublons(offres) {
  const vues = new Map();
  for (const o of offres) {
    // « (H/F) », « M F X » : la même offre s'écrit autrement d'une source à l'autre.
    const cle = simple(`${o.entreprise}|${o.titre}`).replace(/[^a-z0-9|+#]+/g, ' ').replace(/( [hfmxnwd])+(?= |$)/g, '').trim();
    const deja = vues.get(cle);
    if (deja) deja.lieux = [...new Set([...deja.lieux, ...o.lieux])];
    else vues.set(cle, { ...o });
  }
  return [...vues.values()];
}

// Met le texte à nu et retire les paragraphes répétés d'une annonce à l'autre
// (présentation de l'entreprise, avantages) : rien à noter dedans, et ils coûtent.
function preparerTextes(offres) {
  const compte = new Map();
  const total = new Map();
  const cle = (o, p) => `${o.entreprise}|${p}`;
  for (const o of offres) {
    o.texte = sansHtml(o.html);
    o.plat = o.texte.split('\n').map(simple).join('\n'); // sans accents ni majuscules, lignes gardées
    total.set(o.entreprise, (total.get(o.entreprise) || 0) + 1);
    for (const p of new Set(o.texte.split('\n'))) compte.set(cle(o, p), (compte.get(cle(o, p)) || 0) + 1);
  }
  for (const o of offres) {
    const repete = (p) => p.length > 60 && compte.get(cle(o, p)) > Math.max(3, total.get(o.entreprise) / 4);
    o.utile = o.texte.split('\n').filter((p) => !repete(p)).join('\n');
  }
  return offres;
}

function changerCoupure(dossier, nom, raison) {
  if (!CONNUES.includes(nom)) throw new Error(`Site inconnu : ${nom}. Sites : ${CONNUES.join(', ')}.`);
  const coupures = lireJson(joindre(dossier, COUPURES), {});
  if (raison) coupures[nom] = raison; else delete coupures[nom];
  ecrireJson(joindre(dossier, COUPURES), coupures);
}
const coupees = (dossier) => Object.keys(lireJson(joindre(dossier, COUPURES), {}));
const couper = (dossier, nom) => changerCoupure(dossier, nom, `${new Date().toLocaleDateString('sv')}, à ta demande`);
const rouvrir = (dossier, nom) => changerCoupure(dossier, nom, '');

module.exports = { coupees, collecter, duJour, sansDoublons, preparerTextes, couper, rouvrir, CONNUES, NOMS };
