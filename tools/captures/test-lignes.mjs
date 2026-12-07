// Test fonctionnel des lignes alternées : charge l'extension réelle dans Chrome
// sans interface, pilote le panneau, applique les deux modes et vérifie le DOM.
//
//   node tools/captures/test-lignes.mjs

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const EXT_DIR = path.join(ROOT, 'dist', 'chrome');
const OUT_DIR = path.join(ROOT, 'captures', 'test');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9337;
const HTTP_PORT = 8098;
const PROFILE = path.join(ROOT, 'captures', '.profil-test');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let echecs = 0;
const verifier = (condition, message) => {
  console.log((condition ? '  OK   ' : '  ECHEC') + ' ' + message);
  if (!condition) echecs++;
};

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
    } catch { /* pas prêt */ }
    await sleep(250);
  }
  throw new Error('port de débogage indisponible');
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
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: attendre, returnByValue: true }, sessionId);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
}

async function capturer(cdp, sessionId, fichier) {
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
  fs.writeFileSync(path.join(OUT_DIR, fichier), Buffer.from(shot.data, 'base64'));
  console.log('  ->', fichier);
}

const DEFAUTS = {
  schemaVersion: 2,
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
  cognitive: { stopAnimations: false, simplifyLayout: false, hideImages: false },
  adapted: {
    lineStripes: {
      background: { enabled: false, colorA: '#FFF1BF', colorB: '#E4EEFB', opacity: 0.85 },
      text: { enabled: false, colorA: '#1F2933', colorB: '#7A2E00' }
    }
  }
};
const clone = (o) => JSON.parse(JSON.stringify(o));

async function regler(cdp, sessionId, reglages) {
  await evaluer(cdp, sessionId, `
    (async () => {
      await chrome.storage.sync.set({ accessibilitySettings: ${JSON.stringify(reglages)} });
      await chrome.storage.local.set({ isExtensionEnabled: true });
      return 'ok';
    })()`, true);
}

