// Vérifie ce que Claude a écrit contre le CV et l'annonce. Rend la liste des erreurs, à corriger ou à montrer.
const { simple } = require('./texte');
const { enTexte } = require('./cv');
const LANGUES = require('../donnees/langues.json');

const LETTRE = { min: 160, max: 240 }; // la consigne vise 170 à 230 : dix mots d'écart ne valent pas une réécriture
const mots = (t) => simple(t).match(/[a-z0-9+#]+(?:'(?=[a-z]))?/g) || [];
const racine = (m) => m.slice(0, 5);

function nombres(texte, langue) {
  let t = simple(texte).replace(/(\d)[ .,](?=\d{3}\b)/g, '$1');
  LANGUES[langue].nombres.forEach((mot, i) => { t = t.replace(new RegExp(`\\b${mot}\\b`, 'g'), String(i + 2)); });
  return t.match(/\d+(?:[.,]\d+)?/g) || [];
}

// Noms propres, sigles et outils : majuscule ailleurs qu'en début de phrase, ou dans le mot.
function noms(texte) {
  const debuts = texte.replace(/(^|[.!?:]\s+|\n)(\p{Lu})(?=[\p{Ll}'’])/gu, (_, a, b) => a + b.toLowerCase());
  return (debuts.match(/(?<![\p{L}\d])[\p{L}\d]*\p{Lu}[\p{L}\d+#]*/gu) || []).filter((m) => m !== 'I' && m.length > 1);
}

function phrasesRecopiees(texte, annonce) {
  const source = ` ${mots(annonce).join(' ')} `;
  const m = mots(texte);
  for (let i = 0; i + 8 <= m.length; i++) if (source.includes(` ${m.slice(i, i + 8).join(' ')} `)) return m.slice(i, i + 8).join(' ');
  return '';
}

function controler(r, { cv, annonce, complement = '', langue }) {
  const erreurs = [];
  const faits = Object.fromEntries([...cv.experiences, ...cv.projets, ...cv.formation]
    .flatMap((b) => [[b.id, `${b.poste} ${b.entreprise} ${b.lieu} ${b.dates}`], ...b.points.map((p) => [p.id, p.texte])])
    .concat(cv.competences.map((c) => [c.id, c.texte])));
  const toutCv = enTexte(cv);

  const verifier = (ou, texte, source, sourceNoms = source) => {
    const permis = new Set(nombres(source, langue));
    for (const n of nombres(texte, langue)) if (!permis.has(n)) erreurs.push(`${ou} : le nombre ${n} n'est pas dans la source.`);
    // Mot entier : « Tableau » (le logiciel) n'est pas dans « tableaux de bord ».
    const connus = new Set(simple(sourceNoms).match(/[a-z0-9+#]+/g));
    for (const n of noms(texte)) if (!connus.has(simple(n))) erreurs.push(`${ou} : « ${n} » n'est pas dans la source.`);
    if (/https?:|www\.|@|\d{2}([ .]\d{2}){3}/.test(texte)) erreurs.push(`${ou} : adresse ou numéro interdit.`);
    if (/[—–]/.test(texte)) erreurs.push(`${ou} : tiret long interdit.`);
    const t = simple(texte);
    for (const i of LANGUES[langue].interdits) if (new RegExp(`\\b${simple(i)}`).test(t)) erreurs.push(`${ou} : « ${i} » est interdit.`);
  };

  if (typeof r?.accroche !== 'string' || !Array.isArray(r.experiences) || !Array.isArray(r.lettre)) return ['Réponse incomplète.'];
  verifier('accroche', r.accroche, toutCv);
  for (const [partie, origine] of [['experiences', cv.experiences], ['projets', cv.projets]]) {
    for (const bloc of r[partie] || []) {
      if (!origine.some((b) => b.id === bloc.id)) { erreurs.push(`${bloc.id} n'existe pas dans le CV.`); continue; }
      for (const p of bloc.points || []) {
        if (!faits[p.de] || !p.de.startsWith(`${bloc.id}.`)) { erreurs.push(`${p.de} ne correspond pas à ${bloc.id}.`); continue; }
        verifier(p.de, p.texte, faits[p.de], toutCv);
        const base = new Set(mots(faits[p.de]).map(racine));
        const pleins = mots(p.texte).filter((m) => m.length > 3);
        if (pleins.filter((m) => base.has(racine(m))).length < pleins.length * 0.5) erreurs.push(`${p.de} : trop éloigné du fait d'origine.`);
      }
    }
  }
  for (const b of cv.experiences) if (!r.experiences.some((x) => x.id === b.id && x.points?.length)) erreurs.push(`${b.id} manque dans le CV.`);
  for (const c of r.competences || []) if (!cv.competences.some((x) => x.id === c)) erreurs.push(`${c} n'existe pas dans les compétences.`);

  const lettre = r.lettre.join('\n');
  verifier('objet', r.objet || '', `${annonce}\n${complement}`);
  verifier('lettre', lettre, `${toutCv}\n${annonce}\n${complement}`);
  const taille = lettre.split(/\s+/).length;
  if (taille < LETTRE.min || taille > LETTRE.max) erreurs.push(`lettre : ${taille} mots, il en faut 170 à 230.`);
  const copie = phrasesRecopiees(lettre, annonce);
  if (copie) erreurs.push(`lettre : recopie l'annonce (« ${copie} »).`);

  const texteAnnonce = mots(annonce).join(' ');
  const solides = (r.liens || []).filter((l) => faits[l.cv] && mots(l.annonce).length >= 2 && texteAnnonce.includes(mots(l.annonce).join(' ')));
  if (new Set(solides.map((l) => l.annonce)).size < 3) erreurs.push('liens : il en faut trois, avec des mots exacts de l\'annonce et un numéro du CV.');
  return erreurs;
}

module.exports = { controler, nombres, noms };
