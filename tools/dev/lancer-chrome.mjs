// Lance Chrome avec l'extension déjà chargée, sur une page de test.
//
//   node tools/dev/lancer-chrome.mjs
//   $env:AIAS_HEADLESS=1 ; node tools/dev/lancer-chrome.mjs   (vérification sans fenêtre)
//
// Aucun clic dans chrome://extensions : l'extension est chargée via l'API de
// débogage de Chrome (Extensions.loadUnpacked), qui remplace --load-extension
// depuis Chrome 137. Le profil est dédié au développement, donc vos réglages
// personnels ne sont pas touchés.

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const EXT = path.join(ROOT, 'dist', 'chrome');
const PROFIL = path.join(ROOT, 'dev-profil');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PAGE = 'https://fr.wikipedia.org/wiki/Dyslexie';
const PORT = 9340;
const HEADLESS = !!process.env.AIAS_HEADLESS;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const pending = new Map();
    let id = 0;
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
      }
    });
    ws.addEventListener('error', () => reject(new Error('WebSocket CDP en erreur')));
    ws.addEventListener('open', () => resolve({
      send: (method, params = {}, sessionId) => new Promise((res, rej) => {
        const mid = ++id;
        pending.set(mid, { resolve: res, reject: rej });
        ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
      }),
      close: () => ws.close()
    }));
  });
}

async function attendreCdp() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return (await r.json()).webSocketDebuggerUrl;
    } catch { /* pas encore prêt */ }
    await sleep(250);
  }
  throw new Error('Chrome n\'a pas ouvert son port de débogage');
}

async function main() {
  if (!fs.existsSync(CHROME)) throw new Error('Chrome introuvable : ' + CHROME);
  if (!fs.existsSync(path.join(EXT, 'manifest.json'))) {
    throw new Error('dist/chrome absent — lancez d\'abord tools/build.ps1');
  }

  fs.mkdirSync(PROFIL, { recursive: true });
  const args = [
    '--no-first-run', '--no-default-browser-check',
    '--enable-unsafe-extension-debugging',
    `--user-data-dir=${PROFIL}`,
    `--remote-debugging-port=${PORT}`,
    'about:blank'
  ];
  if (HEADLESS) args.unshift('--headless=new', '--disable-gpu');

  const chrome = spawn(CHROME, args, { stdio: 'ignore', detached: true });
  let cdp;
  try {
    cdp = await connect(await attendreCdp());
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: EXT });
    console.log('Extension chargée :', id);

    const { targetId } = await cdp.send('Target.createTarget', { url: PAGE });

    if (HEADLESS) {
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      await cdp.send('Page.enable', {}, sessionId);
      await sleep(3500);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
      const sortie = path.join(ROOT, 'captures', 'dev-check.png');
      fs.writeFileSync(sortie, Buffer.from(shot.data, 'base64'));
      console.log('Capture de contrôle :', sortie);
      const verif = await cdp.send('Runtime.evaluate', {
        expression: 'JSON.stringify({ feuilles: document.querySelectorAll(\'style[id^="aias-style-"]\').length })',
        returnByValue: true
      }, sessionId);
      console.log('Script de contenu actif :', verif.result.value);
      cdp.close();
      spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
      return;
    }

    console.log('');
    console.log('Chrome est ouvert avec l\'extension chargée.');
    console.log('Cliquez sur l\'icône All-Inclusive dans la barre d\'outils, puis :');
    console.log('  onglet « Lecture adaptée » -> activer les lignes colorées.');
    console.log('');
    console.log('Fermez Chrome pour terminer. (Ne pas relancer ce script tant que Chrome tourne.)');
    cdp.close();
  } catch (e) {
    try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
    throw e;
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error('ERREUR :', e.message); process.exit(1); });
