// Appelle Claude sans aucun outil, chaque demande dans un dossier vide, et note la consommation réelle.
const { lancerEnsemble, claude, maison, ajouter, joindre } = require('./systeme');

const OPTIONS = ['-p', '--tools', '', '--strict-mcp-config', '--disable-slash-commands', '--setting-sources', '',
  '--permission-mode', 'dontAsk', '--no-session-persistence', '--output-format', 'json'];

// Rien d'autre de l'environnement ne passe. Le relais réseau et la connexion servent quand le passage tourne en bac à sable.
const TRANSMIS = ['HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'CLAUDE_CODE_OAUTH_TOKEN', 'TMPDIR'];
const environnement = () => ({
  HOME: maison, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  ...Object.fromEntries(TRANSMIS.filter((v) => process.env[v]).map((v) => [v, process.env[v]])),
});

// Les demandes partent ensemble. Une réponse en échec rend null ; si toutes échouent, le passage s'arrête.
function demanderEnsemble(demandes) {
  const programme = claude();
  if (!programme) throw new Error('Claude est introuvable sur cet ordinateur.');
  const sorties = lancerEnsemble(demandes.map(({ modele, consigne, entree }) => ({
    programme, entree, args: [...OPTIONS, '--model', modele, '--system-prompt', consigne],
  })), { env: environnement() });
  const reponses = sorties.map(lireObjet);
  reponses.forEach((r, i) => r && mesurer(demandes[i], r));
  if (reponses.every((r) => !r || r.is_error)) {
    throw new Error(`Claude n'a pas répondu (${demandes[0].etape}) : ${String(reponses[0]?.result || sorties[0]).slice(0, 200)}`);
  }
  return reponses.map((r) => (r && !r.is_error ? lireObjet(r.result) : null));
}
const demander = (demande) => demanderEnsemble([demande])[0];

function mesurer({ dossier, etape, offres = 1 }, reponse) {
  for (const [modele, u] of Object.entries(reponse.modelUsage || {})) {
    ajouter(joindre(dossier, 'etat', 'mesures.jsonl'), JSON.stringify({
      date: new Date().toISOString(), etape, offres, secondes: reponse.duration_ms / 1000, modele,
      entree: u.inputTokens, cacheEcrit: u.cacheCreationInputTokens, cacheLu: u.cacheReadInputTokens,
      sortie: u.outputTokens, prixListe: u.costUSD,
    }));
  }
}

function lireObjet(texte = '') {
  try { return JSON.parse(texte.slice(texte.indexOf('{'), texte.lastIndexOf('}') + 1)); } catch { return null; }
}

module.exports = { demander, demanderEnsemble, OPTIONS };
