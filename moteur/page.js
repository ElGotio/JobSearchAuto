// La page à regarder : les étapes du passage, les offres et leur calcul, les raisons des refus. Un fichier, sans réseau ni service.
// Une page posée sur le disque ne peut pas lancer l'outil : ses boutons copient la phrase à coller dans la conversation.
const crypto = require('crypto');
const { lire, lireJson, ecrire, existe, joindre } = require('./systeme');
const { simple, enHtml: h } = require('./texte');
const { charger } = require('./fiches');
const { nomPropre, PREPARES } = require('./dossier');
const { RAISONS } = require('./avis');
const SITES = require('./collecte').NOMS;

const DESSIN = joindre(__dirname, '..', 'modeles');
const EXEMPLES = 8;

const s = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const nombre = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
const enTeteDate = (jour) => new Date(`${jour}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase());
const lien = (url, texte, classe = '') => (/^https:\/\//.test(url || '') ? `<a class="${classe}" href="${h(url)}" target="_blank" rel="noopener noreferrer">${h(texte)}</a>` : '');
const copier = (phrase, texte, classe = 'second') => `<button type="button" class="${classe}" data-phrase="${h(phrase)}">${h(texte)}</button>`;
const refuser = (quoi) => `<details class="refus"><summary>Pas pour moi</summary><p>Pourquoi ? ${RAISONS.map((r) => copier(`${quoi} : non, ${r}`, r, 'mot')).join(' ')}</p></details>`;
const ou = (o) => [nomPropre(o.entreprise), o.lieu].filter(Boolean).map(h).join(', ');

function gabarit(titre, corps) {
  const script = lire(joindre(DESSIN, 'page.js'));
  const cle = crypto.createHash('sha256').update(script).digest('base64');
  return `<!doctype html>
<html lang="fr">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${cle}'; base-uri 'none'; form-action 'none'">
<title>${h(titre)}</title>
<style>${lire(joindre(DESSIN, 'page.css'))}</style>
<body>
<main>
<h1>${h(titre)}</h1>
${corps}
</main>
<p id="copie" role="status" hidden></p>
<script>${script}</script>
</body>
</html>
`;
}

const POINTS = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
function tableau(nom, note, lignes) {
  const total = (k) => POINTS(lignes.reduce((t, l) => t + l[k], 0));
  const rangees = lignes.map((l) => `<tr><td>${h(l.critere)}</td><td>${h(l.constat)}</td><td>${POINTS(l.points)} sur ${l.sur}</td></tr>`).join('');
  return `<table><caption>${nom} : ${note} sur 100</caption>${rangees || '<tr><td colspan="3">L\'annonce n\'exige rien de précis : comptées à moitié.</td></tr>'}${lignes.length > 1 ? `<tr class="total"><td>total</td><td></td><td>${total('points')} sur ${total('sur')}</td></tr>` : ''}</table>`;
}
const TENUE = { oui: 'tu l\'as', partie: 'en partie', non: 'absent de ton CV' };
const exigences = ({ exigences: liste = [] }) => (liste.length ? `<p class="exige">Ce que l'annonce demande, comparé à ton CV :</p><ul class="simple exige">${liste.map(([t, genre, tenue]) => `<li><b>${TENUE[tenue]}</b>${genre === 'S' ? ' (souhaité)' : ''} : ${h(t.length > 160 ? `${t.slice(0, 160)}…` : t)}</li>`).join('')}</ul>` : '');
const calcul = (o, repartition) => {
  const [e, c] = repartition.split('/');
  return `<details><summary>Comment la note est calculée</summary>
${tableau('Envie', o.envie, o.calcul.envie)}${tableau('Chances', o.chances, o.calcul.chances)}${exigences(o)}
<p>Note : ${o.envie} × ${e} % + ${o.chances} × ${c} % = <b>${o.note}</b></p></details>`;
};

const signes = (o) => {
  const ligne = (signe, classe, mot) => (t) => `<li class="${classe}"><span aria-hidden="true">${signe}</span><span class="lu">${mot} : </span>${h(t)}</li>`;
  return `<ul class="signes">${[
    ...(o.repond.length ? [ligne('✓', 'oui', 'répond à tes choix')(o.repond.join(', ').toLowerCase().replace(/^./, (c) => c.toUpperCase()))] : []), ...o.manques.map(ligne('✗', 'non', 'demandé, absent de ton CV')),
    ...[...o.verifier.map((v) => v.replace(/^refus : /, 'pas clair dans l\'annonce, ton refus : ')), ...o.reserves, ...(o.ambition ? [`ambitieux : ${o.ambition}`] : [])].map(ligne('?', 'doute', 'à vérifier')),
  ].join('')}</ul>`;
};

function offre(o, n, { prepares, repartition }) {
  const d = prepares[o.cle];
  const fichier = (f, texte) => `<a href="${h(`../../${f}`.split('/').map(encodeURIComponent).join('/').replace(/%2E%2E/g, '..'))}">${texte}</a>`;
  const actions = d
    ? `<p class="dossier">${d.statut === 'Prêt' ? 'Dossier prêt' : 'Dossier à corriger'} : ${fichier(d.cv, 'ton CV')} et ${fichier(d.lettre, 'ta lettre')}.${d.problemes.length ? ` ${h(d.problemes[0])}` : ''}</p>${lien(o.lien, 'Relire et postuler', 'principal')}`
    : `${n ? copier(`Prépare le dossier de l'offre ${n}`, 'Préparer CV et lettre', 'principal') : ''}${lien(o.lien, 'Voir l\'annonce', 'second')}`;
  return `<li class="offre">
