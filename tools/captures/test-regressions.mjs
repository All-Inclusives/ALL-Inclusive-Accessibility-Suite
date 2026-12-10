// Tests de non-régression Firefox : dimensionnement du panneau et isolation
// des feuilles de style (le clignotement venait d'une réécriture globale).
//
//   node tools/captures/test-regressions.mjs

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const EXT_DIR = path.join(ROOT, 'dist', 'chrome');
const OUT_DIR = path.join(ROOT, 'captures', 'test');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9338;
const HTTP_PORT = 8097;
const PROFILE = path.join(ROOT, 'captures', '.profil-regressions');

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
    const events = [];
    let id = 0;
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
      } else if (msg.method) {
        events.push(msg);
      }
    });
    ws.addEventListener('error', () => reject(new Error('WebSocket CDP en erreur')));
    ws.addEventListener('open', () => resolve({
      events,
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
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--enable-unsafe-extension-debugging',
    `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, 'about:blank'
  ], { stdio: 'ignore' });

  let cdp;
  try {
    cdp = await connect(await attendreCdp());
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: EXT_DIR });

    // ------------------------------------------------------------------
    // 1. Panneau : hauteur bornée à 600 px, contenu défilable, pied visible
    // ------------------------------------------------------------------
    const panneau = await ouvrir(cdp, `chrome-extension://${id}/popup.html`, 750, 600);
    await sleep(1200);
    const layout = JSON.parse(await evaluer(cdp, panneau.sessionId, `(() => {
      const contenu = document.querySelector('.popup-content');
      const pied = document.querySelector('.popup-footer');
      return JSON.stringify({
        hauteurVue: window.innerHeight,
        defilable: contenu.scrollHeight > contenu.clientHeight,
        overflow: getComputedStyle(contenu).overflowY,
        piedBas: Math.round(pied.getBoundingClientRect().bottom),
        hauteurBody: document.body.getBoundingClientRect().height
      });
    })()`));

    verifier(layout.hauteurBody <= 600, `le panneau ne dépasse pas 600 px (body = ${layout.hauteurBody})`);
    verifier(layout.defilable, 'le contenu est défilable (scrollHeight > clientHeight)');
    verifier(layout.overflow === 'auto', 'overflow-y: auto sur .popup-content');
    verifier(layout.piedBas <= layout.hauteurVue, `le pied de page reste visible (bas = ${layout.piedBas} px)`);

    // ------------------------------------------------------------------
    // 2. Un réglage ne réécrit plus la feuille du filtre de contraste
    // ------------------------------------------------------------------
    const page = await ouvrir(cdp, `http://127.0.0.1:${HTTP_PORT}/`, 1280, 800);
    await sleep(1600);

    const avant = JSON.parse(await evaluer(cdp, page.sessionId, `(() => {
      const filtre = document.getElementById('aias-style-filters');
      window.__mutationsFiltre = 0;
      if (filtre) {
        new MutationObserver(() => { window.__mutationsFiltre++; })
          .observe(filtre, { childList: true, characterData: true, subtree: true });
      }
      return JSON.stringify({
        feuilleUnique: !!document.getElementById('all-inclusive-accessibility-dynamic-styles'),
        nbFeuilles: document.querySelectorAll('style[id^="aias-style-"]').length,
        filtrePresent: !!filtre,
        taillePolice: getComputedStyle(document.documentElement).fontSize
      });
    })()`));

    verifier(!avant.feuilleUnique, 'l\'ancienne feuille unique a disparu');
    verifier(avant.nbFeuilles >= 1, `feuilles par fonctionnalité : ${avant.nbFeuilles}`);

    // Change la taille du texte en appelant directement l'instance du script de
    // contenu, dans son monde isolé (même chemin de code que le message du panneau).
    await cdp.send('Runtime.enable', {}, page.sessionId);
    await sleep(400);
    const contexte = cdp.events
      .filter((e) => e.method === 'Runtime.executionContextCreated' && e.sessionId === page.sessionId)
      .map((e) => e.params.context)
      .find((c) => (c.origin || '').startsWith('chrome-extension://'));
    verifier(!!contexte, 'contexte du script de contenu localisé');

    await cdp.send('Runtime.evaluate', {
      expression: "(async () => { await contentAppInstance.applySetting('fontSize', 1.4); return 'ok'; })()",
      contextId: contexte.id,
      awaitPromise: true,
      returnByValue: true
    }, page.sessionId);
    await sleep(1200);

    const apres = JSON.parse(await evaluer(cdp, page.sessionId, `JSON.stringify({
      taillePolice: getComputedStyle(document.documentElement).fontSize,
      mutations: window.__mutationsFiltre,
      filtreConnecte: !!document.getElementById('aias-style-filters')?.isConnected
    })`));

    verifier(apres.taillePolice !== avant.taillePolice,
      `le réglage atteint bien la page (${avant.taillePolice} -> ${apres.taillePolice})`);
    verifier(apres.mutations === 0, `la feuille du filtre n'est pas réécrite (${apres.mutations} mutation)`);
    verifier(apres.filtreConnecte, 'la feuille du filtre est toujours en place');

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
