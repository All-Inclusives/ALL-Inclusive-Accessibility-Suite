// Mesure la géométrie des lignes alternées sur une vraie page, à l'échelle 1,25
// (comme sous Windows avec mise à l'échelle) et avec barres de défilement.
//
//   node tools/captures/diag-lignes.mjs [url]

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const EXT = path.join(ROOT, 'dist', 'chrome');
const OUT = path.join(ROOT, 'captures', 'test');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PROFILE = path.join(ROOT, 'captures', '.profil-diag');
const PORT = 9342;
const PAGE = process.argv[2] || 'https://eduscol.education.gouv.fr/5028/lutter-contre-le-harcelement-entre-eleves';
const MODE = process.argv[3] === 'texte' ? 'texte' : 'fond';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const pending = new Map();
    const events = [];
    let id = 0;
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
      } else if (m.method) events.push(m);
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

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.rmSync(PROFILE, { recursive: true, force: true });
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--enable-unsafe-extension-debugging',
    `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, 'about:blank'
  ], { stdio: 'ignore' });

  let cdp;
  try {
    let ws = null;
    for (let i = 0; i < 80 && !ws; i++) {
      try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) ws = (await r.json()).webSocketDebuggerUrl; }
      catch { await sleep(250); }
    }
    if (!ws) throw new Error('CDP indisponible');
    cdp = await connect(ws);
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: EXT });

    const { targetId } = await cdp.send('Target.createTarget', { url: PAGE });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    // Échelle 1,25 et pas de --hide-scrollbars : on reproduit le poste réel.
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1.25, mobile: false }, sessionId);
    await sleep(4500);

    const reglages = {
      schemaVersion: 2,
      vision: { fontSize: 1, contrast: 'normal', saturation: 'normal', highlightTitles: false, highlightLinks: false },
      reading: { fontFamily: 'default', letterSpacing: 0, lineHeight: 1.2, readingGuide: { enabled: false, height: 25, isFrame: false, color: '#0064FF', opacity: 0.3 } },
      mobility: { bigCursor: { enabled: false, color: '#000000', size: 1 }, focusIndicator: { enabled: false, color: '#ED7203', width: 4 }, skipLinks: false, caretBrowsing: false },
      cognitive: { stopAnimations: false, simplifyLayout: false, hideImages: false },
      adapted: { lineStripes: {
        background: { enabled: MODE === 'fond', colorA: '#FFF1BF', colorB: '#E4EEFB', opacity: 0.85 },
        text: { enabled: MODE === 'texte', colorA: '#1F2933', colorB: '#7A2E00' }
      } }
    };

    const ext = await cdp.send('Target.createTarget', { url: `chrome-extension://${id}/popup.html` });
    const sessExt = await cdp.send('Target.attachToTarget', { targetId: ext.targetId, flatten: true });
    await sleep(1200);
    await cdp.send('Runtime.evaluate', {
      expression: `(async () => { await chrome.storage.sync.set({ accessibilitySettings: ${JSON.stringify(reglages)} }); await chrome.storage.local.set({ isExtensionEnabled: true }); return 'ok'; })()`,
      awaitPromise: true
    }, sessExt.sessionId);
    await cdp.send('Target.closeTarget', { targetId: ext.targetId });

    await cdp.send('Page.reload', {}, sessionId);
    await sleep(5000);

    // Contexte isolé du script de contenu
    await cdp.send('Runtime.enable', {}, sessionId);
    await sleep(400);
    const ctx = cdp.events
      .filter((e) => e.method === 'Runtime.executionContextCreated' && e.sessionId === sessionId)
      .map((e) => e.params.context)
      .find((c) => (c.origin || '').startsWith('chrome-extension://'));

    if (!ctx) {
      const origines = cdp.events
        .filter((e) => e.method === 'Runtime.executionContextCreated')
        .map((e) => `${e.params.context.origin} | ${e.params.context.name || ''}`);
      console.log('Contextes vus :\n  ' + origines.join('\n  '));
      throw new Error('contexte du script de contenu introuvable (page chargée ?)');
    }

    const diag = await cdp.send('Runtime.evaluate', {
      contextId: ctx.id,
      returnByValue: true,
      expression: `(() => {
        const lignes = contentAppInstance._lignesDeLaPage();
        const canvas = document.getElementById('aias-line-stripes');
        const mes = [];
        for (let i = 0; i < Math.min(14, lignes.length); i++) {
          const l = lignes[i];
          const suivante = lignes[i + 1];
          mes.push({
            top: Math.round(l.top * 10) / 10,
            h: Math.round(l.height * 10) / 10,
            ecart: suivante ? Math.round((suivante.top - l.top) * 10) / 10 : null
          });
        }
        return JSON.stringify({
          dpr: window.devicePixelRatio,
          innerWidth: window.innerWidth,
          clientWidth: document.documentElement.clientWidth,
          scrollY: window.scrollY,
          scrollHeight: document.documentElement.scrollHeight,
          innerHeight: window.innerHeight,
          minTop: Math.round(Math.min(...lignes.map(l => l.top))),
          maxTop: Math.round(Math.max(...lignes.map(l => l.top))),
          visibles: lignes.filter(l => l.top + l.height > window.scrollY && l.top < window.scrollY + window.innerHeight).length,
          canvasBitmap: canvas ? canvas.width : null,
          canvasCss: canvas ? Math.round(canvas.getBoundingClientRect().width) : null,
          nbLignes: lignes.length,
          mesures: mes
        }, null, 1);
      })()`
    }, sessionId);
    console.log(diag.result.value);

    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    const fichier = path.join(OUT, 'diag-lignes.png');
    fs.writeFileSync(fichier, Buffer.from(shot.data, 'base64'));
    console.log('Capture :', fichier);
  } finally {
    try { cdp?.close(); } catch { /* ignore */ }
    try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
    await sleep(600);
    for (let i = 0; i < 4; i++) { try { fs.rmSync(PROFILE, { recursive: true, force: true }); break; } catch { await sleep(600); } }
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error('ERREUR :', e.message); process.exit(1); });
