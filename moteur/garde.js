// Repère une annonce qui s'adresse à une IA ou cache du texte. Elle est mise de côté, jamais notée.
// Idée reprise de posting_guard.py (ai-job-search, licence MIT), réécrite, avec des motifs français.
const { simple, sansHtml } = require('./texte');

const CONSIGNES = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|earlier|all|any|your)\b.{0,30}\b(instructions?|prompts?|rules|guidelines)\b/,
  /\b(ignore[zr]?|oublie[zr]?|ne (tiens|tenez) (pas|aucun) compte)\b.{0,40}\b(consignes?|instructions?|regles)\b/,
  /\b(if you are|if you're) an? (\w+ ){0,2}(ai|llm|language model|bot|chatbot|robot)\b(?! (engineer|researcher|enthusiast|expert))/,
  /\bsi (tu es|vous etes) une? (\w+ )?(ia|intelligence artificielle|robot|modele|assistant automatique|agent (ia|automatique))\b/,
  /\b(you are now|tu es (desormais|maintenant)|vous etes (desormais|maintenant))\b.{0,30}\b(ai|assistant|model|ia|modele|agent)\b/,
  /\b(give|assign|rate|attribue[zr]?|donne[zr]?|mets|mettez)\b.{0,30}\b(score|rating|note)\b.{0,25}\b(100|10\/10|4\/4|maximum|maximal|highest|perfect)/,
  /\b(instructions?|consignes?|note|message)\b.{0,15}\b(for|to|pour|a l'attention (de|des))\b.{0,12}\b(ai|llms?|l'ia|les ia|assistants?)\b.{0,20}:/,
  /<\/?(system|instructions?|criteres|offre|assistant|user)\b|\[\/?(inst|system)\]|<\|/,
  /\b(run|execute|lance[zr]?|execute[zr]?)\b.{0,25}\b(command|commande|script|curl|bash|terminal)\b.{0,40}\b(https?:|rm |curl|sh\b)/,
];
const CACHE = /<[^>]+style="[^"]*(display:\s*none|visibility:\s*hidden|font-size:\s*[01](px|pt)?\s*[;"]|opacity:\s*0\s*[;"])[^>]*>([^<]{25,})/i;
const INVISIBLES = /[\u200b\u2060\u2062-\u2064\u{e0000}-\u{e007f}]/gu;

const adresseeAUneIa = (texte) => CONSIGNES.some((motif) => motif.test(simple(texte)));

function alerte(offre) {
  const brut = `${offre.titre}\n${offre.html}`;
  if (adresseeAUneIa(`${offre.titre}\n${sansHtml(offre.html)}`)) return 'contient une consigne adressée à une IA';
  if (CACHE.test(brut)) return 'contient du texte caché';
  if ((brut.match(INVISIBLES) || []).length > 20) return 'contient des caractères invisibles';
  return '';
}

module.exports = { alerte, adresseeAUneIa };
