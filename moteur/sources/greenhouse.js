// API publique Greenhouse : https://developers.greenhouse.io/job-board.html
const { decoder } = require('../texte');

module.exports = {
  hote: 'boards-api.greenhouse.io',
  plafond: 150,
  pauseMs: 200,
  lister: ({ demander, entrees }) => entrees.flatMap((entreprise) => {
    const r = demander(`/v1/boards/${encodeURIComponent(entreprise)}/jobs?content=true`);
    return (r?.jobs || []).map((o) => ({
      id: String(o.id), entreprise, titre: o.title,
      lieux: [o.location?.name], pays: '', teletravail: false,
      contrats: [], publie: o.first_published || o.updated_at,
      lien: o.absolute_url, html: decoder(o.content || ''),
    }));
  }),
};