<div class="tete"><h3>${n ? `${n}. ` : ''}${h(o.titre)}</h3><p class="note"><b>${o.note}</b>/100</p></div>
<p class="ou">${ou(o)}</p>
${signes(o)}
<div class="actions">${actions}${n ? refuser(`Offre ${n}`) : ''}</div>
${calcul(o, repartition)}
</li>`;
}

const simpleListe = (offres, dire) => `<ul class="simple">${offres.map((o) => `<li>${lien(o.lien, o.titre) || h(o.titre)}, ${ou(o)}${dire ? `<br><span class="raison">${h(dire(o))}</span>` : ''}</li>`).join('')}</ul>`;
const bloc = (titre, aide, dedans) => (dedans ? `<section><h2>${titre}</h2>${aide ? `<p class="aide">${aide}</p>` : ''}${dedans}</section>` : '');

const NOMS = { close: 'date limite passée', contrat: 'autre contrat', lieu: 'hors de ta zone', pays: 'dans un autre pays', langue: 'langue de l\'annonce ou exigée', diplome: 'autre diplôme demandé', duree: 'autre durée', debut: 'autre date de début',
  visa: 'droit de travailler', poste: 'pas un poste précis', entreprise: 'entreprise ou secteur refusé', lecture: 'refus trouvé en lisant l\'annonce', ambition: 'trop ambitieuses, selon ton réglage' };

function ecartees(r, intitules, minimum) {
  const c = r.comptes;
  const mots = intitules.map((i) => simple(i).split(/\W+/));
  const proche = (o) => mots.some((m) => m.every((x) => simple(o.titre).includes(x)));
  const groupes = Object.entries(Object.groupBy(r.ecartees, (o) => simple(o.filtre))).map(([nom, liste]) => ({
    nom: NOMS[nom] || nom, n: liste.length, montrer: [...liste.filter(proche), ...liste.filter((o) => nom === 'lecture' && !proche(o))].slice(0, EXEMPLES), dire: (o) => o.raison }));
  groupes.push({ nom: 'autre métier, d\'après le titre', n: c.horsSujet, montrer: [] },
    { nom: `lues, mais note sous ${minimum} ou métier trop éloigné`, n: r.nonRetenues.length, montrer: r.nonRetenues.slice(0, EXEMPLES), dire: (o) => `${o.note}/100 : envie ${o.envie}, chances ${o.chances}` },
    { nom: 'annonce suspecte, mise de côté', n: r.misesDeCote.length, montrer: r.misesDeCote.slice(0, EXEMPLES), dire: (o) => o.raison });
  const vus = groupes.filter((g) => g.n).sort((a, b) => b.n - a.n);
  const total = vus.reduce((t, g) => t + g.n, 0);
  if (!total) return '';
  const max = vus[0].n;
  return bloc(`Pourquoi ${nombre(total)} ${s(total, 'offre')} ${s(total, 'écartée')} ?`, vus.some((g) => g.montrer.length) ? 'Ouvre une ligne pour voir celles qui ressemblaient le plus à ta recherche.' : '',
    `<ul class="raisons">${vus.map((g) => {
      const ligne = `<span class="combien">${nombre(g.n)}</span> <span>${h(g.nom)}</span><meter min="0" max="${max}" value="${g.n}" aria-hidden="true"></meter>`;
      return `<li>${g.montrer.length ? `<details><summary>${ligne}</summary>${simpleListe(g.montrer, g.dire)}</details>` : `<div class="seule">${ligne}</div>`}</li>`;
    }).join('')}</ul>`);
}

const desordre = (l) => l.some((o, i) => i && o.note > l[i - 1].note);

function ecrirePage(dossier) {
  const { date } = lireJson(joindre(dossier, 'etat', 'dernier-passage.json'), {});
  const donnees = date && joindre(dossier, 'Sorties', date, 'offres.json');
  if (!donnees || !existe(donnees)) throw new Error('Aucun passage à montrer : lance « trouver ».');
  const r = lireJson(donnees);
  const { reglages, choix } = charger(dossier);
  const prepares = lireJson(joindre(dossier, PREPARES), {});
  const contexte = { prepares, repartition: reglages.repartition };
  const n = r.retenues.length;
  const prets = r.retenues.filter((o) => prepares[o.cle]).length;
  const etapes = [[r.comptes.collectees, s(r.comptes.collectees, 'trouvée')], [r.comptes.lues, `${s(r.comptes.lues, 'comparée')} à ton profil`], [n, s(n, 'gardée')], [prets, `${s(prets, 'dossier')} ${s(prets, 'prêt')}`]];
  const coupees = Object.entries(r.sources).filter(([, x]) => x.coupee).map(([nom, x]) => `${SITES[nom]} (${x.coupee})`);
  const corps = [
    `<ol class="etapes">${etapes.map(([k, mot]) => `<li><b>${nombre(k)}</b> ${mot}</li>`).join('')}</ol>`,
    n ? `${desordre(r.retenues) ? '<p class="aide">À moins de 5 points d\'écart, la plus récente passe devant.</p>' : ''}<ol class="offres">${r.retenues.map((o, i) => offre(o, i + 1, contexte)).join('')}</ol>` : '',
    n < reglages.objectif && r.manque.length ? `<section class="manque"><h2>Pourquoi pas ${reglages.objectif} offres ?</h2>${r.manque.map((m) => `<p>${h(m)}</p>`).join('')}</section>` : '',
    bloc('Ambitieuses, à part', 'Elles demandent plus que ton profil. Tu peux tenter.', r.ambitieuses.length ? `<ul class="offres">${r.ambitieuses.slice(0, 5).map((o) => offre(o, 0, contexte)).join('')}</ul>` : ''),
    bloc('À ouvrir toi-même', 'Le site ne laisse pas lire l\'annonce : ni note, ni diplôme vérifié.', [...r.illisibles, ...r.aOuvrir].length ? simpleListe([...r.illisibles, ...r.aOuvrir]) : ''),
    ecartees(r, choix.intitules, reglages.noteMinimum),
    coupees.length ? `<p class="aide">Sites non consultés : ${h(coupees.join(', '))}.</p>` : '',
  ].join('\n');
  const chemin = joindre(dossier, 'Sorties', date, 'page.html');
  ecrire(chemin, gabarit(`${enTeteDate(date)}\u00a0: ${n || 'aucune'} ${s(n, 'offre')} pour toi`, corps));
  return chemin;
}

function ecrireEssai(dossier, liste) {
  const corps = `<p class="aide">Dis oui ou non, comme si tu devais postuler demain. Tes réponses règlent la suite ; il n'y a pas de mauvaise réponse.</p>
