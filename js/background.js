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
                height: 25,
                isFrame: false
            }
        },
        mobility: {
            bigCursor: false,
            focusIndicator: false,
            skipLinks: false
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
        console.log('WebYes Accessibility Suite: Initializing default settings on first install.');
        // Save the default settings to synchronized storage.
        chrome.storage.sync.set({ accessibilitySettings: getDefaultSettings() });
    }
});