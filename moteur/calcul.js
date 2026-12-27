// De ce qui est relevé dans une offre à ses deux notes : Envie (ce que la personne veut) et Chances (ce qui est exigé).
// Aucune IA ici : changer un réglage recalcule tout sans rien redemander. Chaque nombre vient d'une réponse
// de la personne ou d'un comptage dans l'annonce, et se refait à la main. Barème : donnees/poids.json.
const { simple } = require('./texte');
const { fiche, memeEntreprise } = require('./cibler');
const P = require('../donnees/poids.json');

const TENUE = { oui: 1, partie: P.enPartie, non: 0 };
const deux = (n) => Math.round(n * 100) / 100;
const voulue = ([, code]) => /^[MV]/.test(code);
const partVoulue = (missions) => (missions.length ? missions.filter(voulue).length / missions.length : 0);
const surCent = (lignes) => {
  const parts = lignes.reduce((s, l) => s + l.sur, 0);
  return parts ? Math.round((lignes.reduce((s, l) => s + l.points, 0) / parts) * 100) : null;
};

// Chaque critère rend [constat, part de 0 à 1], ou null si la personne n'a rien demandé ou si rien n'est connu.
const CRITERES = {
  missions: ({ missions }) => [`${missions.filter(voulue).length} voulues sur ${missions.length}`, partVoulue(missions)],
  secteur: ({ secteur }, _, choix) => {
    if (!choix.secteurs.length) return null;
    const rang = Number(secteur.slice(1));
    return rang ? [`choix n° ${rang}`, (P.secteurSurTrois[rang - 1] || 0) / 3] : ['hors des secteurs voulus', 0];
  },
  entreprise: (_, nom, choix) => {
    if (choix.reve.some((r) => memeEntreprise(r, nom))) return ['entreprise de rêve', 1];
    const type = simple(fiche(nom)?.type || '');
    if (!choix.types.length || !type) return null;
    return choix.types.includes(type) ? [`type voulu : ${type}`, 1] : [`autre type : ${type}`, 0];
  },
};

function envie(releve, entreprise, choix) {
  return choix.ordre.flatMap((critere, rang) => {
    const lu = CRITERES[critere](releve, entreprise, choix);
    return lu ? [{ critere, constat: lu[0], sur: P.partsParRang[rang], points: deux(lu[1] * P.partsParRang[rang]) }] : [];
  });
}

function chances({ exigences, annees }, mesAnnees) {
  const compter = (critere, genre, valeur) => {
    const liste = exigences.filter((e) => e[1] === genre);
    const tenues = liste.reduce((s, e) => s + TENUE[e[2]], 0);
    return liste.length ? [{ critere, constat: `${String(tenues).replace('.', ',')} sur ${liste.length}`, sur: liste.length * valeur, points: tenues * valeur }] : [];
  };
  const manque = Math.max(0, (annees || 0) - mesAnnees);
  const part = !manque ? 1 : manque <= P.anneesManquantesMax ? P.enPartie : 0;
  return [
    ...compter('exigences essentielles', 'E', P.chances.essentielle),
    ...compter('exigences souhaitées', 'S', P.chances.souhaitee),
    ...(annees ? [{ critere: 'expérience', constat: `${annees > 1 ? `${annees} ans demandés` : '1 an demandé'}, ${mesAnnees} au profil`, sur: P.chances.experience, points: part * P.chances.experience }] : []),
  ];
}

// Poste de responsable d'après son titre. « Project manager » est un nom de métier, pas un niveau ; un stage auprès d'un directeur non plus.
const METIERS_EN_MANAGER = /\b(projects?|products?|programs?|programmes?|accounts?|community) managers?\b/g;
const RESPONSABLE = /\b(senior|sr|lead(?! gen)|leader|head(?! office)|director|directeur|directrice|manager|responsable)\b/;
const PAS_RESPONSABLE = /\b(assistante?|adjointe?|junior|stages?|stagiaire|intern|internship|alternan\w*|apprenti\w*)\b/;
const deResponsable = (titre) => {
  const t = simple(titre).replace(METIERS_EN_MANAGER, '');
  return RESPONSABLE.test(t) && !PAS_RESPONSABLE.test(t);
};

