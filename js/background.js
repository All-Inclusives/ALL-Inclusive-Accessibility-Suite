// p:/All-Inclusive APPS/RGAA4All/js/background.js

/**
 * =================================================================================
 * GESTION DE L'API OFFSCREEN
 * =================================================================================
 * Le document offscreen est maintenant responsable de toute la logique TTS
 * pour éviter les crashs de mémoire dans le service worker.
 */

let creating; // Promise pour éviter la création de documents multiples
async function setupOffscreenDocument(path) {
    // Vérifie s'il y a déjà un document offscreen
    const offscreenUrl = chrome.runtime.getURL(path);
    // @ts-ignore
    const existingContexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
        documentUrls: [offscreenUrl]
    });

    if (existingContexts.length > 0) {
        return;
    }

    // Crée le document offscreen
    if (creating) {
        await creating;
    } else {
        creating = chrome.offscreen.createDocument({
            url: path,
            reasons: [chrome.offscreen.Reason.USER_MEDIA],
            justification: 'Required for Text-to-Speech synthesis to avoid service worker memory limits.',
        });
        await creating;
        creating = null;
    }
}


/**
 * =================================================================================
 * GESTIONNAIRES D'ÉVÉNEMENTS DE L'EXTENSION
 * =================================================================================
 */

// Se déclenche à la première installation de l'extension.
chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        console.log('All-Inclusive Accessibility Suite: Initializing default settings.');
        chrome.storage.sync.set({ accessibilitySettings: getDefaultSettings() });
        chrome.storage.local.set({ isExtensionEnabled: true });
    }
});

// Écoute les commandes de raccourcis clavier définies dans le manifest.
chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'execute-tts') {
        console.log('Execute TTS command received. Passing to offscreen document.');
        
        // S'assure que le document offscreen est prêt, puis envoie le message
        await setupOffscreenDocument('offscreen.html');
        chrome.runtime.sendMessage({
            action: 'execute-tts-offscreen',
        });
    }
});

// Répond aux requêtes de statut du modèle TTS provenant du popup.
chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
    if (message && message.action === 'get-tts-model-status') {
        try {
            // S'assure que le document offscreen est créé
            await setupOffscreenDocument('offscreen.html');

            // Demande le statut au document offscreen
            chrome.runtime.sendMessage({ action: 'get-tts-status' }, (response) => {
                // Si aucune réponse, retourne un statut inconnu
                sendResponse(response || { status: 'unknown' });
            });
        } catch (err) {
            console.error('Error while retrieving TTS model status:', err);
            sendResponse({ status: 'error', data: { message: err.message } });
        }

        return true; // Indique que la réponse sera asynchrone
    }
});

// Télécharge un ensemble de fichiers du modèle depuis Hugging Face et les stocke dans Cache Storage
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message && message.action === 'download-remote-model') {
        (async () => {
            const modelId = message.modelId || 'Xenova/mms-tts-fra';
            const files = message.files || [
                'config.json',
                'preprocessor_config.json',
                'tokenizer.json',
                'tokenizer_config.json',
                'vocab.json',
                'added_tokens.json',
                'special_tokens_map.json',
                'quantize_config.json',
                'onnx/model_quantized.onnx',
                'onnx/model_fp16.onnx',
                'onnx/model.onnx'
            ];

            try {
                const cache = await caches.open('ai-models-v1');
                let completed = 0;
                for (const filePath of files) {
                    const url = `https://huggingface.co/${modelId}/resolve/main/${filePath}`;
                    try {
                        const resp = await fetch(url);
                        if (!resp.ok) {
                            console.warn('download-remote-model: failed to fetch', url, resp.status);
                            // notify progress with error for this file
                            chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'loading', data: { file: filePath, progress: Math.round((completed / files.length) * 100), error: resp.status } });
                            continue;
                        }
                        await cache.put(url, resp.clone());
                        completed++;
                        chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'loading', data: { file: filePath, progress: Math.round((completed / files.length) * 100) } });
                    } catch (err) {
                        console.error('download-remote-model: fetch error', url, err);
                        chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'loading', data: { file: filePath, progress: Math.round((completed / files.length) * 100), error: String(err && err.message ? err.message : err) } });
                    }
                }

                // Done
                chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'ready' });
                sendResponse({ status: 'ok', downloaded: completed });
            } catch (err) {
                console.error('download-remote-model failed:', err);
                chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'error', data: { message: String(err && err.message ? err.message : err) } });
                sendResponse({ status: 'error', message: String(err && err.message ? err.message : err) });
            }
        })();

        return true; // async response
    }
});

