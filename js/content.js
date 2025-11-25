// js/content.js - New content

console.log("WebYes Accessibility Suite: Content script injected and starting.");

class ContentScriptApp {
    constructor() {
        console.log("ContentScriptApp constructor called.");
        this.currentAppliedSettings = {};
        this._activeDynamicStyles = {}; // Initialize here, before _initializeDynamicStyles()
        this.readingGuideMouseMoveHandler = null; // Handler for the reading guide
        this._initializeDynamicStyles();
    }

    _initializeDynamicStyles() {
        console.log("ContentScriptApp: _initializeDynamicStyles called.");
        let styleTag = document.getElementById('web-yes-accessibility-dynamic-styles');
        if (!styleTag) {
            styleTag = document.createElement('style');
            styleTag.id = 'web-yes-accessibility-dynamic-styles';
            document.head.appendChild(styleTag);
            console.log("ContentScriptApp: Injected new dynamic style tag.");
        } else {
            console.log("ContentScriptApp: Re-using existing dynamic style tag.");
        }
        this.dynamicStyleTag = styleTag;
        this._injectFontFaces(); // Inject font-faces when dynamic styles are initialized
    }

    _injectFontFaces() {
        console.log("ContentScriptApp: _injectFontFaces called. Attempting to inject font-face rules.");
        const fontFaces = `
            @font-face {
                font-family: 'OpenDyslexic-Regular';
                src: url('${chrome.runtime.getURL('assets/fonts/OpenDyslexic-Regular.woff2')}') format('woff2');
                font-weight: normal;
                font-style: normal;
            }
            @font-face {
                font-family: 'OpenDyslexic-Bold';
                src: url('${chrome.runtime.getURL('assets/fonts/OpenDyslexic-Bold.woff2')}') format('woff2');
                font-weight: bold;
                font-style: normal;
            }
            @font-face {
                font-family: 'OpenDyslexic-Italic';
                src: url('${chrome.runtime.getURL('assets/fonts/OpenDyslexic-Italic.woff2')}') format('woff2');
                font-weight: normal;
                font-style: italic;
            }
            @font-face {
                font-family: 'OpenDyslexic-BoldItalic';
                src: url('${chrome.runtime.getURL('assets/fonts/OpenDyslexic-BoldItalic.woff2')}') format('woff2');
                font-weight: bold;
                font-style: italic;
            }
            @font-face {
                font-family: 'OpenDyslexicAlta-Regular';
                src: url('${chrome.runtime.getURL('assets/fonts/OpenDyslexicAlta-Regular.woff2')}') format('woff2');
                font-weight: normal;
                font-style: normal;
            }
            @font-face {
                font-family: 'OpenDyslexicAlta-Bold';
                src: url('${chrome.runtime.getURL('assets/fonts/OpenDyslexicAlta-Bold.woff2')}') format('woff2');
                font-weight: bold;
                font-style: normal;
            }
            @font-face {
                font-family: 'OpenDyslexicAlta-Italic';
                src: url('${chrome.runtime.getURL('assets/fonts/OpenDyslexicAlta-Italic.woff2')}') format('woff2');
                font-weight: normal;
                font-style: italic;
            }
            @font-face {
                font-family: 'OpenDyslexicAlta-BoldItalic';
                src: url('${chrome.runtime.getURL('assets/fonts/OpenDyslexicAlta-BoldItalic.woff2')}') format('woff2');
                font-weight: bold;
                font-style: italic;
            }
            @font-face {
                font-family: 'OpenDyslexicMono-Regular';
                src: url('${chrome.runtime.getURL('assets/fonts/OpenDyslexicMono-Regular.woff2')}') format('woff2');
                font-weight: normal;
                font-style: normal;
            }
        `;
        // Inject these font-faces as part of the dynamic styles
        this._updateDynamicStyle('fontFaces', fontFaces);
        console.log("ContentScriptApp: Font-face rules injected.");
    }

    _updateDynamicStyle(id, cssRule) {
        console.log(`ContentScriptApp: Updating dynamic style for ID: ${id}. Rule: ${cssRule}`);
        this._activeDynamicStyles[id] = cssRule;
        this._rebuildDynamicStyles();
    }

