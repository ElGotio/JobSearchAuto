// API publique Ashby : https://developers.ashbyhq.com/docs/public-job-posting-api
const CONTRATS = { Intern: 'stage', FullTime: 'cdi', Contract: 'cdd', Temporary: 'cdd' };

module.exports = {
  hote: 'api.ashbyhq.com',
  plafond: 150,
  pauseMs: 200,
  lister: ({ demander, entrees }) => entrees.flatMap((entreprise) => {
    const r = demander(`/posting-api/job-board/${encodeURIComponent(entreprise)}`);
    return (r?.jobs || []).filter((o) => o.isListed !== false).map((o) => ({
      id: o.id, entreprise, titre: o.title,
      lieux: [o.location, ...(o.secondaryLocations || []).map((l) => l.location)],
      pays: o.address?.postalAddress?.addressCountry || '',
      teletravail: o.workplaceType === 'Remote',
      contrats: CONTRATS[o.employmentType] ? [CONTRATS[o.employmentType]] : [], publie: o.publishedAt,
      lien: o.jobUrl, html: o.descriptionHtml || '',
    }));
  }),
};
