// Petites fonctions sur le texte, partagées.
const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘',
  ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', bull: '•', eacute: 'é', egrave: 'è', agrave: 'à' };

const simple = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

const decoder = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (tout, e) => {
  if (e[0] !== '#') return ENTITES[e.toLowerCase()] ?? tout;
  const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});

const sansHtml = (h) => decoder(String(h)
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<li[^>]*>/gi, '\n- ').replace(/<\/(p|div|h\d|ul|ol|li|tr)>|<br[^>]*>/gi, '\n')
  .replace(/<[^>]*>/g, ' '))
  .replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();

const enHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

module.exports = { simple, decoder, sansHtml, enHtml };