    _removeDynamicStyle(id) {
        console.log(`ContentScriptApp: Removing dynamic style for ID: ${id}`);
        delete this._activeDynamicStyles[id];
        this._rebuildDynamicStyles();
    }

    _rebuildDynamicStyles() {
        if (this.dynamicStyleTag) {
            this.dynamicStyleTag.textContent = Object.values(this._activeDynamicStyles).join('\n');
            console.log("ContentScriptApp: Dynamic styles rebuilt. Current styles:", this.dynamicStyleTag.textContent);
        }
    }

    _applyFilters() {
        console.log("ContentScriptApp: _applyFilters called.");
        const { contrast, saturation } = this.currentAppliedSettings.vision || {};
        let filterParts = [];

        if (contrast === 'dark') {
            filterParts.push('invert(1) hue-rotate(180deg)');
        } else if (contrast === 'light') {
            filterParts.push('invert(0.8) contrast(1.5)');
        } else if (contrast === 'high') {
            filterParts.push('contrast(2)');
        }

        if (saturation === 'high') {
            filterParts.push('saturate(200%)');
        } else if (saturation === 'low') {
            filterParts.push('saturate(50%)');
        } else if (saturation === 'monochrome') {
            filterParts.push('grayscale(100%)');
        }

        document.body.style.filter = filterParts.length > 0 ? filterParts.join(' ') : 'none';
        console.log("ContentScriptApp: Applied filter:", document.body.style.filter);
    }

    _applyFontSize(value) {
        console.log("ContentScriptApp: _applyFontSize called with value:", value);
        document.body.style.fontSize = `${value * 100}%`;
        console.log("ContentScriptApp: Applied font size:", document.body.style.fontSize);
    }

    _applyFontFamily(value) {
        console.log("ContentScriptApp: _applyFontFamily called with value:", value);
        let fontFamilyValue;
        if (value && value !== 'default') {
            fontFamilyValue = (value === 'dyslexia') ? "'OpenDyslexic-Regular', sans-serif" : `'${value}', sans-serif`;
            this._updateDynamicStyle('fontFamily', `body, body * { font-family: ${fontFamilyValue} !important; }`);
        } else {
            this._removeDynamicStyle('fontFamily');
        }
    }

    _applyLetterSpacing(value) {
        console.log("ContentScriptApp: _applyLetterSpacing called with value:", value);
        if (typeof value === 'number') {
            document.body.style.letterSpacing = `${value}px`;
        } else {
            document.body.style.letterSpacing = 'normal';
        }
        console.log("ContentScriptApp: Applied letter spacing:", document.body.style.letterSpacing);
    }

    _applyLineHeight(value) {
        console.log("ContentScriptApp: _applyLineHeight called with value:", value);
        if (typeof value === 'number') {
            document.body.style.lineHeight = `${value}`;
        } else {
            document.body.style.lineHeight = 'normal';
        }
        console.log("ContentScriptApp: Applied line height:", document.body.style.lineHeight);
    }

    _applyHighlightTitles(enabled) {
        console.log("ContentScriptApp: _applyHighlightTitles called with enabled:", enabled);
        if (enabled) {
            this._updateDynamicStyle('highlightTitles', 'h1, h2, h3, h4, h5, h6 { background-color: yellow !important; padding: 2px !important; }');
        } else {
            this._removeDynamicStyle('highlightTitles');
        }
    }

    _applyHighlightLinks(enabled) {
        console.log("ContentScriptApp: _applyHighlightLinks called with enabled:", enabled);
        if (enabled) {
            this._updateDynamicStyle('highlightLinks', 'a { outline: 2px solid blue !important; }');
        } else {
            this._removeDynamicStyle('highlightLinks');
        }
    }

