const copie = document.getElementById('copie');
let minuteur;
function dire(texte) {
  copie.textContent = texte;
  copie.hidden = false;
  clearTimeout(minuteur);
  minuteur = setTimeout(() => { copie.hidden = true; }, 6000);
}
async function copier(phrase) {
  try {
    await navigator.clipboard.writeText(phrase);
  } catch {
    const zone = document.body.appendChild(document.createElement('textarea'));
    zone.value = phrase;
    zone.select();
    const ok = document.execCommand('copy');
    zone.remove();
    if (!ok) return dire(`À écrire dans la conversation : ${phrase}`);
  }
  dire(`Copié : « ${phrase.length > 60 ? `${phrase.slice(0, 60)}…` : phrase} ». Colle-le dans la conversation.`);
}
document.addEventListener('click', (e) => {
  const bouton = e.target.closest('[data-phrase]');
  if (bouton) copier(bouton.dataset.phrase);
});

const envoyer = document.getElementById('reponses');
if (envoyer) {
  const reponses = () => [...document.querySelectorAll('[data-offre]')].flatMap((o) => {
    const choix = o.querySelector('input:checked');
    return choix ? [`${o.dataset.offre} ${choix.value}`] : [];
  });
  const total = document.querySelectorAll('[data-offre]').length;
  document.addEventListener('change', () => {
    const n = reponses().length;
    envoyer.disabled = !n;
    document.getElementById('reste').textContent = n < total ? `${n} sur ${total}` : 'Tout est répondu.';
  });
  envoyer.addEventListener('click', () => copier(`Mes réponses : ${reponses().join(', ')}`));
}
