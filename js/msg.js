// js/msg.js - Helper centralisé pour envoyer des messages runtime/tabs
export function genId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

export function now() {
    return new Date().toISOString();
}

export function compose(payload) {
    return Object.assign({ ts: now(), id: genId() }, payload);
}

export function sendRuntimeMessage(payload, callback) {
    try {
        chrome.runtime.sendMessage(compose(payload), callback);
    } catch (err) {
        // Best-effort: still attempt a raw send
        try { chrome.runtime.sendMessage(compose(payload), callback); } catch (e) {}
    }
}

export function sendTabMessage(tabId, payload, callback) {
    try {
        chrome.tabs.sendMessage(tabId, compose(payload), callback);
    } catch (err) {
        try { chrome.tabs.sendMessage(tabId, compose(payload), callback); } catch (e) {}
    }
}

// Expose globally for non-module scripts (popup.js)
try { window.Msg = { genId, now, compose, sendRuntimeMessage, sendTabMessage }; } catch (e) {}