    _applyReadingGuide(guideSettings) {
        console.log("ContentScriptApp: _applyReadingGuide called with settings:", guideSettings);
        const enabled = guideSettings.enabled;
        const height = guideSettings.height || 25;
        const isFrame = guideSettings.isFrame || false;

        const guideIdTop = 'web-yes-reading-guide-top';
        const guideIdBottom = 'web-yes-reading-guide-bottom';
        let guideTop = document.getElementById(guideIdTop);
        let guideBottom = document.getElementById(guideIdBottom);
        
        if (enabled) {
            // Create elements if they don't exist
            if (!guideTop) {
                guideTop = document.createElement('div');
                guideTop.id = guideIdTop;
                document.body.appendChild(guideTop);
            }
            if (isFrame && !guideBottom) {
                guideBottom = document.createElement('div');
                guideBottom.id = guideIdBottom;
                document.body.appendChild(guideBottom);
            }

            const commonStyle = `
                {
                    position: fixed;
                    width: 100%;
                    left: 0;
                    z-index: 2147483647; /* Max z-index */
                    pointer-events: none; /* Allows clicking through the guide */
                    transition: top 0.05s ease-out; /* Smooth movement */
                }
            `;

            let guideStyle;
            if (isFrame) {
                // Frame mode: two semi-transparent overlays
                guideStyle = `
                    #${guideIdTop}, #${guideIdBottom} ${commonStyle}
                    #${guideIdTop} {
                        top: -100vh; /* Initially hidden */
                        height: 100vh;
                        background-color: rgba(0, 0, 0, 0.5);
                    }
                    #${guideIdBottom} {
                        top: 100vh; /* Initially hidden */
                        height: 100vh;
                        background-color: rgba(0, 0, 0, 0.5);
                    }
                `;
            } else {
                // Line mode: one colored band
                guideStyle = `
                    #${guideIdTop} ${commonStyle}
                    #${guideIdTop} {
                        top: -100px; /* Initially hidden */
                        height: ${height}px;
                        background-color: rgba(0, 100, 255, 0.3);
                        border-top: 1px solid rgba(0, 0, 0, 0.4);
                        border-bottom: 1px solid rgba(0, 0, 0, 0.4);
                    }
                `;
            }
            this._updateDynamicStyle('readingGuide', guideStyle);

            this.readingGuideMouseMoveHandler = (e) => {
                if (isFrame) {
                    guideTop.style.top = `${e.clientY - (height / 2) - guideTop.offsetHeight}px`;
                    guideBottom.style.top = `${e.clientY + (height / 2)}px`;
                } else {
                    guideTop.style.top = `${e.clientY - (guideTop.offsetHeight / 2)}px`;
                }
            };
            document.addEventListener('mousemove', this.readingGuideMouseMoveHandler);
        } else {
            // Cleanup for both modes
            if (this.readingGuideMouseMoveHandler) {
                document.removeEventListener('mousemove', this.readingGuideMouseMoveHandler);
                this.readingGuideMouseMoveHandler = null;
            }
            if (guideTop) guideTop.remove();
            if (guideBottom) guideBottom.remove();
            this._removeDynamicStyle('readingGuide'); // Clean up styles
        }

        // If mode changed from frame to line, remove the bottom guide if it exists
        if (guideBottom && !isFrame) {
            guideBottom.remove();
        }
    }

    _applyBigCursor(enabled) {
        console.log("ContentScriptApp: _applyBigCursor called with enabled:", enabled);
        if (enabled) {
            this._updateDynamicStyle('bigCursor', 'body { cursor: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'32\' height=\'32\' viewBox=\'0 0 24 24\'%3E%3Cpath fill=\'black\' d=\'M10 20v-6H4v-4h6V4h4v6h6v4h-6v6h-4z\'/%3E%3C/svg%3E") 12 12, auto !important; }');
        } else {
            this._removeDynamicStyle('bigCursor');
        }
    }

    _applyFocusIndicator(enabled) {
        console.log("ContentScriptApp: _applyFocusIndicator called with enabled:", enabled);
        if (enabled) {
            this._updateDynamicStyle('focusIndicator', '*:focus { outline: 3px solid red !important; outline-offset: 2px !important; }');
        } else {
            this._removeDynamicStyle('focusIndicator');
        }
    }

