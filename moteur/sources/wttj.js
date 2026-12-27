// Welcome to the Jungle : plans de site publics, annoncés par robots.txt. Aucune page de recherche ni d'annonce ouverte.
// L'adresse donne l'entreprise, le titre et la ville ; le reste est à lire sur le site.
const PLANS = '/sitemaps/index.xml.gz';
const SYNONYMES = { stage: ['stage', 'stagiaire', 'intern'], alternance: ['alternan', 'apprenti'] };
const VIDES = /^(de|des|du|d|l|la|le|les|en|et|of|and|the|h|f|m|x|e)$/;

const mots = (texte) => texte.split(/[^a-z0-9+#]+/).filter((m) => m && !VIDES.test(m));
const lisible = (s) => s.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
const enVille = (s) => (/^[a-z]{2}$/.test(s) ? s.toUpperCase() : lisible(s).replace(/ ([a-z]{2})$/, (_, x) => `, ${x.toUpperCase()}`));

function lireAdresse(adresse, date) {
  const m = adresse.match(/\/companies\/([^/]+)\/jobs\/([^/_]+)(?:_([^/_]*))?(?:_([^/]+))?$/);
  if (!m) return null;
  const [, entreprise, titre, ville = ''] = m;
  return {
    id: adresse.split('/companies/')[1], entreprise: entreprise.replace(/-\d+$/, ''),
    titre: lisible(titre), mots: mots(titre), lieux: [enVille(ville)],
    pays: '', teletravail: false, contrats: [], publie: date, lien: adresse, html: '',
  };
}

module.exports = {
  hote: 'www.welcometothejungle.com',
  plafond: 16,
  pauseMs: 1500,
  prudente: true, // voir linkedin.js
  attendu: /<(urlset|sitemapindex)\b/,
  brut: true,
  cacheHeures: 20, // une collecte par jour
  lister: ({ demander, entrees, simple }) => {
    const recherches = [...new Set(entrees.map((e) => simple(e.split('|')[0]).trim()))]
      .map((r) => mots(r).map((mot) => SYNONYMES[mot] || [mot]));
    const convient = (o) => recherches.some((r) => r.every((formes) => formes.some((f) => o.mots.some((m) => m.startsWith(f)))));
    const plans = [...(demander(PLANS) || '').matchAll(/<loc>https:\/\/www\.welcometothejungle\.com(\/sitemaps\/job-listings\.\d+\.xml\.gz)</g)].map((m) => m[1]);
    return plans.flatMap((plan) => [...(demander(plan) || '').matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)/g)]
      .map(([, adresse, date]) => lireAdresse(adresse, date)).filter((o) => o && convient(o)).map(({ mots: _, ...o }) => o));
  },
};
