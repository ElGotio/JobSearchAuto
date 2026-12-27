// Lit cv.md et numérote chaque fait : E1.2 est le deuxième point de la première expérience.
const { lireFiche } = require('./fiches');
const { simple } = require('./texte');
const { existe, joindre, lire } = require('./systeme');

const enBloc = (titre, id) => {
  const [poste, entreprise = '', lieu = '', dates = ''] = titre.split('|').map((x) => x.trim());
  return { id, poste, entreprise, lieu, dates, points: [] };
};

// tirets : une ligne « - Master, école, année » sans « ### » au-dessus est un bloc à elle seule (formation).
function blocs(section, lettre, { tirets = false } = {}) {
  const liste = [];
  let ouvert = null;
  for (const ligne of section?.lignes || []) {
    const titre = ligne.match(/^###\s+(.+)/)?.[1];
    const point = ligne.match(/^-\s+(.+)/)?.[1].trim();
    const id = `${lettre}${liste.length + 1}`;
    if (titre) liste.push(ouvert = enBloc(titre, id));
    else if (point && ouvert) ouvert.points.push({ id: `${ouvert.id}.${ouvert.points.length + 1}`, texte: point });
    else if (point && tirets) liste.push(enBloc(point, id));
  }
  return liste;
}

function lireCv(texte) {
  const s = lireFiche(texte);
  return {
    titre: (s.titre?.lignes[0] || '').trim(),
    experiences: blocs(s.experiences, 'E'), projets: blocs(s.projets, 'P'), formation: blocs(s.formation, 'F', { tirets: true }),
    competences: (s.competences?.liste || []).map((t, i) => ({ id: `C${i + 1}`, texte: t })),
    langues: s.langues?.liste || [],
  };
}

const enTexte = (cv) => [
  cv.titre,
  ...[...cv.experiences, ...cv.projets, ...cv.formation].flatMap((b) => [
    [`${b.id} ${b.poste}`, b.entreprise, b.lieu, b.dates].filter(Boolean).join(', '), ...b.points.map((p) => `  ${p.id} ${p.texte}`)]),
  ...cv.competences.map((c) => `${c.id} ${c.texte}`), `Langues : ${cv.langues.join(' ; ')}`,
].join('\n');

// Les lignes que lireCv laisse de côté : elles manqueraient au CV sans que personne ne le voie.
const RUBRIQUES = ['titre', 'experiences', 'projets', 'formation', 'competences', 'langues'];
const ECRIRE = {
  titre: 'une seule ligne', experiences: '« ### Poste | Entreprise | Ville | dates », puis une ligne « - » par fait',
  formation: '« - Diplôme, école, année »', competences: 'une ligne « - » par groupe', langues: 'une ligne « - » par langue',
};
ECRIRE.projets = ECRIRE.experiences;

function nonComprises(texte) {
  const dites = [], vues = new Set();
  let rubrique = '', bloc = false, remplie = false;
  const dire = (ligne, ou, quoi) => dites.push(`${ou ? `${ou}, ` : ''}« ${ligne.trim()} » : ${quoi}`);
  for (const ligne of texte.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    if (!/[\p{L}\d]/u.test(ligne) || /^#\s/.test(ligne)) continue;
    const titre = ligne.match(/^##\s+(.+)/)?.[1];
    if (titre) {
      rubrique = simple(titre);
      bloc = remplie = false;
      if (!RUBRIQUES.includes(rubrique)) dire(ligne, '', 'rubrique inconnue, ses lignes ne seront pas dans le CV');
      else if (vues.has(rubrique)) dire(ligne, '', 'rubrique écrite deux fois, seule la dernière compte');
      vues.add(rubrique);
      continue;
    }
    if (rubrique && !RUBRIQUES.includes(rubrique)) continue; // déjà dit, au titre
    const point = /^-\s+./.test(ligne), sousTitre = /^###\s+./.test(ligne);
    const comprise = {
      '': false, titre: !remplie, competences: point, langues: point,
      experiences: sousTitre || point && bloc, projets: sousTitre || point && bloc, formation: sousTitre || point,
    }[rubrique];
    bloc ||= sousTitre;
    remplie = true;
    if (!comprise) dire(ligne, rubrique, `ligne non comprise, absente du CV${ECRIRE[rubrique] ? `. À écrire : ${ECRIRE[rubrique]}` : ', à ranger sous une rubrique « ## »'}`);
    else if (sousTitre && ligne.split('|').length > 4) dire(ligne, rubrique, 'plus de quatre parties, la fin est absente du CV');
  }
  return dites;
}

const alertesCv = (dossier, fichiers = ['cv.md', 'cv.en.md']) => fichiers.filter((f) => existe(joindre(dossier, f)))
  .flatMap((f) => nonComprises(lire(joindre(dossier, f))).map((a) => `${f} : ${a}`));

module.exports = { lireCv, enTexte, alertesCv };