    _applySkipLinks(enabled) {
        // This is a complex feature that usually involves injecting skip links into the DOM.
        // For simplicity, we'll just log that it's enabled/disabled.
        console.log(`ContentScriptApp: Skip Links ${enabled ? 'enabled' : 'disabled'}`);
        // A full implementation would involve:
        // 1. Identifying main content sections.
        // 2. Injecting hidden skip links at the top of the page.
        // 3. Managing their visibility on focus.
        if (enabled) {
            this._updateDynamicStyle('skipLinks', '.skip-link { /* Add styles to make them visible on focus */ }');
            // Potential code to inject skip links
        } else {
            this._removeDynamicStyle('skipLinks');
            // Potential code to remove injected skip links
        }
    }

    _applyStopAnimations(enabled) {
        console.log("ContentScriptApp: _applyStopAnimations called with enabled:", enabled);
        if (enabled) {
            this._updateDynamicStyle('stopAnimations', '* { animation-duration: 0s !important; transition-duration: 0s !important; scroll-behavior: auto !important; }');
        } else {
            this._removeDynamicStyle('stopAnimations');
        }
    }

    _applySimplifyLayout(enabled) {
        console.log("ContentScriptApp: _applySimplifyLayout called with enabled:", enabled);
        if (enabled) {
            this._updateDynamicStyle('simplifyLayout', 'body * { max-width: 100% !important; flex-basis: auto !important; margin: 0 auto !important; padding: 0 !important; }');
        } else {
            this._removeDynamicStyle('simplifyLayout');
        }
    }

    _applyHideImages(enabled) {
        console.log("ContentScriptApp: _applyHideImages called with enabled:", enabled);
        if (enabled) {
            this._updateDynamicStyle('hideImages', 'img, picture, svg, video, audio { display: none !important; }');
        } else {
            this._removeDynamicStyle('hideImages');
        }
    }

    async applySetting(setting, value) {
        console.log(`ContentScriptApp: Applying setting: ${setting}, value: ${value}. Current settings:`, this.currentAppliedSettings);
        
        // CRITICAL FIX: Ensure settings are loaded before applying a single change.
        // This prevents a race condition where settings are not loaded yet.
        if (Object.keys(this.currentAppliedSettings).length === 0) {
            await this.loadAndApplyAllSettings();
        }

        // Update current applied settings
        // This part needs to map the flat setting name to its nested path in currentAppliedSettings
        const settingPathMap = {
            'fontSize': ['vision', 'fontSize'],
            'contrast': ['vision', 'contrast'],
            'saturation': ['vision', 'saturation'],
            'highlightTitles': ['vision', 'highlightTitles'],
            'highlightLinks': ['vision', 'highlightLinks'],
            'fontFamily': ['reading', 'fontFamily'],
            'letterSpacing': ['reading', 'letterSpacing'],
            'lineHeight': ['reading', 'lineHeight'], // Note: readingGuide is a toggle for an object, handled differently
            'readingGuide': ['reading', 'readingGuide', 'enabled'],
            'readingGuideHeight': ['reading', 'readingGuide', 'height'],
            'readingGuideMode': ['reading', 'readingGuide', 'isFrame'],
            'bigCursor': ['mobility', 'bigCursor'],
            'focusIndicator': ['mobility', 'focusIndicator'],
            'skipLinks': ['mobility', 'skipLinks'],
            'stopAnimations': ['cognitive', 'stopAnimations'],
            'simplifyLayout': ['cognitive', 'simplifyLayout'],
            'hideImages': ['cognitive', 'hideImages']
        };

        const path = settingPathMap[setting];
        if (path) {
            this.setNestedProperty(this.currentAppliedSettings, path.join('.'), value);
        }


        switch (setting) {
            case 'fontSize':
                this._applyFontSize(value);
                break;
            case 'contrast':
            case 'saturation':
                this._applyFilters(); // Re-apply all filters when contrast or saturation changes
                break;
            case 'highlightTitles':
                this._applyHighlightTitles(value);
                break;
            case 'highlightLinks':
                this._applyHighlightLinks(value);
                break;
            case 'fontFamily':
                this._applyFontFamily(value);
                break;
            case 'letterSpacing':
                this._applyLetterSpacing(value);
                break;
            case 'lineHeight':
                this._applyLineHeight(value);
                break;
            case 'readingGuide':
            case 'readingGuideHeight':
            case 'readingGuideMode':
                this._applyReadingGuide(this.currentAppliedSettings.reading.readingGuide);
                break;
            case 'bigCursor':
                this._applyBigCursor(value);
                break;
            case 'focusIndicator':
                this._applyFocusIndicator(value);
                break;
            case 'skipLinks':
                this._applySkipLinks(value);
                break;
            case 'stopAnimations':
                this._applyStopAnimations(value);
                break;
            case 'simplifyLayout':
                this._applySimplifyLayout(value);
                break;
            case 'hideImages':
                this._applyHideImages(value);
                break;
            default:
                console.warn(`ContentScriptApp: Unknown setting: ${setting}`);
        }
    }

