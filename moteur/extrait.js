// Garde d'une annonce ce qui sert à juger : missions et exigences, sans avantages ni procédure.
const { simple } = require('./texte');

const BRUIT = /\b(avantages?|benefits?|perks|we offer|what'?s in it for you|on t'offre|notre offre|our offer|nous (vous )?offrons|pourquoi nous rejoindre|why join|process(us)?|recrutement|recruitment|hiring|interview|entretiens?|diversit|equal opportunit|inclusion|privacy|confidentialite|data protection|qui sommes[- ]nous|about (us|the company)|a propos de nous|our values|nos valeurs|accommodation|legal|disclaimer)\b/;

const estTitre = (ligne) => ligne.length < 70 && !/^- |[.;,]$/.test(ligne);

function extrait(texte, max) {
  let garder = true;
  const lignes = texte.split('\n').filter((ligne) => {
    if (estTitre(ligne)) garder = !BRUIT.test(simple(ligne));
    return garder;
  });
  const utile = lignes.join('\n');
  // Un découpage qui enlève presque tout s'est trompé : on revient au texte entier.
  const choisi = utile.length > 800 ? utile : texte;
  return choisi.length > max ? `${choisi.slice(0, max)}\n[suite non transmise]` : choisi;
}

// Une phrase ou une puce par ligne, pour que Claude réponde par numéros.
const lignes = (texte, max) => extrait(texte, max).split('\n')
  .flatMap((l) => (l.length > 200 && !l.startsWith('- ') ? l.split(/(?<=[a-zà-ü)]{2}[.;!?])\s+/) : [l.replace(/^- /, '')])).filter(Boolean);

module.exports = { extrait, lignes };
