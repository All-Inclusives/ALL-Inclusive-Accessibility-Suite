// offscreen.js - Gère le chargement du modèle, la synthèse et la lecture audio.
import TTSPipeline from './js/tts.js';
import { sendRuntimeMessage } from './js/msg.js';

// Crée un contexte audio une seule fois.
const audioContext = new AudioContext();

// --- Normalisation simple pour TTS (dates et nombres en français) ---
function numberToFrench(n) {
    n = Number(n);
    if (isNaN(n)) return String(n);
    if (n === 0) return 'zéro';

    const units = ['zéro','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze','treize','quatorze','quinze','seize'];
    const tensMap = {20:'vingt',30:'trente',40:'quarante',50:'cinquante',60:'soixante',80:'quatre-vingt'};

    if (n >= 1000000) return String(n); // fallback pour très grands nombres

    if (n >= 1000) {
        const thousands = Math.floor(n / 1000);
        const rem = n % 1000;
        const prefix = (thousands === 1) ? 'mille' : numberToFrench(thousands) + ' mille';
        return rem === 0 ? prefix : (prefix + ' ' + numberToFrench(rem));
    }

    if (n >= 100) {
        const hundreds = Math.floor(n / 100);
        const rem = n % 100;
        const prefix = (hundreds === 1) ? 'cent' : units[hundreds] + ' cent';
        return rem === 0 ? prefix : (prefix + ' ' + numberToFrench(rem));
    }

    if (n <= 16) return units[n];
    if (n < 20) return 'dix-' + units[n - 10];
    if (n < 70) {
        const ten = Math.floor(n / 10) * 10;
        const unit = n % 10;
        const tenWord = tensMap[ten] || '';
        if (unit === 0) return tenWord;
        if (unit === 1) return tenWord + ' et un';
        return tenWord + '-' + units[unit];
    }

    if (n < 80) {
        // 70-79 -> soixante-10..19
        return 'soixante-' + numberToFrench(n - 60);
    }

    // 80-99
    const rem = n - 80;
    if (rem === 0) return 'quatre-vingt';
    if (rem === 1) return 'quatre-vingt-un';
    return 'quatre-vingt-' + numberToFrench(rem);
}

function normalizeForTTS(text, lang) {
    if (!text || typeof text !== 'string') return text;
    // Pour l'instant, on gère la normalisation pour le français uniquement
    if (!lang || !lang.toLowerCase().startsWith('fr')) return text;

    // Normaliser les dates dd/mm/yyyy ou dd-mm-yyyy
    const monthsFR = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
    text = text.replace(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/g, (m, day, mon, year) => {
        const d = parseInt(day, 10);
        const mNum = parseInt(mon, 10);
        let yNum = parseInt(year, 10);
        if (year.length === 2) { yNum += (yNum < 50 ? 2000 : 1900); }
        const dayWord = numberToFrench(d);
        const monthWord = monthsFR[(mNum - 1) >= 0 && (mNum - 1) < 12 ? (mNum - 1) : 0];
        const yearWord = numberToFrench(yNum);
        return `${dayWord} ${monthWord} ${yearWord}`;
    });

    // Remplacer les nombres isolés (jusqu'à 6 chiffres) par leur forme en toutes lettres
    text = text.replace(/\b\d{1,6}\b/g, (m) => {
        // éviter de transformer des années qui viennent d'être traitées deux fois
        return numberToFrench(m);
    });

    return text;
}

// --- Initialisation du Pipeline TTS ---
// L'instance est maintenant gérée entièrement dans ce document.
console.log('Offscreen document created. Initializing TTS pipeline...');
TTSPipeline.getInstance();

// --- Fetch interceptor for local model paths ---
// Lorsque transformers.js tente de charger des fichiers via des chemins locaux
// commençant par `/models/Xenova/mms-tts-fra/...`, on redirige la requête
// vers l'URL Hugging Face équivalente et on tente de servir la réponse
// depuis le cache `ai-models-v1` si disponible. Cela permet d'utiliser
// les fichiers téléchargés par le bouton sans nécessiter qu'ils figurent
// physiquement dans le dossier `models/` de l'extension.
(function installModelFetchInterceptor() {
    try {
        const originalFetch = window.fetch.bind(window);
        window.fetch = async (input, init) => {
            try {
                const requestUrl = (typeof input === 'string') ? input : (input && input.url) || '';
                // Ne rien faire pour les URLs absolues Hugging Face (évite les boucles)
                if (requestUrl.includes('https://huggingface.co/')) {
                    return originalFetch(input, init);
                }

                // Intercepte les chemins locaux vers n'importe quel modèle MMS TTS (ex: /models/Xenova/mms-tts-eng/...)
                // Regex pour capturer le modelId (ex: Xenova/mms-tts-fra) et le chemin relatif
                const match = requestUrl.match(/\/models\/(Xenova\/mms-tts-[a-z]{3})\/(.+)$/);
                
                if (match) {
                    const modelId = match[1];
                    const relativePath = match[2];
                    const hfUrl = `https://huggingface.co/${modelId}/resolve/main/${relativePath}`;

                    // Cherche dans le cache 'ai-models-v1' une réponse préalablement stockée
                    try {
                        const cache = await caches.open('ai-models-v1');
                        const cached = await cache.match(hfUrl);
                        if (cached) {
                            console.log('offscreen: serving model file from cache for', relativePath);
                            return cached.clone();
                        }
                    } catch (cErr) {
                        console.warn('offscreen: cache lookup failed:', cErr && cErr.message ? cErr.message : cErr);
                    }

                    // Sinon, tente de récupérer depuis Hugging Face
                    console.log('offscreen: fetching model file from HF as fallback for', relativePath);
                    return originalFetch(hfUrl, init);
                }

            } catch (err) {
                console.warn('offscreen: model fetch interceptor error:', err && err.message ? err.message : err);
            }

            return originalFetch(input, init);
        };
    } catch (err) {
        console.warn('offscreen: could not install fetch interceptor:', err && err.message ? err.message : err);
    }
})();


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

    // Normaliser le texte avant synthèse (améliore la prononciation des dates et nombres)
    let normalizedText = selectedText;
    try {
        normalizedText = normalizeForTTS(selectedText, language);
        if (normalizedText !== selectedText) {
            console.log('Offscreen: Normalized text for TTS:', normalizedText);
        }
    } catch (e) {
        console.warn('Offscreen: normalization failed, using original text:', e && e.message ? e.message : e);
        normalizedText = selectedText;
    }

    // 3. Lancer la synthèse.
    const tts = await TTSPipeline.getInstance();
    
    // Charge le modèle correspondant à la langue si ce n'est pas déjà fait
    await tts.load(language);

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
    const audioData = await tts.synthesise(normalizedText, language);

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
            sendRuntimeMessage({ action: 'request-selected-text' }, (response) => {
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
        // Récupère la langue préférée
        const storageResult = await getAccessibilitySettings();
        const language = storageResult?.accessibilitySettings?.speech?.language || 'fr-fr';

        // Lance le chargement (silencieux si déjà chargé)
        await tts.load(language);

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