    setNestedProperty(obj, path, value) {
        const keys = path.split('.');
        let current = obj;
        for (let i = 0; i < keys.length - 1; i++) {
            if (!current[keys[i]]) current[keys[i]] = {};
            current = current[keys[i]];
        }
        current[keys[keys.length - 1]] = value;
    }

    applyAllSettings(settings) {
        console.log('ContentScriptApp: Applying all settings:', settings);
        this.currentAppliedSettings = { ...settings }; // Store all settings

        this._applyFontSize(settings.vision.fontSize);
        this._applyFilters(); // Apply combined filters
        this._applyFontFamily(settings.reading.fontFamily);
        this._applyLetterSpacing(settings.reading.letterSpacing);
        this._applyLineHeight(settings.reading.lineHeight);
        this._applyHighlightTitles(settings.vision.highlightTitles);
        this._applyHighlightLinks(settings.vision.highlightLinks);
        this._applyReadingGuide(settings.reading.readingGuide || { enabled: false, height: 25, isFrame: false });
        this._applyBigCursor(settings.mobility.bigCursor);
        this._applyFocusIndicator(settings.mobility.focusIndicator);
        this._applySkipLinks(settings.mobility.skipLinks);
        this._applyStopAnimations(settings.cognitive.stopAnimations);
        this._applySimplifyLayout(settings.cognitive.simplifyLayout);
        this._applyHideImages(settings.cognitive.hideImages);
    }

    resetAllSettings() {
        console.log('ContentScriptApp: Resetting all settings.');
        // Reset all body styles
        document.body.style.fontSize = '';
        document.body.style.filter = '';
        document.body.style.fontFamily = '';
        document.body.style.letterSpacing = '';
        document.body.style.lineHeight = '';

        // Clear all dynamic styles
        this._activeDynamicStyles = {};
        this._injectFontFaces(); // Re-inject font faces as they are cleared too
        this._rebuildDynamicStyles();
        
        // Reset skip links if they were injected
        // (Implementation dependent, would remove injected elements)

        this.currentAppliedSettings = {};
    }

    _resetReadingGuide() {
        // Ensure reading guide is properly removed on reset
        this._applyReadingGuide({ enabled: false, height: 25, isFrame: false });
    }

    async loadAndApplyAllSettings() {
        return new Promise(resolve => {
            chrome.storage.sync.get(['accessibilitySettings'], (result) => {
                if (result.accessibilitySettings) {
                    this.applyAllSettings(result.accessibilitySettings);
                }
                resolve();
            });
        });
    }
}

let contentAppInstance = new ContentScriptApp();

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Content script received message:', request);
    if (request.action === 'applySetting') {
        contentAppInstance.applySetting(request.setting, request.value).then(() => sendResponse({ status: 'Setting applied.' }));
    } else if (request.action === 'applyAllSettings') {
        contentAppInstance.applyAllSettings(request.settings);
    } else if (request.action === 'resetAllSettings') {
        contentAppInstance.resetAllSettings();
        contentAppInstance._resetReadingGuide(); // Explicitly reset the guide
    }
    // Acknowledge receipt of the message
    // For async applySetting, response is sent in the .then() block
    return true; // Indicates an asynchronous response.
});

// Immediately apply settings on injection if they are already stored
// This ensures that if a user navigates to a new page, existing settings are applied.
console.log("Content script: Initializing and applying stored settings on page load.");
contentAppInstance.loadAndApplyAllSettings();