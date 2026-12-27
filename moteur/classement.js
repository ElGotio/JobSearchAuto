// Des offres lues à la liste du jour : notes, choix, raisons, et ce qui manque. Aucune IA : se refait à volonté.
const { simple } = require('./texte');
const { calculer, choisir } = require('./calcul');

function classement({ lues, ecartees = [], misesDeCote = [], aOuvrir = [], trous = [], comptes = {} }, fiches) {
  const { choix, reglages, libelles } = fiches;
  const sorties = ecartees.slice();
  const mises = misesDeCote.slice();
  const notees = [], illisibles = [];
  for (const { offre, releve } of lues) {
    if (!releve) illisibles.push(offre);
    else if (releve.piege) mises.push({ ...offre, raison: 'l\'annonce s\'adresse à une IA' });
    else if (releve.refus.length) sorties.push({ ...offre, filtre: 'lecture', raison: releve.refus.join(' ; ') });
    else notees.push({ offre, releve, ...calculer(releve, offre, fiches) });
  }
  const { retenues, ambitieuses } = choisir(notees, reglages);
  if (reglages.ambitieuses === 'non') {
    sorties.push(...ambitieuses.map((n) => ({ ...n.offre, filtre: 'ambition', raison: `ambitieuse : ${n.ambitieuse} (${n.calcul.chances.map((l) => `${l.critere} ${l.constat}`).join(', ')})` })));
  }
  const vue = (n) => presenter(n, libelles);
  return {
    retenues: retenues.map(vue), ambitieuses: reglages.ambitieuses === 'non' ? [] : ambitieuses.map(vue),
    aOuvrir, illisibles, misesDeCote: mises, ecartees: sorties,
    nonRetenues: notees.filter((n) => !retenues.includes(n) && !ambitieuses.includes(n)).sort((a, b) => b.note - a.note).map(vue),
    manque: expliquerManque(retenues.length, sorties, choix, reglages.objectif, comptes.uniques, trous),
  };
}

function presenter({ offre, releve, note, envie, chances, calcul, muette, accord, ambitieuse }, libelles) {
  const codes = [...new Set([...releve.missions.map(([, c]) => c).filter((c) => /^[MV]/.test(c)).sort(), releve.secteur])].filter(Boolean);
  return {
    ...offre, note, envie, chances, etiquettes: [accord === 'découverte' && 'découverte', ambitieuse && 'ambitieux'].filter(Boolean),
    ambition: ambitieuse || '',
    repond: codes.map((c) => libelles[c]),
    manques: releve.exigences.filter(([, genre, tenue]) => genre === 'E' && tenue === 'non').map(([t]) => t),
    verifier: [...offre.verifier, ...releve.verifier, ...(muette ? ['l\'annonce n\'exige rien de précis : chances comptées à moitié'] : [])],
    calcul, missions: releve.missions, exigences: releve.exigences,
  };
}

const NOMS = { lieu: 'le lieu', contrat: 'le contrat', langue: 'la langue', diplome: 'le diplôme', duree: 'la durée', debut: 'le début', visa: 'le droit de travailler', close: 'la date limite',
  entreprise: 'l\'entreprise ou le secteur', lecture: 'un de tes refus, lu dans l\'annonce', poste: 'l\'absence de poste précis', ambition: 'l\'ambition' };

// Pas assez d'offres : dire ce qui a bloqué, plutôt que remplir.
function expliquerManque(trouvees, ecartees, choix, objectif, vues, trous) {
  if (trouvees >= objectif) return [];
  const mots = choix.intitules.map((i) => simple(i).split(/\W+/));
  const duMetier = (o) => mots.some((m) => m.every((x) => simple(o.titre).includes(x)));
  const bonnes = ecartees.filter(duMetier);
  // Une offre dans un autre pays ne dit rien de la ville à élargir.
  const groupes = grouper(bonnes.filter((o) => o.filtre !== 'pays'), (o) => o.filtre);
  const motif = (o) => o.raison.split(' (« ')[0].split(' : ').pop().slice(0, 60);
  const dire = ([filtre, liste]) => `${liste.length} pour ${NOMS[filtre] || filtre} (${grouper(liste, motif).slice(0, 3).map(([v]) => v).join(', ')})`;
  return [
    `${trouvees} offre(s) sur ${objectif} : les autres ne correspondent pas, elles ne sont pas ajoutées.`,
    groupes.length ? `Au bon intitulé mais écartées : ${groupes.slice(0, 3).map(dire).join(' ; ')}. Le plus utile à élargir : ${NOMS[groupes[0][0]] || groupes[0][0]}.`
      : bonnes.length ? `Au bon intitulé mais dans un autre pays : ${bonnes.length}. Le plus utile : ajouter des intitulés ou des entreprises.`
      : `Aucun des ${vues} titres vus ne porte un intitulé recherché : ajouter des intitulés ou des entreprises.`,
    ...trous,
  ];
}

const grouper = (liste, cle) => Object.entries(Object.groupBy(liste, cle)).sort((a, b) => b[1].length - a[1].length);

module.exports = { classement, expliquerManque };
