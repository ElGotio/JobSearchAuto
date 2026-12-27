// Page publique de recherche, sans compte. Les conditions de LinkedIn interdisent la collecte
// automatique : une requête par recherche, liste seule, texte des annonces jamais demandé.
const { sansHtml } = require('../texte');

const champ = (bloc, motif) => sansHtml(bloc.match(motif)?.[1] || '');

module.exports = {
  hote: 'www.linkedin.com',
  plafond: 2,
  pauseMs: 5000,
  prudente: true, // plafond par jour ; un refus la coupe jusqu'au oui de la personne
  attendu: /urn:li:jobPosting:|^\s*(<!doctype html>)?(\s|<!--[^>]*-->)*$/i, // des offres, ou une page vide
  rotation: true, // plus de recherches que de requêtes permises : elles tournent d'un jour à l'autre
  refuseLesServeurs: true, // 429 dès la deuxième requête, essai du 2026-12-27
  brut: true,
  lister: ({ demander, entrees }) => entrees.flatMap((entree) => {
    const [mots, lieu = ''] = entree.split('|').map((x) => x.trim());
    const page = demander('/jobs-guest/jobs/api/seeMoreJobPostings/search?start=0'
      + `&keywords=${encodeURIComponent(mots)}&location=${encodeURIComponent(lieu)}`);
    return (page || '').split('data-entity-urn="urn:li:jobPosting:').slice(1).map((bloc) => {
      const id = bloc.match(/^\d+/)[0];
      return {
        id, entreprise: champ(bloc, /base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4/),
        titre: champ(bloc, /base-search-card__title[^>]*>([\s\S]*?)<\/h3/),
        lieux: [champ(bloc, /job-search-card__location[^>]*>([\s\S]*?)<\/span/)],
        pays: '', teletravail: false, contrats: [], publie: bloc.match(/datetime="([^"]+)/)?.[1] || '',
        lien: `https://www.linkedin.com/jobs/view/${id}`, html: '',
      };
    });
  }),
};
