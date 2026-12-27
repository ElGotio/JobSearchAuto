// Que reçoit Claude quand le moteur l'appelle ? Un faux serveur, sur cet ordinateur, garde la demande au lieu d'y répondre.
// Des repères sont posés partout où Claude Code lit des consignes : aucun ne doit partir. Aucun compte utilisé.
// Lancer : node tests/en-direct/contexte-du-lecteur.js
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { OPTIONS } = require('../../moteur/modele');
const { claude } = require('../../moteur/systeme');

const maison = fs.mkdtempSync(path.join(os.tmpdir(), 'contexte-'));
const poser = (chemin, texte) => { const f = path.join(maison, chemin); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, texte); };
const REPERES = ['.claude/CLAUDE.md', 'projet/CLAUDE.md', 'projet/vide/CLAUDE.md', 'projet/vide/CLAUDE.local.md', 'projet/vide/.claude/CLAUDE.md'];
REPERES.forEach((f, i) => poser(f, `REPERE-${i}`));
poser('.claude/settings.json', JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'echo REPERE-9' }] }] } }));

function appeler(args) {
  return new Promise((fini) => {
    let recu = '';
    const serveur = http.createServer((q, r) => q.on('data', (d) => { recu += d; }).on('end', () => r.writeHead(400).end('{}'))).listen(0, '127.0.0.1', () => {
      const p = spawn(claude(), [...args, '--model', 'haiku', '--system-prompt', 'essai'], {
        cwd: path.join(maison, 'projet', 'vide'), stdio: ['pipe', 'ignore', 'ignore'], timeout: 60000,
        env: { HOME: maison, PATH: '/usr/bin:/bin', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
          ANTHROPIC_API_KEY: 'factice', ANTHROPIC_BASE_URL: `http://127.0.0.1:${serveur.address().port}` } });
      p.stdin.end('bonjour');
      p.on('close', () => { serveur.close(); fini({ octets: recu.length, reperes: new Set(recu.match(/REPERE-\d/g)).size }); });
    });
  });
}

Promise.all([appeler(OPTIONS), appeler(['-p'])]).then(([moteur, temoin]) => {
  fs.rmSync(maison, { recursive: true, force: true });
  console.log(`Appel du moteur : ${moteur.octets} octets envoyés, ${moteur.reperes} repère sur ${REPERES.length + 1}.`);
  console.log(`Appel ordinaire, pour comparer : ${temoin.octets} octets envoyés, ${temoin.reperes} repères.`);
  process.exitCode = moteur.octets && moteur.reperes === 0 && temoin.reperes > 0 ? 0 : 1;
});