// Pourquoi l'offre est ambitieuse, '' sinon. Étiquette seulement : la note n'en dépend pas.
function ambition({ annees }, titre, surChances, mesAnnees) {
  if ((annees || 0) - mesAnnees > P.anneesManquantesMax) return `${annees} ans demandés`;
  if (surChances < P.ambitieuxSous) return `chances sous ${P.ambitieuxSous}`;
  return !annees && mesAnnees < P.debutantSous && deResponsable(titre) ? 'poste de responsable, durée non écrite' : '';
}

// 'oui', 'découverte' ou 'non' : le métier est exigé, rien ne le rattrape.
function metierAccepte(missions, ouverture) {
  const part = partVoulue(missions);
  if (part > P.metierExige.seul || (ouverture === 'voisins' && part >= P.metierExige.voisins)) return 'oui';
  return ouverture === 'surprises' && part >= P.metierExige.surprises ? 'découverte' : 'non';
}

function calculer(releve, offre, { choix, reglages }) {
  const calcul = { envie: envie(releve, offre.entreprise, choix), chances: chances(releve, choix.annees) };
  const surEnvie = surCent(calcul.envie);
  const surChances = surCent(calcul.chances) ?? P.sansExigence;
  const [e, c] = reglages.repartition.split('/').map(Number);
  return {
    note: Math.round((surEnvie * e + surChances * c) / 100), envie: surEnvie, chances: surChances, calcul,
    muette: !calcul.chances.length, accord: metierAccepte(releve.missions, choix.ouverture),
    ambitieuse: ambition(releve, offre.titre, surChances, choix.annees),
  };
}

// Les meilleures d'abord. Au coude-à-coude, la plus urgente ou la plus récente ; une date inconnue ne change rien.
function classer(notees) {
  const pressante = ({ offre }) => (offre.limite ? Infinity : Date.parse(offre.publie));
  const reste = [...notees].sort((a, b) => b.note - a.note);
  const classees = [];
  while (reste.length) {
    let choisie = reste[0];
    for (const n of reste) {
      if (reste[0].note - n.note >= P.coudeACoude) break;
      if (pressante(n) > pressante(choisie)) choisie = n;
    }
    classees.push(...reste.splice(reste.indexOf(choisie), 1));
  }
  return classees;
}

// La liste du jour. Une découverte au plus sur cinq, seulement s'il reste de la place.
// Les ambitieuses suivent le réglage de la personne : 'oui', 'quelques-unes' (une place sur cinq) ou 'non'.
function choisir(notees, { objectif, noteMinimum, ambitieuses }) {
  const quota = Math.floor(objectif / 5);
  const bonnes = classer(notees.filter((n) => n.note >= noteMinimum && n.accord !== 'non'));
  const aPart = ambitieuses === 'oui' ? [] : bonnes.filter((n) => n.ambitieuse);
  const reservees = ambitieuses === 'quelques-unes' ? aPart.slice(0, quota) : [];
  const ordinaires = bonnes.filter((n) => !aPart.includes(n));
  const prises = new Set([...ordinaires.filter((n) => n.accord === 'oui').slice(0, objectif - reservees.length), ...reservees]);
  const decouvertes = ordinaires.filter((n) => n.accord === 'découverte').slice(0, Math.min(quota, objectif - prises.size));
  decouvertes.forEach((n) => prises.add(n));
  return { retenues: bonnes.filter((n) => prises.has(n)), ambitieuses: aPart.filter((n) => !prises.has(n)) };
}

module.exports = { calculer, metierAccepte, classer, choisir };
