// Filtres éliminatoires, sans IA : contrat, durée, début, lieu, langue, diplôme, visa.
// Chacun rend null (rien à dire), { ecarte } si l'annonce le dit clairement, { verifier } en cas de doute,
// ou { reserve } pour un simple souhait de l'annonce.
const { simple } = require('./texte');
const { secteurDe, memeEntreprise, fiche } = require('./cibler');
const { diplome } = require('./diplome');
const LIEUX = require('../donnees/lieux.json');

// --- Poste précis
const SPONTANEE = /\b(candidatures? spontanees?|unsolicited|spontaneous application|general application|initiativbewerbung|open application|on the lookout|talent (pool|community)|vivier|join our community)\b/;
const poste = (offre) => (SPONTANEE.test(simple(offre.titre)) ? { ecarte: 'candidature spontanée, aucun poste précis' } : null);

// --- Entreprises et secteurs refusés, quand l'entreprise est connue
function entreprise(offre, c) {
  if (c.exclues.some((x) => memeEntreprise(x, offre.entreprise))) return { ecarte: 'entreprise exclue' };
  const secteurs = fiche(offre.entreprise)?.secteurs || [];
  const refuse = c.secteursRefuses.find((s) => secteurs.includes(secteurDe(s)));
  return refuse && !c.reve.some((r) => memeEntreprise(r, offre.entreprise)) ? { ecarte: `secteur refusé : ${refuse}` } : null;
}