<ol class="offres essai">${liste.map((o, i) => `<li class="offre" data-offre="e${i + 1}">
<div class="tete"><h3>${i + 1}. ${h(o.titre)}</h3></div>
<p class="ou">${ou(o)}</p>
<details><summary>Lire l'essentiel</summary><p class="texte">${h(o.texte.slice(0, 1800))}${o.texte.length > 1800 ? '…' : ''}</p></details>
<fieldset><legend class="lu">Ta réponse</legend><label><input type="radio" name="e${i + 1}" value="oui"> Oui</label><span class="non">Non, à cause de :</span>${RAISONS.map((r) => `<label><input type="radio" name="e${i + 1}" value="non ${r}" aria-label="Non : ${r}"> ${r}</label>`).join('')}</fieldset>
${lien(o.lien, 'Voir l\'annonce')}
</li>`).join('')}</ol>
<p class="envoyer"><button type="button" class="principal" id="reponses" disabled>Copier mes réponses</button> <span id="reste">Réponds d'abord à une offre.</span></p>`;
  const chemin = joindre(dossier, 'Sorties', 'essai.html');
  ecrire(chemin, gabarit(`${liste.length} offres pour apprendre tes goûts`, corps));
  return chemin;
}

module.exports = { ecrirePage, ecrireEssai };