// Retourne la taille estimée des fichiers distants via HEAD
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message && message.action === 'get-remote-model-size') {
        (async () => {
            const modelId = message.modelId || 'Xenova/mms-tts-fra';
            const files = message.files || [
                'config.json',
                'preprocessor_config.json',
                'tokenizer.json',
                'tokenizer_config.json',
                'vocab.json',
                'added_tokens.json',
                'special_tokens_map.json',
                'quantize_config.json',
                'onnx/model_quantized.onnx',
                'onnx/model_fp16.onnx',
                'onnx/model.onnx'
            ];

            try {
                let total = 0;
                const details = [];
                for (const filePath of files) {
                    const url = `https://huggingface.co/${modelId}/resolve/main/${filePath}`;
                    try {
                        const resp = await fetch(url, { method: 'HEAD' });
                        if (!resp.ok) {
                            details.push({ file: filePath, ok: false, status: resp.status });
                            continue;
                        }
                        const len = resp.headers.get('content-length');
                        const n = len ? parseInt(len, 10) : null;
                        if (n) total += n;
                        details.push({ file: filePath, ok: true, size: n });
                    } catch (err) {
                        details.push({ file: filePath, ok: false, error: String(err && err.message ? err.message : err) });
                    }
                }

                sendResponse({ status: 'ok', totalBytes: total, details });
            } catch (err) {
                sendResponse({ status: 'error', message: String(err && err.message ? err.message : err) });
            }
        })();

        return true;
    }
});

// Permet à des contextes non-onglet (eg. offscreen document) de récupérer
// le texte sélectionné dans l'onglet actif via le content script.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message && message.action === 'request-selected-text') {
        (async () => {
            try {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                if (!tab || !tab.id) {
                    sendResponse({ selectedText: null, error: 'no-active-tab' });
                    return;
                }

                chrome.tabs.sendMessage(tab.id, { action: 'get-selected-text' }, (response) => {
                    if (chrome.runtime.lastError) {
                        console.warn('background: error sending message to content script:', chrome.runtime.lastError.message);
                        sendResponse({ selectedText: null, error: chrome.runtime.lastError.message });
                        return;
                    }
                    sendResponse(response || { selectedText: null });
                });
            } catch (err) {
                console.error('background: request-selected-text failed:', err);
                sendResponse({ selectedText: null, error: err && err.message });
            }
        })();

        return true; // indique une réponse asynchrone
    }
});

/**
 * =================================================================================
 * ANCIENNE LOGIQUE (CONSERVÉE POUR LA STRUCTURE)
 * =================================================================================
 */

function getDefaultSettings() {
    return {
        vision: { fontSize: 1, contrast: 'normal', saturation: 'normal', highlightTitles: false, highlightLinks: false },
        reading: { fontFamily: 'default', letterSpacing: 0, lineHeight: 1.2, readingGuide: { enabled: false, height: 25, isFrame: false, color: '#0064FF', opacity: 0.3 } },
        mobility: { bigCursor: { enabled: false, color: '#000000', size: 1 }, focusIndicator: { enabled: false, color: '#ED7203', width: 4 }, skipLinks: false, caretBrowsing: false },
        cognitive: { stopAnimations: false, simplifyLayout: false, hideImages: false },
        speech: { language: 'fr-fr' }
    };
}