// --- Contrat
// Une borne de mot par mot-clé ; « KYC/CDD » n'est pas un contrat.
const TITRES = {
  stage: /\b(stages?|stagiaires?|interns?|internships?|praktik\w*)\b/,
  alternance: /\b(alternan\w+|apprenti\w*|apprentice\w*|contrat pro\w*|work[- ]study|werkstudent\w*)\b/,
  vie: /\b(v\.?i\.?e\.?|volontariat international)(?=\W|$)/,
  cdd: /(?<!\/)\b(cdd|fixed[- ]term|temporary|duree determinee|maternity cover|freelance)\b/,
  cdi: /\b(cdi|permanent|duree indeterminee)\b/,
};
const TEXTES = {
  stage: /\b(ce stage|stage (de|d'une duree|conventionne|de fin)|duree du stage|convention de stage|offre de stage|this internship|internship (duration|program|agreement|position)|\d+[- ]months? internship)\b/,
  alternance: /\b(en alternance|contrat d'apprentissage|contrat de professionnalisation|cette alternance)\b/,
};
// L'annonce s'adresse à un stagiaire. « Encadrer un stagiaire » ou « première expérience en tant que stagiaire » restent des emplois.
const POUR_STAGIAIRE = new RegExp([
  "^[([]stage[)\\]]", // « (Stage) Chef de projet », repris du titre en tête du texte
  "\\b(recherch|cherch|recrut)(e|ons)( \\w+ment)? (un|une|un[·./-]e|un\\(e\\)|un ?/ ?une|un ou une|notre) (futur\\S* )?stagiaire\\b",
  "\\b(le ou la|la ou le|le ?/ ?la|la ?/ ?le|le[·.]la|le|la) stagiaire (\\w+ )?\\w*ra\\b",
  "(^|[.!?:] )(- )?en tant que stagiaire\\b[^.\\n]{0,60}, ?(tu|vous)\\b",
  "\\b(looking for|seeking|hiring) (an?|our next) ([\\w-]+ ){0,4}intern\\b",
  "(^|[.!?:] )(- )?as (an?|our) ([\\w-]+ ){0,4}intern\\b[^.\\n]{0,60}, ?you\\b",
].join('|'), 'm');
// « Durée : 6 mois », seule sur sa ligne : un contrat à durée limitée, sans dire lequel.
const DUREE_LIMITEE = /^(- )?duree( du contrat| de la mission)? ?: ?(de )?\d{1,2}( ?(a|-|–|ou) ?\d{1,2})? mois\b/m;

function contratsDe(offre) {
  const titre = simple(offre.titre);
  const dits = Object.keys(TITRES).filter((t) => TITRES[t].test(titre));
  const champ = offre.contrats || [];
  if (dits.length === 1 && dits[0] === 'cdd' && champ.includes('cdi')) return { types: ['cdd', 'cdi'], sur: false };
  if (dits.length) return { types: dits, sur: true };
  if (champ.length) return { types: champ, sur: champ.length === 1 };
  if (POUR_STAGIAIRE.test(offre.plat)) return { types: ['stage', ...(TEXTES.alternance.test(offre.plat) ? ['alternance'] : [])], sur: true };
  const lus = Object.keys(TEXTES).filter((t) => TEXTES[t].test(offre.plat));
  if (lus.length) return { types: lus, sur: false };
  if (DUREE_LIMITEE.test(offre.plat)) return { types: ['cdd', 'stage', 'alternance'], sur: false };
  return { types: ['cdi'], sur: offre.texte.length > 200 }; // une annonce lue qui ne dit rien est un emploi ordinaire
}

function contrat(offre, c) {
  const { types, sur } = contratsDe(offre);
  const convient = types.some((t) => c.contrats.includes(t));
  if (sur) return convient ? null : { ecarte: `contrat : ${types.join(' ou ')}` };
  return convient || !offre.contrats?.length ? { verifier: 'type de contrat à confirmer' } : { ecarte: `contrat : ${types.join(' ou ')}` };
}

// --- Lieu
const index = (table) => Object.entries(table).map(([nom, mots]) => [nom, motEntier(mots)]);
const motEntier = (mots) => new RegExp(`(?<![a-z])(${mots.map((m) => m.replace(/\./g, '\\.').replace(/[-' ]+/g, '[-\' ]')).join('|')})(?![a-z])`);
const PAYS = index(LIEUX.pays);
// « Palo Alto, CA » n'est pas au Canada : ces codes sont aussi des États américains.
const ETATS_USA = new Set('AL AK AR AZ CA CO CT DC DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY'.split(' '));
const VILLES = index(LIEUX.villes);
const trouver = (table, texte) => table.find(([, motif]) => motif.test(texte))?.[0];

function parCode(lieu) {
  if (LIEUX.codes[simple(lieu)]) return LIEUX.codes[simple(lieu)];
  const sigles = lieu.split(/[^A-Za-z]+/).filter((m) => /^[A-Z]{2,3}$/.test(m));
  const sur = sigles.find((m) => !ETATS_USA.has(m) && LIEUX.codes[m.toLowerCase()]);
  return sur ? LIEUX.codes[sur.toLowerCase()] : sigles.some((m) => ETATS_USA.has(m)) && 'États-Unis';
}

// Les villes suivies de la région écrite dans le lieu ; undefined si aucune région n'est écrite.
const villesDeRegion = (lieu) => Object.entries(LIEUX.regions).find(([region]) => simple(lieu).replace(/-/g, ' ').includes(region.replace(/-/g, ' ')))?.[1];

function situer(lieu, paysDeclare) {
  const texte = simple(lieu || '');
  const ville = trouver(VILLES, texte);
  const pays = trouver(PAYS, texte) || (villesDeRegion(texte) ? 'France' : parCode(lieu || ''));
  const declare = LIEUX.codes[simple(paysDeclare || '')] || trouver(PAYS, simple(paysDeclare || ''));
  return { ville, pays: ville && ville !== 'Paris' ? 'France' : pays || (ville ? 'France' : declare), connu: Boolean(ville || pays || declare) };
}

function lieu(offre, c) {
  const vouluPays = c.pays.map((p) => situer(p).pays || p);
  const vouluVilles = c.lieux.flatMap((l) => trouver(VILLES, simple(l)) || [l, ...villesDeRegion(l) || []]);
  const lieux = offre.lieux.filter(Boolean);
  if (!lieux.length) return { verifier: 'lieu non indiqué' };
  let doute = null;
  for (const l of lieux) {
    const { ville, pays, connu } = situer(l, offre.pays);
    // « Patras, Greece » et « Remote » : le mot « Remote » seul n'ouvre pas d'autre pays.
    if (!connu && lieux.length > 1 && /^(remote|hybrid|teletravail)$/.test(simple(l))) continue;
    if (!connu) { doute = `lieu à vérifier : ${l}`; continue; }
    if (vouluPays.length && !vouluPays.includes(pays)) continue;
    if (!vouluVilles.length || vouluVilles.includes(ville) || c.lieux.some((v) => simple(l).includes(simple(v)))) {
      offre.lieux = [l, ...lieux.filter((x) => x !== l)]; // le lieu voulu s'affiche en premier
      return null;
    }
    if (c.distance && (offre.teletravail || /remote|teletravail/.test(simple(l)))) doute = 'télétravail : zone à vérifier';
    else if (!ville && !villesDeRegion(l)?.every((v) => !vouluVilles.includes(v))) doute = `ville à vérifier : ${l}`;
  }
  // Sans texte d'annonce, rien ne lèvera le doute sur la ville.
  if (doute && offre.texte) return { verifier: doute };
  return { ecarte: `lieu : ${lieux.slice(0, 2).join(', ')}`, filtre: aLEtranger(lieux, offre.pays, c) ? 'pays' : 'lieu' };
}

// Vrai si tous les lieux connus sont hors des pays voulus : élargir la ville n'y changerait rien.
function aLEtranger(lieux, paysDeclare, c) {
  const voulus = (c.pays.length ? c.pays : c.lieux).map((p) => situer(p).pays || (c.pays.length ? p : null));
  if (!voulus.length || voulus.includes(null)) return false;
  const pays = lieux.map((l) => situer(l, paysDeclare)).filter((l) => l.connu).map((l) => l.pays);
  return pays.length > 0 && pays.every((p) => p && !voulus.includes(p));
}

// --- Durée, en mois
function duree(offre, c) {
  const voulu = (c.duree.match(/\d+/g) || []).map(Number);
  if (!voulu.length) return null;
  const [min, max] = [voulu[0], voulu[voulu.length - 1]];
  const texte = `${simple(offre.titre)}\n${offre.plat}`;
  const motif = /(\d{1,2})\s*(?:(?:a|-|to|–|ou|or|\/)\s*(\d{1,2}))?\s*-?\s*(?:mois|months?)\b/g;
  for (const m of texte.matchAll(motif)) {
    const avant = texte.slice(Math.max(0, m.index - 45), m.index);
    const apres = texte.slice(m.index + m[0].length, m.index + m[0].length + 30);
    if (/experience|first|premiers|essai|preavis|every|tous les|last|derniers|minimum d'exp/.test(avant.slice(-22) + apres)) continue;
    if (!/duree|duration|stage|intern|alternan|contrat|contract|periode de/.test(avant + apres)) continue;
    const [de, a] = [Number(m[1]), Number(m[2] || m[1])];
    if (a >= min && de <= max) return null;
    return /minimum|min\b|au moins|at least/.test(avant + apres) && de <= max ? null : { ecarte: `durée : ${m[0].trim()}` };
  }
  return null;
}

// --- Début
const MOIS = [['janvier', 'january', 'jan'], ['fevrier', 'february', 'feb'], ['mars', 'march'], ['avril', 'april'],
  ['mai', 'may'], ['juin', 'june'], ['juillet', 'july'], ['aout', 'august'], ['septembre', 'september', 'sept'],
  ['octobre', 'october'], ['novembre', 'november'], ['decembre', 'december']];
const NOMS_MOIS = MOIS.flat().join('|');
const DATE = new RegExp(`\\b(${NOMS_MOIS})\\.?\\s*(?:\\/\\s*(?:${NOMS_MOIS})\\s*)?(20\\d\\d)\\b`, 'g');
const rang = (mois, annee) => Number(annee) * 12 + MOIS.findIndex((noms) => noms.includes(mois));

function debut(offre, c) {
  const voulu = [...simple(c.debut).matchAll(DATE)][0];
  if (!voulu) return null;
  const but = rang(voulu[1], voulu[2]);
  const titre = simple(offre.titre);
  const texte = `${titre}\n${offre.plat}`;
  for (const m of texte.matchAll(DATE)) {
    const avant = texte.slice(Math.max(0, m.index - 45), m.index);
    const dansTitre = m.index < titre.length;
    if (!dansTitre && !/partir d|debut|start|des |from|beginning|commenc|demarr|disponib|available/.test(avant)) continue;
    const ecart = rang(m[1], m[2]) - but;
    if (ecart <= -3) return { ecarte: `début : ${m[0]}` };
    if (ecart < 0 || ecart > 3) return { verifier: `début annoncé : ${m[0]}` };
    return null;
  }
  return null;
}

// --- Langues
const LANGUES = {
  francais: ['francais', 'french'], anglais: ['anglais', 'english'], allemand: ['allemand', 'german', 'deutsch'],
  espagnol: ['espagnol', 'spanish'], italien: ['italien', 'italian'], neerlandais: ['neerlandais', 'dutch'],
  portugais: ['portugais', 'portuguese'], polonais: ['polonais', 'polish'], suedois: ['suedois', 'swedish'],
  danois: ['danois', 'danish'], norvegien: ['norvegien', 'norwegian'], finnois: ['finnois', 'finnish'],
  turc: ['turc', 'turkish'], hebreu: ['hebreu', 'hebrew'], arabe: ['arabe', 'arabic'], japonais: ['japonais', 'japanese'],
  chinois: ['chinois', 'mandarin', 'chinese'], coreen: ['coreen', 'korean'], tcheque: ['tcheque', 'czech'],
};
const A_L_AISE = "comfortable|at ease|a l'aise|you (also )?(speak|write)|vous parlez|tu parles|communicat\\w+ in|speaker|parlant";
const PARLEE = "(written|spoken|oral\\w*|verbal\\w*) (and|&) (written|spoken|oral\\w*|verbal\\w*)|both spoken|both written|(a l'|l')?ecrit\\w* (et|comme) (a l'|l')?ora\\w*|(a l'|l')?ora\\w* (et|comme) (a l'|l')?ecrit\\w*|speaking(?! (market|region|countr|south|custom|client|team|world|area))|speaker";
// Une langue est demandée si la phrase l'exige, ou si elle dit qu'on la parle (« comfortable communicating in Spanish »).
const MOTIFS_LANGUES = Object.entries(LANGUES).map(([nom, mots]) => {
  const l = `\\b(${mots.join('|')})\\b`;
  return [nom, new RegExp(l), new RegExp(`\\b(${A_L_AISE})\\b.{0,40}${l}|${l}.{0,40}\\b(${PARLEE})\\b|\\b(${PARLEE})\\b.{0,20}${l}`)];
});
const EXIGE = /\b(courant|couramment|fluent|fluency|native|natif|native-level|bilingu\w*|maitris\w*|proficien\w*|c1|c2|required|exige\w*|indispensable|obligatoire|mandatory|must|fliessend)\b/;
const SOUPLE = /\b(plus|atout|bonus|nice to have|preferred|ideally|idealement|advantage\w*|apprecie\w*|or|ou|another|autre|asset|desirable|beneficial|not required)\b/;
const MOTS = {
  francais: /\b(nous|vous|les|des|pour|avec|dans)\b/g, anglais: /\b(the|and|you|with|our|for|will)\b/g,
  allemand: /\b(und|der|die|mit|wir|fur|dich)\b/g, neerlandais: /\b(het|een|van|voor|jij|wij|met)\b/g,
  espagnol: /\b(los|las|para|con|una|nuestro|equipo)\b/g, italien: /\b(che|per|con|della|nostro|sono)\b/g,
};

function langue(offre, c) {
  const connue = (l) => c.langues.some((x) => x.startsWith(l));
  const titre = simple(offre.titre);
  for (const phrase of `${titre} required\n${offre.plat}`.split(/[\n.;!?]+/)) {
    if (SOUPLE.test(phrase)) continue;
    const exige = EXIGE.test(phrase);
    const exigee = MOTIFS_LANGUES.find(([nom, motif, parlee]) => !connue(nom) && (exige ? motif : parlee).test(phrase));
    if (exigee) return { ecarte: `langue exigée : ${exigee[0]}` };
  }
  const scores = Object.entries(MOTS).map(([nom, motif]) => [nom, (offre.plat.match(motif) || []).length]).sort((a, b) => b[1] - a[1]);
  const ecrites = scores.filter(([, score]) => score > 15).map(([nom]) => nom);
  const acceptee = (l) => (c.annonces.length ? c.annonces.some((x) => x.startsWith(l)) : connue(l));
  return ecrites.length && !ecrites.some(acceptee) ? { ecarte: `annonce écrite en ${ecrites[0]}` } : null;
}

// --- Droit de travailler : jamais écarté, toujours signalé
const VISA = /\b(visa|work permit|work authori[sz]ation|authori[sz]ed to work|right to work|sponsorship|permis de travail|titre de sejour)\b/;

function visa(offre, c) {
  if (!VISA.test(offre.plat)) return null;
  const libres = c.sansVisa.flatMap((z) => LIEUX.zones[simple(z)] || [situer(z).pays || z]);
  const ailleurs = offre.lieux.map((l) => situer(l, offre.pays).pays).find((p) => p && !libres.includes(p));
  return ailleurs ? { verifier: `droit de travailler : ${ailleurs}` } : null;
}

const FILTRES = { poste, close, entreprise, lieu, contrat, duree, debut, langue, diplome, visa };

function filtrer(offre, criteres) {
  const verifier = offre.texte ? [] : ['détail à ouvrir : missions et diplôme non vérifiés'];
  const reserves = [];
  for (const [nom, filtre] of Object.entries(FILTRES)) {
    const avis = filtre(offre, criteres);
    if (avis?.ecarte) return { ecarte: avis.ecarte, filtre: avis.filtre || nom };
    if (avis?.verifier) verifier.push(avis.verifier);
    if (avis?.reserve) reserves.push(avis.reserve);
  }
  return { verifier, reserves };
}

// Date limite de candidature écrite dans l'annonce : dépassée, l'offre est close.
const LIMITE = /(?:date limite|deadline|apply by|applications? close|closing date)[^.\n]{0,40}?(?:(\d{1,2})(?:st|nd|rd|th|er)? )?([a-z]{3,9}) (?:(\d{1,2})(?:st|nd|rd|th)?,? )?(20\d\d)/;
function limite(offre) {
  const [, avant, mois, apres, annee] = offre.plat.match(LIMITE) || [];
  const m = MOIS.findIndex((noms) => noms.includes(mois));
  return m < 0 || !(avant || apres) ? null : new Date(Date.UTC(annee, m, avant || apres)).toISOString().slice(0, 10);
}
function close(offre) {
  offre.limite = limite(offre);
  return offre.limite && offre.limite < new Date().toISOString().slice(0, 10) ? { ecarte: `candidatures closes le ${offre.limite}` } : null;
}

module.exports = { filtrer, situer, FILTRES };
