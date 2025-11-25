// p:/All-Inclusive APPS/RGAA4All/js/background.js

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
    }
});