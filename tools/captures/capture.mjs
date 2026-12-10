// Génère les captures d'écran de l'extension réelle pour la fiche AMO.
//
//   node tools/captures/capture.mjs
//
// Lance un serveur local, démarre Chrome sans interface avec l'extension de
// dist/chrome chargée (API Extensions.loadUnpacked, car --load-extension est
// refusé depuis Chrome 158), règle les réglages via l'API de stockage de
// l'extension elle-même, puis capture le panneau et la page adaptée.
// Aucune capture ne contient d'habillage de navigateur.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const EXT_DIR = path.join(ROOT, 'dist', 'chrome');
const OUT_DIR = path.join(ROOT, 'captures');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9333;
const HTTP_PORT = 8099;
const PROFILE = path.join(ROOT, 'captures', '.profil-chrome');

const DEFAUTS = {
  vision: { fontSize: 1, contrast: 'normal', saturation: 'normal', highlightTitles: false, highlightLinks: false },
  reading: {
    fontFamily: 'default', letterSpacing: 0, lineHeight: 1.2,
    readingGuide: { enabled: false, height: 25, isFrame: false, color: '#0064FF', opacity: 0.3 }
  },
  mobility: {
    bigCursor: { enabled: false, color: '#000000', size: 1 },
    focusIndicator: { enabled: false, color: '#ED7203', width: 4 },
    skipLinks: false, caretBrowsing: false
  },
  cognitive: { stopAnimations: false, simplifyLayout: false, hideImages: false }
};

const clone = (o) => JSON.parse(JSON.stringify(o));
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
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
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
  throw new Error('Chrome n\'a pas ouvert le port de débogage');
}

async function attendreChargement(send, sessionId) {
  for (let i = 0; i < 60; i++) {
    const r = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }, sessionId);
    if (r.result?.value === 'complete') return;
    await sleep(150);
  }
}

async function ouvrir(cdp, url, width, height) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
  if (url) {
    await cdp.send('Page.navigate', { url }, sessionId);
    await attendreChargement(cdp.send, sessionId);
  }
  return { sessionId, targetId };
}

async function evaluer(cdp, sessionId, expression, attendre = false) {
  const r = await cdp.send('Runtime.evaluate',
    { expression, awaitPromise: attendre, returnByValue: true }, sessionId);
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  }
  return r.result?.value;
}

async function capturer(cdp, sessionId, fichier) {
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
  fs.writeFileSync(path.join(OUT_DIR, fichier), Buffer.from(shot.data, 'base64'));
  console.log('  ->', fichier);
}

// Hauteur ajustée au contenu réel du panneau (le popup fait 750 px de large).
async function capturerPanneau(cdp, sessionId, fichier) {
  const mesure = await evaluer(cdp, sessionId,
    'JSON.stringify({ h: Math.ceil(document.querySelector(".popup-footer").getBoundingClientRect().bottom) })');
  const h = Math.min(Math.max(JSON.parse(mesure).h + 12, 400), 1100);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 750, height: h, deviceScaleFactor: 1, mobile: false }, sessionId);
  await sleep(350);
  await capturer(cdp, sessionId, fichier);
}

async function regler(cdp, sessionId, reglages) {
  await evaluer(cdp, sessionId, `
    (async () => {
      await chrome.storage.sync.set({ accessibilitySettings: ${JSON.stringify(reglages)} });
      await chrome.storage.local.set({ isExtensionEnabled: true });
      return 'ok';
    })()`, true);
}

// Charge l'extension non empaquetée et renvoie son identifiant.
// Chrome refuse --load-extension : on passe par l'API de débogage dédiée.
async function chargerExtension(cdp) {
  const r = await cdp.send('Extensions.loadUnpacked', { path: EXT_DIR });
  if (!r || !r.id) throw new Error('Extensions.loadUnpacked n\'a pas renvoyé d\'identifiant');
  return r.id;
}

async function main() {
  if (!fs.existsSync(CHROME)) throw new Error('Chrome introuvable : ' + CHROME);
  if (!fs.existsSync(path.join(EXT_DIR, 'manifest.json'))) throw new Error('dist/chrome absent — lancez tools/build.ps1');
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const demo = fs.readFileSync(path.join(ROOT, 'tools', 'captures', 'demo.html'));
  const serveur = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(demo);
  });
  await new Promise((r) => serveur.listen(HTTP_PORT, '127.0.0.1', r));

  fs.rmSync(PROFILE, { recursive: true, force: true });
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    '--enable-unsafe-extension-debugging',
    `--user-data-dir=${PROFILE}`,
    `--remote-debugging-port=${PORT}`,
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp;
  try {
    cdp = await connect(await attendreCdp());
    const extId = await chargerExtension(cdp);
    console.log('Extension chargée :', extId);

    const panneau = await ouvrir(cdp, `chrome-extension://${extId}/popup.html`, 750, 950);
    await sleep(1200);
    console.log('  stockage accessible :', await evaluer(cdp, panneau.sessionId,
      'typeof chrome !== "undefined" && !!chrome.storage'));

    // 1. Panneau, onglet Vision.
    await capturerPanneau(cdp, panneau.sessionId, '01-panneau-vision.png');

    // 2. Page de démonstration avec les réglages par défaut.
    const page = await ouvrir(cdp, `http://127.0.0.1:${HTTP_PORT}/`, 1280, 800);
    await sleep(1400);
    await capturer(cdp, page.sessionId, '02-page-avant.png');

    const rechargerPage = async () => {
      await cdp.send('Page.reload', {}, page.sessionId);
      await attendreChargement(cdp.send, page.sessionId);
      await sleep(1500);
    };

    // 3. OpenDyslexic.
    const opendys = clone(DEFAUTS);
    opendys.reading.fontFamily = 'Opendyslexic';
    await regler(cdp, panneau.sessionId, opendys);
    await rechargerPage();
    console.log('  police :', await evaluer(cdp, page.sessionId, 'getComputedStyle(document.body).fontFamily'));
    await capturer(cdp, page.sessionId, '03-page-opendyslexic.png');

    // 4. OpenDyslexic + espacement élargi.
    const espace = clone(opendys);
    espace.reading.letterSpacing = 1.5;
    espace.reading.lineHeight = 2;
    espace.vision.fontSize = 1.1;
    await regler(cdp, panneau.sessionId, espace);
    await rechargerPage();
    await capturer(cdp, page.sessionId, '04-page-espacement.png');

    // 5. Contraste élevé.
    const eleve = clone(opendys);
    eleve.vision.contrast = 'high';
    await regler(cdp, panneau.sessionId, eleve);
    await rechargerPage();
    await capturer(cdp, page.sessionId, '05-page-contraste-eleve.png');

    // 6. Panneau, onglet Lecture, avec OpenDyslexic sélectionné.
    await cdp.send('Page.reload', {}, panneau.sessionId);
    await attendreChargement(cdp.send, panneau.sessionId);
    await sleep(900);
    await evaluer(cdp, panneau.sessionId, 'document.querySelector(\'[data-category="reading"]\').click()');
    await sleep(600);
    await capturerPanneau(cdp, panneau.sessionId, '06-panneau-lecture.png');

    console.log('Captures écrites dans', OUT_DIR);
  } finally {
    try { cdp?.close(); } catch { /* déjà fermé */ }
    try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignoré */ }
    serveur.close();
    await sleep(500);
    for (let i = 0; i < 5; i++) {
      try { fs.rmSync(PROFILE, { recursive: true, force: true }); break; } catch { await sleep(600); }
    }
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error('ERREUR :', e.message); process.exit(1); });
