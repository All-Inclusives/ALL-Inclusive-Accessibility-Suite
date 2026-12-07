// p:/All-Inclusive APPS/RGAA4All/js/background.js

/**
 * Namespace d'API compatible Chrome / Firefox.
 * - Chrome (MV3) : `chrome.*` renvoie des promesses ; `browser` n'existe pas.
 * - Firefox : `chrome.*` ne gère que les callbacks, seul `browser.*` renvoie des promesses.
 * Règle : `api` pour tout appel attendu avec `await`, `chrome` pour les callbacks.
 */
const api = globalThis.browser ?? chrome;

/**
 * @returns {object} The default accessibility settings for the extension.
 * This object structure should be kept in sync with the one in popup.js.
 */
function getDefaultSettings() {
    return {
        vision: {
            fontSize: 1,
            contrast: 'normal',
            saturation: 'normal',
            highlightTitles: false,
            highlightLinks: false
        },
        reading: {
            fontFamily: 'default',
            letterSpacing: 0,
            lineHeight: 1.2,
            readingGuide: {
                enabled: false,
                height: 25, // en pixels
                isFrame: false,
                color: '#0064FF', // Bleu par défaut
                opacity: 0.3 // 30% d'opacité par défaut
            }
        },
        mobility: {
            bigCursor: {
                enabled: false,
                color: '#000000', // Noir par défaut
                size: 1 // 1: Normal, 2: Grand, 3: Très Grand
            },
            focusIndicator: {
                enabled: false,
                color: '#ED7203', // Orange par défaut
                width: 4 // en pixels
            },
            skipLinks: false,
            caretBrowsing: false
        },
        cognitive: {
            stopAnimations: false,
            simplifyLayout: false,
            hideImages: false
        },
        adapted: {
            lineStripes: {
                background: { enabled: false, colorA: '#FFF1BF', colorB: '#E4EEFB', opacity: 0.85 },
                text: { enabled: false, colorA: '#1F2933', colorB: '#7A2E00' }
            }
        }
    };
}

/**
 * Listens for the initial installation of the extension.
 * When the extension is installed, it sets up the default settings in storage.
 */
chrome.runtime.onInstalled.addListener((details) => {
    // The 'install' reason is triggered only on the first installation.
    if (details.reason === 'install') {
        console.log('All-Inclusive Accessibility Suite: Initializing default settings on first install.');
        // Save the default settings to synchronized storage.
        chrome.storage.sync.set({ accessibilitySettings: getDefaultSettings() });
        // Enable the extension by default on install
        chrome.storage.local.set({ isExtensionEnabled: true });
    }
});

/**
 * Toggles the extension's enabled state and updates the content script.
 */
async function toggleExtensionState() {
    const { isExtensionEnabled } = await api.storage.local.get('isExtensionEnabled');
    const newState = !isExtensionEnabled;
    await api.storage.local.set({ isExtensionEnabled: newState });

    // Notify the active tab to update its state
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) { // Utilise l'optional chaining pour plus de sécurité
        // Update icon and popup state for the specific tab
        if (newState) {
            await api.action.enable(tab.id);
        } else {
            await api.action.disable(tab.id);
        }

        chrome.tabs.sendMessage(tab.id, {
            action: 'set-enabled-state',
            enabled: newState
        });
    }

    return newState;
}


/**
 * Listens for the custom command from the manifest.
 */
chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'toggle-features') {
        console.log('Toggle features command received.');
        await toggleExtensionState();
    }
});