async function main() {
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
    `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, 'about:blank'
  ], { stdio: 'ignore' });

  let cdp;
  try {
    cdp = await connect(await attendreCdp());
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: EXT_DIR });
    console.log('Extension :', id);

    const panneau = await ouvrir(cdp, `chrome-extension://${id}/popup.html`, 750, 950);
    await sleep(1200);

    // --- Rétrocompatibilité : réglages d'une version antérieure ----------
    await evaluer(cdp, panneau.sessionId, `(async () => {
      await chrome.storage.sync.set({ accessibilitySettings: {
        vision: { fontSize: 1.2, contrast: 'normal', saturation: 'normal', highlightTitles: false, highlightLinks: false },
        reading: { fontFamily: 'default', letterSpacing: 0, lineHeight: 1.2, readingGuide: { enabled: false, height: 25, isFrame: false } },
        mobility: { bigCursor: { enabled: false, color: '#000000', size: 1 }, focusIndicator: { enabled: false, color: '#ED7203', width: 4 }, skipLinks: false, caretBrowsing: false },
        cognitive: { stopAnimations: false, simplifyLayout: false, hideImages: false }
      }});
      return 'ok';
    })()`, true);
    await cdp.send('Page.reload', {}, panneau.sessionId);
    await attendreChargement(cdp.send, panneau.sessionId);
    await sleep(900);
    const retro = await evaluer(cdp, panneau.sessionId,
      'JSON.stringify({ taille: document.getElementById("fontSizeSlider").value, fond: !!document.getElementById("lineStripesBg") })');
    verifier(JSON.parse(retro).taille === '1.2', 'un stockage ancien sans « adapted » est chargé sans casser l\'interface');
    verifier(JSON.parse(retro).fond === true, 'le bloc lignes alternées est présent malgré l\'ancien stockage');

    // --- Nom du fichier exporté ------------------------------------------
    const nomFichier = await evaluer(cdp, panneau.sessionId, `(() => {
      let capture = null;
      const original = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { capture = this.download; };
      document.getElementById('exportSettings').click();
      HTMLAnchorElement.prototype.click = original;
      return capture;
    })()`);
    verifier(nomFichier === 'AIAS-Réglages.json', 'le fichier exporté s\'appelle AIAS-Réglages.json : ' + nomFichier);

    // --- Panneau : le nouvel onglet existe et s'active -------------------
    const onglets = await evaluer(cdp, panneau.sessionId,
      'JSON.stringify([...document.querySelectorAll(".category-btn")].map(b => b.dataset.category))');
    const listeOnglets = JSON.parse(onglets);
    verifier(listeOnglets.includes('adapted'), 'onglet « Lecture adaptée » présent : ' + onglets);
    verifier(listeOnglets[listeOnglets.indexOf('reading') + 1] === 'adapted',
      'onglet placé juste après « Lecture »');

    await evaluer(cdp, panneau.sessionId, 'document.querySelector(\'[data-category="adapted"]\').click()');
    await sleep(500);
    verifier(await evaluer(cdp, panneau.sessionId,
      'document.getElementById("adapted-content").classList.contains("active")'), 'contenu de l\'onglet affiché');
    verifier(await evaluer(cdp, panneau.sessionId, 'document.getElementById("lineStripesBg") !== null'),
      'interrupteur « fond » présent');

    const h = JSON.parse(await evaluer(cdp, panneau.sessionId,
      'JSON.stringify({ h: Math.ceil(document.querySelector(".popup-footer").getBoundingClientRect().bottom) })')).h;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 750, height: h + 12, deviceScaleFactor: 1, mobile: false }, panneau.sessionId);
    await sleep(300);
    await capturer(cdp, panneau.sessionId, 't1-panneau-adapte.png');

    // --- Le clic sur l'interrupteur écrit bien dans le stockage ----------
    await evaluer(cdp, panneau.sessionId, 'document.getElementById("lineStripesBg").click()');
    await sleep(600);
    const stocke = JSON.parse(await evaluer(cdp, panneau.sessionId,
      '(async () => { const r = await chrome.storage.sync.get("accessibilitySettings"); return JSON.stringify(r.accessibilitySettings.adapted.lineStripes.background.enabled); })()', true));
    verifier(stocke === true, 'le clic sur l\'interrupteur enregistre le réglage');

    // --- Effet sur la page ----------------------------------------------
    const page = await ouvrir(cdp, `http://127.0.0.1:${HTTP_PORT}/`, 1280, 800);
    await sleep(1500);

    const etat = () => evaluer(cdp, page.sessionId, `JSON.stringify({
        canvas: !!document.getElementById('aias-line-stripes') && document.getElementById('aias-line-stripes').style.display !== 'none',
        paires: !!(window.CSS && CSS.highlights && CSS.highlights.has('aias-lignes-paires')),
        impaires: !!(window.CSS && CSS.highlights && CSS.highlights.has('aias-lignes-impaires')),
        taillePaires: (window.CSS && CSS.highlights && CSS.highlights.has('aias-lignes-paires')) ? CSS.highlights.get('aias-lignes-paires').size : 0,
        tailleImpaires: (window.CSS && CSS.highlights && CSS.highlights.has('aias-lignes-impaires')) ? CSS.highlights.get('aias-lignes-impaires').size : 0,
        erreurs: window.__erreurs || []
      })`);

    const recharger = async () => {
      await cdp.send('Page.reload', {}, page.sessionId);
      await attendreChargement(cdp.send, page.sessionId);
      await sleep(1600);
    };

    // Mode fond seul
    const fond = clone(DEFAUTS);
    fond.adapted.lineStripes.background.enabled = true;
    await regler(cdp, panneau.sessionId, fond);
    await recharger();
    let s = JSON.parse(await etat());
    verifier(s.canvas, 'mode fond : calque présent');
    verifier(!s.paires && !s.impaires, 'mode fond : aucun highlight');
    await capturer(cdp, page.sessionId, 't2-fond.png');

    // Mode texte seul
    const texte = clone(DEFAUTS);
    texte.adapted.lineStripes.text.enabled = true;
    await regler(cdp, panneau.sessionId, texte);
    await recharger();
    s = JSON.parse(await etat());
    verifier(!s.canvas, 'mode texte : calque absent');
    verifier(s.paires && s.impaires, 'mode texte : les deux highlights existent');
    verifier(s.taillePaires > 5 && s.tailleImpaires > 5,
      `mode texte : ${s.taillePaires} lignes paires, ${s.tailleImpaires} impaires`);
    await capturer(cdp, page.sessionId, 't3-texte.png');

    // Les deux modes
    const deux = clone(DEFAUTS);
    deux.adapted.lineStripes.background.enabled = true;
    deux.adapted.lineStripes.text.enabled = true;
    await regler(cdp, panneau.sessionId, deux);
    await recharger();
    s = JSON.parse(await etat());
    verifier(s.canvas && s.paires && s.impaires, 'les deux modes cumulés');
    await capturer(cdp, page.sessionId, 't4-les-deux.png');

    // Désactivation : tout doit disparaître
    await regler(cdp, panneau.sessionId, DEFAUTS);
    await recharger();
    s = JSON.parse(await etat());
    verifier(!s.canvas && !s.paires && !s.impaires, 'désactivation : plus rien sur la page');

    console.log(echecs === 0 ? '\nTOUT EST VERT' : `\n${echecs} ECHEC(S)`);
  } finally {
    try { cdp?.close(); } catch { /* ignore */ }
    try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
    serveur.close();
    await sleep(600);
    for (let i = 0; i < 4; i++) {
      try { fs.rmSync(PROFILE, { recursive: true, force: true }); break; } catch { await sleep(600); }
    }
  }
}

main().then(() => process.exit(echecs === 0 ? 0 : 1)).catch((e) => { console.error('ERREUR :', e.message); process.exit(1); });
