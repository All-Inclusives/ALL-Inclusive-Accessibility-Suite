// Vérifie les lignes alternées sur une vraie page dense en notes de bas de page
// (les exposants sont le cas qui décalait l'alternance).
//
//   node tools/captures/test-wikipedia.mjs

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const EXT = path.join(ROOT, 'dist', 'chrome');
const OUT = path.join(ROOT, 'captures', 'test');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PROFILE = path.join(ROOT, 'captures', '.profil-wikipedia');
const PORT = 9341;
const URL_PAGE = 'https://fr.wikipedia.org/wiki/Dyslexie';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const pending = new Map();
    let id = 0;
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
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

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.rmSync(PROFILE, { recursive: true, force: true });
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--enable-unsafe-extension-debugging',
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

    const { targetId } = await cdp.send('Target.createTarget', { url: URL_PAGE });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await sleep(4000);

    const reglages = {
      schemaVersion: 2,
      vision: { fontSize: 1, contrast: 'normal', saturation: 'normal', highlightTitles: false, highlightLinks: false },
      reading: { fontFamily: 'default', letterSpacing: 0, lineHeight: 1.2, readingGuide: { enabled: false, height: 25, isFrame: false, color: '#0064FF', opacity: 0.3 } },
      mobility: { bigCursor: { enabled: false, color: '#000000', size: 1 }, focusIndicator: { enabled: false, color: '#ED7203', width: 4 }, skipLinks: false, caretBrowsing: false },
      cognitive: { stopAnimations: false, simplifyLayout: false, hideImages: false },
      adapted: { lineStripes: {
        background: { enabled: true, colorA: '#FFF1BF', colorB: '#E4EEFB', opacity: 0.85 },
        text: { enabled: false, colorA: '#1F2933', colorB: '#7A2E00' }
      } }
    };

    const ongletExtension = await cdp.send('Target.createTarget', { url: `chrome-extension://${id}/popup.html` });
    const sessExt = await cdp.send('Target.attachToTarget', { targetId: ongletExtension.targetId, flatten: true });
    await sleep(1200);
    await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        await chrome.storage.sync.set({ accessibilitySettings: ${JSON.stringify(reglages)} });
        await chrome.storage.local.set({ isExtensionEnabled: true });
        return 'ok';
      })()`, awaitPromise: true
    }, sessExt.sessionId);
    await cdp.send('Target.closeTarget', { targetId: ongletExtension.targetId });

    await cdp.send('Page.reload', {}, sessionId);
    await sleep(5000);

    const info = await cdp.send('Runtime.evaluate', {
      expression: 'JSON.stringify({ feuilles: document.querySelectorAll(\'style[id^="aias-style-"]\').length, canvas: !!document.getElementById("aias-line-stripes") })',
      returnByValue: true
    }, sessionId);
    console.log('État :', info.result.value);

    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    const fichier = path.join(OUT, 'wikipedia-fond.png');
    fs.writeFileSync(fichier, Buffer.from(shot.data, 'base64'));
    console.log('Capture :', fichier);
  } finally {
    try { cdp?.close(); } catch { /* ignore */ }
    try { spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
    await sleep(600);
    for (let i = 0; i < 4; i++) {
      try { fs.rmSync(PROFILE, { recursive: true, force: true }); break; } catch { await sleep(600); }
    }
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error('ERREUR :', e.message); process.exit(1); });
