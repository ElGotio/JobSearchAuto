// Ajoute une entreprise demandée par la personne : liste connue d'abord, sinon les trois sites publics d'annonces.
const { lire, ecrire, joindre } = require('./systeme');
const { simple } = require('./texte');
const { charger, lireSources } = require('./fiches');
const { fiche, memeEntreprise } = require('./cibler');
const { collecter } = require('./collecte');

const SITES = ['ashby', 'lever', 'greenhouse'];

function suivre(dossier, nom, { chercher = collecter } = {}) {
  const fichier = joindre(dossier, 'sources.md');
  const suivies = SITES.flatMap((s) => lireSources(lire(fichier))[s]?.liste || []);
  if (charger(dossier).choix.exclues.some((e) => memeEntreprise(e, nom))) throw new Error(`${nom} est dans tes entreprises exclues : à retirer d'abord.`);
  if (suivies.some((s) => memeEntreprise(s, nom))) return `${nom} est déjà suivie.`;
  let trouvee = fiche(nom), exemple = '';
  if (!trouvee) {
    const mots = simple(nom).split(/[^a-z0-9]+/).filter(Boolean);
    const essais = [...new Set([mots.join(''), mots.join('-')])].filter(Boolean);
    const { offres } = chercher(dossier, Object.fromEntries(SITES.map((s) => [s, { liste: essais }])));
    if (!offres.length) return `${nom} ne publie pas sur les sites lisibles. Ajoute-la aux entreprises de rêve : ses offres remonteront par Welcome to the Jungle ou LinkedIn.`;
    const { source, entreprise } = offres[0];
    trouvee = { source, nom: entreprise };
    exemple = ` ${offres.filter((o) => o.source === source).length} offre(s) en ce moment. À vérifier, c'est peut-être une autre entreprise du même nom : ${offres[0].lien}`;
  }
  const texte = lire(fichier).trimEnd();
  ecrire(fichier, `${texte}${/^## ajoutées$/m.test(texte) ? '' : '\n\n## ajoutées'}\n- ${trouvee.source} : ${trouvee.nom}\n`);
  return `Ajoutée : ${trouvee.nom}, sur ${trouvee.source}.${exemple}\nAprès le oui de la personne : valider --oui. Sinon : annuler.`;
}

module.exports = { suivre };
