// Diplôme demandé : niveau et domaine comparés à ceux de la personne. Un mauvais diplôme écarte, un souhait se signale.
const { simple } = require('./texte');
const DOMAINES = require('../donnees/domaines.json');

const entier = (motif) => new RegExp(`(?<![a-z])(?:${motif})(?![a-z])`);
const MOTS = Object.entries(DOMAINES.mots).map(([motif, domaines]) => [entier(motif), domaines]);
const TITRES = Object.entries(DOMAINES.titres).map(([motif, domaine]) => [entier(motif), domaine]);

// Ce qui annonce un diplôme : seul le texte autour compte, pas toute la phrase.
const DEMANDE = /\bbac\s*\+\s*\d|\b(diplomee?s?|titulaire d'un|formation (en|d'|de niveau|superieure|initiale|ingenieur|technique|universitaire|type)|de formation|ecoles? (d'|de |superieure)|etudes (en|de|superieures)|etudiante? en|cursus|(?<!(?:high|a|of|same|some|certain|varying) )degrees?(?! of)|master'?s?(?= (degree|in|en|\d|or|of|student))|bachelor'?s?|graduate[ds]? (from|in)|(studying|enrolled|pursuing)|b\.?sc|m\.?sc|ph\.?d)\b/g;
const NIVEAUX = [[8, /\b(phd|ph\.d|doctorat|doctorate)\b/], [5, /\b(master'?s?|msc|m\.sc|diplome d'ingenieur|ecoles? d'ingenieurs?|grande ecole)\b(?! data| plan)/], [3, /\b(bachelor'?s?|bsc|b\.sc|licence (pro|en)|undergraduate degree)\b/]];

const SOUHAIT = /\b(ideally|idealement|plus|preferred|preferably|preference|apprecie\w*|souhaite\w*|nice to have|atout|bonus|advantage\w*|desirable|valued|de preference|not required|other backgrounds|ou equivalente?|or (an )?equivalent|equivalent (\w+ ){0,3}experience|or (\w+ ){0,3}experience|ou (une )?experience)\b/;
const OUVERT = /\b(tous? domaines?|toutes? formations?|any (field|discipline|major|related)|all backgrounds)\b/;
// « Bachelor in X required, master's preferred » : le souhait porte sur le master seulement.
const SOUHAIT_ANNEXE = /[(,;.]?\s*(an? )?(mba|master'?s?|ph\.?d|advanced|higher)( degree)?( or [\w' ]{2,20})?( is| are)? (highly |strongly )?(a plus|preferred|advantageous|an advantage|a bonus|desirable)\)?/g;

// « Master (or equivalent) in Engineering » : l'équivalence porte sur le titre, le domaine reste exigé.
const EQUIVALENCE = /\(?\bor (an )?equivalent\)?(?= in\b)|\(?\bou equivalent\)?(?= en\b)/g;

function phrasesDe(offre) {
  return offre.texte.split(/\n|(?<=[a-zà-ü)]{3}[.;!?])\s+/).map((phrase) => {
    const p = simple(phrase).replace(SOUHAIT_ANNEXE, '').replace(EQUIVALENCE, '');
    const autour = [...p.matchAll(DEMANDE)].map((m) => p.slice(Math.max(0, m.index - 45), m.index + 150)).join(' | ');
    if (!autour) return null;
    return {
      phrase: phrase.replace(/^[-•·\s]+/, '').trim().slice(0, 200),
      ans: [...[...p.matchAll(/bac\s*\+\s*(\d)/g)].map((m) => Number(m[1])), ...NIVEAUX.filter(([, motif]) => motif.test(p)).map(([n]) => n)],
      domaines: new Set(OUVERT.test(autour) ? [] : MOTS.filter(([motif]) => motif.test(autour)).flatMap(([, d]) => d)),
      souhait: SOUHAIT.test(p),
    };
  }).filter(Boolean);
}

function diplome(offre, { diplome: obtenu, domaines }) {
  const mien = domaines.map(simple);
  const aMoi = (liste) => [...liste].some((d) => mien.includes(simple(d)));
  if (mien.length) {
    const reserve = TITRES.find(([motif]) => motif.test(simple(offre.titre)));
    if (reserve && !aMoi([reserve[1]])) return { ecarte: `diplôme : métier réservé, ${reserve[1]} (« ${offre.titre.trim()} »)` };
  }
  const phrases = phrasesDe(offre);

  const niveau = Number(obtenu.match(/\d/)?.[0]);
  const avecNiveau = phrases.filter((x) => x.ans.length);
  if (niveau && avecNiveau.length) {
    // La phrase la moins exigeante décide : « Bachelor's or Master's » demande une licence.
    const min = Math.min(...avecNiveau.flatMap((x) => x.ans));
    const { phrase } = avecNiveau.find((x) => x.ans.includes(min));
    if (min > niveau) return avecNiveau.some((x) => x.souhait) ? { reserve: `diplôme souhaité : « ${phrase} »` } : { ecarte: `diplôme : bac+${min} (« ${phrase} »)` };
  }

  const precises = phrases.filter((x) => x.domaines.size);
  if (!mien.length || !precises.length || precises.some((x) => aMoi(x.domaines))) return null;
  const exigee = precises.find((x) => !x.souhait);
  return exigee ? { ecarte: `diplôme : ${[...exigee.domaines].join(' ou ')} (« ${exigee.phrase} »)` } : { reserve: `diplôme souhaité : « ${precises[0].phrase} »` };
}

module.exports = { diplome };
