// p:/All-Inclusive APPS/RGAA4All/js/background.js
import TTSPipeline from './tts.js';

/**
 * =================================================================================
 * INITIALISATION ET GESTION DU MODÈLE TTS
 * =================================================================================
 */

// Initialise le pipeline TTS au démarrage du service worker.
// Le modèle commencera à se télécharger en arrière-plan.
TTSPipeline.getInstance();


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
    if (command === 'toggle-features') {
        await toggleExtensionState();
    } else if (command === 'execute-tts') {
        console.log('Execute TTS command received.');
        handleTtsRequest();
    }
});

// Écoute les messages provenant d'autres parties de l'extension (popup, content scripts).
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'get-tts-model-status') {
        // Le popup demande l'état actuel du modèle.
        const tts = TTSPipeline.instance;
        if (tts) {
            tts.updateStatus(tts.status); // Renvoie l'état actuel au popup
        }
        sendResponse({ status: 'sending_status' });
    }
    return true; // Indique que la réponse sera envoyée de manière asynchrone
});


/**
 * =================================================================================
 * LOGIQUE DE LA SYNTHÈSE VOCALE (TTS)
 * =================================================================================
 */

async function handleTtsRequest() {
    // 1. Récupérer le texte sélectionné depuis l'onglet actif.
    const selectedText = await getSelectedTextFromActiveTab();
    if (!selectedText) {
        console.log('No text selected for TTS.');
        return;
    }

    // 2. Récupérer la langue préférée de l'utilisateur.
    const { accessibilitySettings } = await chrome.storage.sync.get('accessibilitySettings');
    const language = accessibilitySettings?.speech?.language || 'fr-fr';

    // 3. Lancer la synthèse.
    const tts = await TTSPipeline.getInstance();
    const audioData = await tts.synthesise(selectedText, language);

    // 4. Jouer l'audio si la synthèse a réussi.
    if (audioData) {
        await playAudioOffscreen(audioData);
    } else {
        console.error('TTS synthesis failed, no audio data to play.');
    }
}

async function getSelectedTextFromActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return null;

    try {
        const response = await chrome.tabs.sendMessage(tab.id, { action: 'get-selected-text' });
        return response?.selectedText;
    } catch (error) {
        console.error('Could not get selected text:', error.message);
        return null;
    }
}

/**
 * =================================================================================
 * LECTURE AUDIO VIA L'API OFFSCREEN
 * =================================================================================
 */

let offscreenDocumentPath = 'offscreen.html';

async function hasOffscreenDocument() {
    // @ts-ignore
    if (chrome.runtime.getContexts) {
        const contexts = await chrome.runtime.getContexts({
            contextTypes: ['OFFSCREEN_DOCUMENT']
        });
        return !!contexts.length;
    } else {
        // Fallback pour les navigateurs qui ne supportent pas getContexts
        const clients = await self.clients.matchAll();
        for (const client of clients) {
            if (client.url.endsWith(offscreenDocumentPath)) {
                return true;
            }
        }
        return false;
    }
}

async function playAudioOffscreen(audioData) {
    if (!await hasOffscreenDocument()) {
        await chrome.offscreen.createDocument({
            url: offscreenDocumentPath,
            reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
            justification: 'Required to play synthesized audio.',
        });
    }

    // Envoie l'audio au document offscreen pour qu'il soit joué.
    chrome.runtime.sendMessage({
        action: 'play-audio-offscreen',
        audioData: audioData
    });
}


/**
 * =================================================================================
 * ANCIENNE LOGIQUE (CONSERVÉE)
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

async function toggleExtensionState() {
    const { isExtensionEnabled } = await chrome.storage.local.get({ isExtensionEnabled: true });
    const newState = !isExtensionEnabled;
    await chrome.storage.local.set({ isExtensionEnabled: newState });

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
        if (newState) {
            await chrome.action.enable(tab.id);
        } else {
            await chrome.action.disable(tab.id);
        }
        chrome.tabs.sendMessage(tab.id, { action: 'set-enabled-state', enabled: newState });
    }
    return newState;
}