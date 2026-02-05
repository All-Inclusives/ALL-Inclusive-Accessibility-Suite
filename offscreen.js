// offscreen.js - Gère le chargement du modèle, la synthèse et la lecture audio.
import TTSPipeline from './js/tts.js';

// Crée un contexte audio une seule fois.
const audioContext = new AudioContext();

// --- Initialisation du Pipeline TTS ---
// L'instance est maintenant gérée entièrement dans ce document.
console.log('Offscreen document created. Initializing TTS pipeline...');
TTSPipeline.getInstance();


// --- Écoute des messages ---
// Écouteur centralisé des messages et réponses asynchrones
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    (async () => {
        try {
            if (message.action === 'execute-tts-offscreen') {
                await performTts();
                sendResponse({ status: 'ok' });
            } else if (message.action === 'play-audio-offscreen') {
                if (message.audioData) {
                    await playAudio(message.audioData);
                    sendResponse({ status: 'ok' });
                } else {
                    sendResponse({ status: 'error', data: { message: 'No audioData provided' } });
                }
            } else if (message.action === 'get-tts-status') {
                // Retourne le statut courant du pipeline TTS
                const tts = await TTSPipeline.getInstance();
                sendResponse({ status: tts.status || 'unloaded' });
            }
        } catch (err) {
            console.error('Offscreen message handler error:', err);
            sendResponse({ status: 'error', data: { message: err.message } });
        }
    })();

    return true; // Indique que sendResponse sera appelé de manière asynchrone
});

/**
 * Fonction principale pour la synthèse vocale.
 */
async function performTts() {
    // 1. Récupérer le texte sélectionné depuis l'onglet actif.
    const selectedText = await getSelectedTextFromActiveTab();
    if (!selectedText) {
        console.log('Offscreen: No text selected for TTS.');
        return;
    }

    // 2. Récupérer la langue préférée de l'utilisateur.
    const storageResult = await getAccessibilitySettings();
    const language = storageResult?.accessibilitySettings?.speech?.language || 'fr-fr';

    // 3. Lancer la synthèse.
    const tts = await TTSPipeline.getInstance();
    // Si le modèle n'est pas encore prêt, attend jusqu'à un timeout raisonnable
    const waitUntilReady = async (timeoutMs = 10000, intervalMs = 250) => {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            if (tts.status === 'ready') return true;
            await new Promise(r => setTimeout(r, intervalMs));
        }
        return tts.status === 'ready';
    };

    if (tts.status !== 'ready') {
        const ready = await waitUntilReady(10000, 250);
        if (!ready) {
            console.warn('Offscreen: TTS model not ready after waiting, synthesis aborted.');
            return;
        }
    }
    const audioData = await tts.synthesise(selectedText, language);

    // 4. Jouer l'audio si la synthèse a réussi.
    if (audioData) {
        console.log('Offscreen: Synthesis successful. Playing audio.');
        await playAudio(audioData);
    } else {
        console.error('Offscreen: TTS synthesis failed, no audio data to play.');
    }
}

/**
 * Récupère le texte sélectionné de l'onglet actuellement actif.
 * @returns {Promise<string|null>}
 */
async function getSelectedTextFromActiveTab() {
    // Les offscreen documents n'ont pas toujours accès à chrome.tabs.
    // Nous passons donc par le background qui relaie la requête vers le content script.
    return new Promise((resolve) => {
        try {
            chrome.runtime.sendMessage({ action: 'request-selected-text' }, (response) => {
                if (chrome.runtime.lastError) {
                    console.warn('Offscreen: request-selected-text failed:', chrome.runtime.lastError.message);
                    resolve(null);
                    return;
                }
                resolve(response?.selectedText || null);
            });
        } catch (err) {
            console.error('Offscreen: request-selected-text exception:', err);
            resolve(null);
        }
    });
}

/**
 * Récupère `accessibilitySettings` depuis chrome.storage.sync en promesse,
 * avec fallback si chrome.storage n'est pas disponible dans ce contexte.
 */
function getAccessibilitySettings() {
    return new Promise((resolve) => {
        try {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync && chrome.storage.sync.get) {
                chrome.storage.sync.get('accessibilitySettings', (result) => {
                    resolve(result || {});
                });
            } else {
                // Pas de storage accessible ici : retourne un objet vide
                resolve({});
            }
        } catch (err) {
            console.warn('Offscreen: could not access chrome.storage.sync:', err && err.message ? err.message : err);
            resolve({});
        }
    });
}


/**
 * Décode les données audio brutes (Float32Array) et les joue.
 * @param {Array<number>} rawAudioData - Le tableau de données audio à jouer.
 */
async function playAudio(rawAudioData) {
    try {
        // Assurez-vous que le contexte audio est en cours d'exécution (interagit avec l'utilisateur)
        if (audioContext.state === 'suspended') {
            await audioContext.resume();
        }

        const audioData = new Float32Array(rawAudioData);

        const buffer = audioContext.createBuffer(
            1,                      // Nombre de canaux (mono)
            audioData.length,       // Nombre de 'frames' ou d'échantillons
            16000                   // Taux d'échantillonnage pour mms-tts-fra
        );

        buffer.copyToChannel(audioData, 0);
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(audioContext.destination);
        source.start(0);

    } catch (error) {
        console.error('Error playing audio in offscreen document:', error);
    }
}

// --- Warmup audible pour indiquer que le service TTS est prêt ---
(async function warmupGreeting() {
    try {
        const tts = await TTSPipeline.getInstance();

        // Attend la disponibilité du modèle (jusqu'à 15s)
        const waitReady = async (timeoutMs = 15000, intervalMs = 250) => {
            const start = Date.now();
            while (Date.now() - start < timeoutMs) {
                if (tts.status === 'ready') return true;
                await new Promise(r => setTimeout(r, intervalMs));
            }
            return tts.status === 'ready';
        };

        const ready = await waitReady();
        if (!ready) return;

        // Récupère la langue préférée si disponible
        const storageResult = await getAccessibilitySettings();
        const language = storageResult?.accessibilitySettings?.speech?.language || 'fr-fr';

        // Message de warmup
        const warmupText = 'Bienvenue, prête à vous accompagner.';

        // Synthèse puis lecture
        const audioData = await tts.synthesise(warmupText, language);
        if (audioData) {
            await playAudio(audioData);
        }
    } catch (err) {
        // Pas fatal — ignore les erreurs de warmup
        console.warn('Offscreen warmup failed:', err && err.message ? err.message : err);
    }
})();
