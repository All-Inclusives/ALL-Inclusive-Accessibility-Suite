// Lance Chrome avec l'extension déjà chargée, sur une page de test.
//
//   node tools/dev/lancer-chrome.mjs
//   $env:AIAS_HEADLESS=1 ; node tools/dev/lancer-chrome.mjs   (vérification sans fenêtre)
//
// Aucun clic dans chrome://extensions : l'extension est chargée via l'API de
// débogage de Chrome (Extensions.loadUnpacked), qui remplace --load-extension
// depuis Chrome 137.
//
// Le profil vit dans %LOCALAPPDATA%\AIAS-dev\profil : il persiste d'un test à
// l'autre (vos réglages sont conservés) et reste hors du dépôt, donc jamais
// empaqueté dans l'extension. Si une instance précédente traîne, elle est
// arrêtée automatiquement avant le lancement.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const EXT = path.join(ROOT, 'dist', 'chrome');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PAGE = 'https://fr.wikipedia.org/wiki/Dyslexie';
const PORT = 9340;
const HEADLESS = !!process.env.AIAS_HEADLESS;
const PROFIL = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
  'AIAS-dev', 'profil'
);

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

/** Arrête les instances Chrome qui utilisent notre profil de développement. */
function libererProfil() {
  try {
    const sortie = execFileSync('powershell', [
      '-NoProfile', '-Command',
      `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*AIAS-dev*' } | ForEach-Object { $_.ProcessId }`
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const pids = sortie.split(/\s+/).filter((v) => /^\d+$/.test(v));
    for (const pid of pids) {
      try { execFileSync('taskkill', ['/PID', pid, '/T', '/F'], { stdio: 'ignore' }); } catch { /* déjà arrêté */ }
    }
    if (pids.length) console.log(`${pids.length} instance(s) Chrome précédente(s) arrêtée(s).`);
  } catch { /* pas de processus, ou PowerShell indisponible */ }
}

async function attendreCdp() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return (await r.json()).webSocketDebuggerUrl;
    } catch { /* pas encore prêt */ }
    await sleep(250);
  }
  return null;
}

async function main() {
  if (!fs.existsSync(CHROME)) throw new Error('Chrome introuvable : ' + CHROME);
  if (!fs.existsSync(path.join(EXT, 'manifest.json'))) {
    throw new Error('dist/chrome absent — lancez d\'abord tools/build.ps1');
  }

  libererProfil();
  fs.mkdirSync(PROFIL, { recursive: true });

  const args = [
    '--no-first-run', '--no-default-browser-check',
    '--enable-unsafe-extension-debugging',
    `--user-data-dir=${PROFIL}`,
    `--remote-debugging-port=${PORT}`,
    'chrome://extensions'
  ];
  if (HEADLESS) args.unshift('--headless=new', '--disable-gpu');

  const chrome = spawn(CHROME, args, { stdio: 'ignore', detached: true });
  let termine = false;
  chrome.on('exit', () => { termine = true; });

  const wsUrl = await attendreCdp();
  if (!wsUrl) {
    try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
    throw new Error(
      'Chrome n\'a pas ouvert son port de débogage.\n' +
      '  - Un autre Chrome utilise-t-il le profil ?\n' +
      '  - Le port 9340 est-il occupé ?\n' +
      (termine ? '  - Le processus Chrome s\'est arrêté immédiatement.' : '')
    );
  }

  let cdp;
  try {
    cdp = await connect(wsUrl);
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: EXT });
    console.log('Extension chargée :', id);

    // Confirme que le script d'arrière-plan tourne réellement.
    let arrierePlan = false;
    for (let i = 0; i < 12 && !arrierePlan; i++) {
      const { targetInfos } = await cdp.send('Target.getTargets');
      arrierePlan = targetInfos.some((t) => t.url === `chrome-extension://${id}/js/background.js`);
      if (!arrierePlan) await sleep(250);
    }
    console.log('Script d\'arrière-plan actif :', arrierePlan ? 'oui' : 'non (voir chrome://extensions)');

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
    console.log('Chrome est ouvert avec deux onglets :');
    console.log('  1. chrome://extensions  -> la carte « All-Inclusive Accessibility Suite » doit y figurer');
    console.log('  2. la page de test Wikipédia');
    console.log('');
    console.log('L\'icône n\'est PAS dans la barre d\'outils par défaut :');
    console.log('  cliquez sur la pièce de puzzle (à droite de la barre d\'adresse),');
    console.log('  puis sur l\'épingle à côté de « All-Inclusive Accessibility Suite ».');
    console.log('');
    console.log('Adresse directe du panneau :');
    console.log(`  chrome-extension://${id}/popup.html`);
    console.log('');
    console.log('Fermez Chrome pour terminer.');
    cdp.close();
  } catch (e) {
    try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
    throw e;
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error('\nERREUR :', e.message); process.exit(1); });
