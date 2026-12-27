// API publique Lever : https://github.com/lever/postings-api (une requête par seconde)
const CONTRATS = {
  stage: /intern|stage/i, alternance: /altern|apprenti/i,
  cdi: /permanent|cdi|full|temps plein/i, cdd: /fixed|cdd|temporary|contract/i,
};
const contrats = (texte = '') => Object.keys(CONTRATS).filter((c) => CONTRATS[c].test(texte));

module.exports = {
  hote: 'api.lever.co',
  plafond: 100,
  pauseMs: 1000,
  lister: ({ demander, entrees }) => entrees.flatMap((entreprise) => {
    const r = demander(`/v0/postings/${encodeURIComponent(entreprise)}?mode=json`);
    return (Array.isArray(r) ? r : []).map((o) => ({
      id: o.id, entreprise, titre: o.text,
      lieux: o.categories?.allLocations || [o.categories?.location],
      pays: o.country || '', teletravail: o.workplaceType === 'remote',
      contrats: contrats(o.categories?.commitment), publie: new Date(o.createdAt).toISOString(),
      lien: o.hostedUrl,
      html: [o.description, ...(o.lists || []).map((l) => `<h3>${l.text}</h3>${l.content}`), o.additional].join('\n'),
    }));
  }),
};
