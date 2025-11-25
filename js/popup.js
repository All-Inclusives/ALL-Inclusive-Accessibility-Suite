class AccessibilityPopup {
    constructor() {
        console.log('AccessibilityPopup constructor called.');
        this.currentSettings = {};
        this.init();
    }

    async init() {
        console.log('AccessibilityPopup init method called.');
        await this.loadSettings();
        console.log('loadSettings completed.');
        this.populateFontSelector(); // Populate font selector on init
        this.setupEventListeners();
        console.log('setupEventListeners completed.');
        this.updateUI();
        console.log('updateUI completed.');
    }

    async loadSettings() {
        console.log('loadSettings called.');
        return new Promise((resolve) => {
            chrome.storage.sync.get(['accessibilitySettings'], (result) => {
                this.currentSettings = result.accessibilitySettings || this.getDefaultSettings();
                console.log('Settings loaded:', this.currentSettings);
                resolve();
            });
        });
    }

    async saveSettings() {
        return new Promise((resolve) => {
            chrome.storage.sync.set({
                accessibilitySettings: this.currentSettings
            }, resolve);
        });
    }

    getDefaultSettings() {
        return {
            vision: {
                fontSize: 1,
                contrast: 'normal',
                saturation: 'normal',
                highlightTitles: false,
                highlightLinks: false
            },
            reading: {
                fontFamily: 'default', // Set default font
                letterSpacing: 0,
                lineHeight: 1.2,
                readingGuide: {
                    enabled: false,
                    height: 25, // Default height in pixels
                    isFrame: false // Default mode is 'line'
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

    setupEventListeners() {
        console.log('setupEventListeners called.');
        // Navigation par catégories
        document.querySelectorAll('.category-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.switchCategory(e.target.dataset.category);
            });
        });

        // Espacement des lettres
        document.getElementById('letterSpacingSlider').addEventListener('input', (e) => {
            this.updateLetterSpacing(e.target.value);
        });

        // Hauteur de ligne
        document.getElementById('lineHeightSlider').addEventListener('input', (e) => {
            this.updateLineHeight(e.target.value);
        });

        // Hauteur du guide de lecture
        document.getElementById('readingGuideHeightSlider').addEventListener('input', (e) => {
            this.updateReadingGuideHeight(e.target.value);
        });

        // Taille de police
        document.getElementById('fontSizeSlider').addEventListener('input', (e) => {
            this.updateFontSize(e.target.value);
        });

        // Boutons de taille
        document.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = e.target.dataset.action;
                this.handleSizeAction(action);
            });
        });

        // Contraste
        document.querySelectorAll('.contrast-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.setContrast(e.target.dataset.contrast, e);
            });
        });

        // Saturation
        document.querySelectorAll('.saturation-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.setSaturation(e.target.dataset.saturation, e);
            });
        });

        // Font selection buttons (Default, Dyslexia)
        document.querySelectorAll('.font-selection-group > .font-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const font = e.target.dataset.font;
                this.setFontFamily(font, e.target);
                // Hide OpenDyslexic selector if another font is chosen
                document.getElementById('fontSelector').classList.add('hidden');
                document.getElementById('fontSelector').value = ""; // Reset dropdown
            });
        });

        // OpenDyslexic button to toggle dropdown visibility
        const openDyslexicButton = document.getElementById('openDyslexicButton');
        const fontSelector = document.getElementById('fontSelector');
        
        if (openDyslexicButton && fontSelector) {
            openDyslexicButton.addEventListener('click', () => {
                fontSelector.classList.toggle('hidden');
                if (!fontSelector.classList.contains('hidden') && fontSelector.options.length === 1) { // Check if only placeholder exists
                    this.populateFontSelector(); // Populate if visible and empty
                }
            });

            // Event listener for font selector changes
            fontSelector.addEventListener('change', (e) => {
                const selectedFont = e.target.value;
                if (selectedFont) {
                    this.setFontFamily(selectedFont, openDyslexicButton);
                }
            });
        }
        
        // Toggles
        document.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            checkbox.addEventListener('change', (e) => {
                this.handleToggleChange(e.target.id, e.target.checked);
            });
        });

        // Boutons globaux
        document.getElementById('resetAll').addEventListener('click', () => {
            this.resetAllSettings();
        });

        document.getElementById('applyAll').addEventListener('click', () => {
            this.applyAllSettings();
        });

        // Paramètres
        document.getElementById('settingsButton').addEventListener('click', () => {
            chrome.runtime.openOptionsPage();
        });
    }

    populateFontSelector() {
        const fontSelector = document.getElementById('fontSelector');
        const openDyslexicFonts = [
            "OpenDyslexic-Regular",
            "OpenDyslexic-Bold",
            "OpenDyslexic-Italic",
            "OpenDyslexic-BoldItalic",
            "OpenDyslexicAlta-Regular",
            "OpenDyslexicAlta-Bold",
            "OpenDyslexicAlta-Italic",
            "OpenDyslexicAlta-BoldItalic",
            "OpenDyslexicMono-Regular"
        ];
        
        // Clear existing options, keep the first "Choisir une police"
        while (fontSelector.options.length > 1) {
            fontSelector.remove(1);
        }

        openDyslexicFonts.forEach(font => {
            const option = document.createElement('option');
            option.value = font;
            option.textContent = font.replace(/-/g, ' ').replace(/OpenDyslexic(Alta)?(Mono)?/, 'OpenDyslexic $1 $2 ').trim(); // Format for display
            fontSelector.appendChild(option);
        });
    }

    setFontFamily(font, targetElement) {
        // Remove active class from all font buttons first
        document.querySelectorAll('.font-selection-group button').forEach(btn => btn.classList.remove('active'));
        // Add active class to the current selected element (button or openDyslexicButton)
        if (targetElement) {
            targetElement.classList.add('active');
        }

        this.currentSettings.reading.fontFamily = font;
        this.applySetting('fontFamily', font);
    }

    switchCategory(category) {
        // Mettre à jour les boutons de navigation
        document.querySelectorAll('.category-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-category="${category}"]`).classList.add('active');

        // Afficher le contenu de la catégorie
        document.querySelectorAll('.category-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(`${category}-content`).classList.add('active');

        // Hide font selector if switching categories
        document.getElementById('fontSelector').classList.add('hidden');
        document.getElementById('fontSelector').value = "";
    }

    updateLetterSpacing(spacing) {
        const value = parseFloat(spacing).toFixed(2);
        document.getElementById('letterSpacingValue').textContent = `${value}px`;
        this.currentSettings.reading.letterSpacing = parseFloat(value);
        this.applySetting('letterSpacing', parseFloat(value));
    }

    updateLineHeight(height) {
        const value = parseFloat(height).toFixed(2);
        document.getElementById('lineHeightValue').textContent = `${value}`;
        this.currentSettings.reading.lineHeight = parseFloat(value);
        this.applySetting('lineHeight', parseFloat(value));
    }

    updateReadingGuideHeight(height) {
        const value = parseInt(height, 10);
        document.getElementById('readingGuideHeightValue').textContent = `${value}px`;
        this.currentSettings.reading.readingGuide.height = value;
        this.applySetting('readingGuideHeight', value);
    }

    updateFontSize(size) {
        const percentage = Math.round(size * 100);
        document.getElementById('fontSizeValue').textContent = `${percentage}%`;
        this.currentSettings.vision.fontSize = parseFloat(size);
        this.applySetting('fontSize', size);
    }

    handleSizeAction(action) {
        const slider = document.getElementById('fontSizeSlider');
        let currentValue = parseFloat(slider.value);

        if (action === 'increase-font') {
            currentValue = Math.min(3, currentValue + 0.1);
        } else if (action === 'decrease-font') {
            currentValue = Math.max(0.5, currentValue - 0.1);
        }

        slider.value = currentValue;
        this.updateFontSize(currentValue);
    }

    setContrast(contrast, event) {
        // Mettre à jour les boutons
        document.querySelectorAll('.contrast-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        event.target.classList.add('active');

        this.currentSettings.vision.contrast = contrast;
        this.applySetting('contrast', contrast);
    }

    setSaturation(saturation, event) {
        document.querySelectorAll('.saturation-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        event.target.classList.add('active');

        this.currentSettings.vision.saturation = saturation;
        this.applySetting('saturation', saturation);
    }

    handleToggleChange(settingId, isEnabled) {
        // Mapper les IDs aux chemins de settings
        const settingMap = {
            'highlightTitles': 'vision.highlightTitles',
            'highlightLinks': 'vision.highlightLinks',
            'readingGuide': 'reading.readingGuide.enabled',
            'readingGuideMode': 'reading.readingGuide.isFrame',
            'bigCursor': 'mobility.bigCursor',
            'focusIndicator': 'mobility.focusIndicator',
            'skipLinks': 'mobility.skipLinks',
            'stopAnimations': 'cognitive.stopAnimations',
            'simplifyLayout': 'cognitive.simplifyLayout',
            'hideImages': 'cognitive.hideImages'
        };

        const settingPath = settingMap[settingId];
        if (settingPath) {
            this.setNestedProperty(this.currentSettings, settingPath, isEnabled);
            this.applySetting(settingId, isEnabled);
        }
    }

    setNestedProperty(obj, path, value) {
        const keys = path.split('.');
        let current = obj;
        for (let i = 0; i < keys.length - 1; i++) {
            current = current[keys[i]];
        }
        current[keys[keys.length - 1]] = value;
    }

    async sendMessageToContentScript(message) {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        console.log('sendMessageToContentScript: Attempting to send message:', message, 'to tab:', tab);
        
        if (!tab || !tab.id) {
            console.warn('sendMessageToContentScript: No active tab found.');
            return;
        }

        // Check if the tab is a restricted Chrome page where content scripts don't run
        if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:'))) {
            console.warn('sendMessageToContentScript: Content scripts cannot run on this type of page:', tab.url);
            // Optionally, display a message to the user in the popup itself
            return;
        }

        const MAX_RETRIES = 3;
        const RETRY_DELAY_MS = 500; // 500ms delay

        for (let i = 0; i < MAX_RETRIES; i++) {
            try {
                // We expect a response to know if the receiving end exists
                const response = await chrome.tabs.sendMessage(tab.id, message);
                console.log('sendMessageToContentScript: Message sent successfully to content script. Response:', response);
                return; // Message sent successfully
            } catch (error) {
                if (error.message.includes('Could not establish connection. Receiving end does not exist.')) {
                    console.warn(`sendMessageToContentScript: Content script not ready. Retrying... (${i + 1}/${MAX_RETRIES}) for message:`, message);
                    if (i < MAX_RETRIES - 1) {
                        // Wait before retrying
                        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
                    } else {
                        console.error('sendMessageToContentScript: Max retries reached. Content script did not respond for message:', message);
                        // Optionally, alert the user or change UI state
                    }
                } else {
                    console.error('sendMessageToContentScript: An unexpected error occurred while sending message:', message, 'Error:', error);
                    return; // Other error, no retry
                }
            }
        }
    }

    async applySetting(setting, value) {
        // Envoyer le setting au content script
        await this.sendMessageToContentScript({
            action: 'applySetting',
            setting: setting,
            value: value
        });

        // Sauvegarder les settings
        await this.saveSettings();
    }

    async applyAllSettings() {
        await this.sendMessageToContentScript({
            action: 'applyAllSettings',
            settings: this.currentSettings
        });

        await this.saveSettings();
    }

    async resetAllSettings() {
        if (confirm('Réinitialiser tous les paramètres d\'accessibilité ?')) {
            this.currentSettings = this.getDefaultSettings();
            await this.saveSettings();
            this.updateUI();

            await this.sendMessageToContentScript({
                action: 'resetAllSettings'
            });
        }
    }

    updateUI() {
        console.log('updateUI called.');
        // Mettre à jour l'UI avec les settings actuels
        const settings = this.currentSettings;

        // Taille de police
        document.getElementById('fontSizeSlider').value = settings.vision.fontSize;
        this.updateFontSize(settings.vision.fontSize);

        // Contraste
        document.querySelector(`[data-contrast="${settings.vision.contrast}"]`)?.classList.add('active');

        // Saturation
        document.querySelector(`[data-saturation="${settings.vision.saturation}"]`)?.classList.add('active');

        // Font Family
        const currentFont = settings.reading.fontFamily;
        let fontButtonFound = false;

        document.querySelectorAll('.font-selection-group button').forEach(btn => {
            if (btn.dataset.font === currentFont) {
                btn.classList.add('active');
                fontButtonFound = true;
            } else {
                btn.classList.remove('active');
            }
        });

        const openDyslexicButton = document.getElementById('openDyslexicButton');
        const fontSelector = document.getElementById('fontSelector');

        if (currentFont && fontSelector && !fontButtonFound) {
            // If the current font is an OpenDyslexic font (not default or dyslexia button)
            fontSelector.value = currentFont;
            if (openDyslexicButton) openDyslexicButton.classList.add('active');
            fontSelector.classList.remove('hidden'); // Ensure dropdown is visible if an OpenDyslexic font is selected
        } else if (fontSelector) {
            fontSelector.classList.add('hidden'); // Hide dropdown if default or dyslexia is active
            fontSelector.value = "";
        }

        // Espacement des lettres
        const letterSpacing = settings.reading.letterSpacing || 0;
        document.getElementById('letterSpacingSlider').value = letterSpacing;
        this.updateLetterSpacing(letterSpacing);

        // Hauteur de ligne
        const lineHeight = settings.reading.lineHeight || 1.2;
        document.getElementById('lineHeightSlider').value = lineHeight;
        this.updateLineHeight(lineHeight);

        // Toggles
        document.getElementById('highlightTitles').checked = settings.vision.highlightTitles;
        document.getElementById('highlightLinks').checked = settings.vision.highlightLinks;
        
        // Guide de lecture
        const readingGuideSettings = settings.reading.readingGuide || { enabled: false, height: 25, isFrame: false };
        document.getElementById('readingGuide').checked = readingGuideSettings.enabled;
        document.getElementById('readingGuideHeightSlider').value = readingGuideSettings.height;
        document.getElementById('readingGuideMode').checked = readingGuideSettings.isFrame;
        this.updateReadingGuideHeight(readingGuideSettings.height);

        document.getElementById('bigCursor').checked = settings.mobility.bigCursor;
        document.getElementById('focusIndicator').checked = settings.mobility.focusIndicator;
        document.getElementById('skipLinks').checked = settings.mobility.skipLinks;
        document.getElementById('stopAnimations').checked = settings.cognitive.stopAnimations;
        document.getElementById('simplifyLayout').checked = settings.cognitive.simplifyLayout;
        document.getElementById('hideImages').checked = settings.cognitive.hideImages;
    }
}

// Initialiser le popup quand le DOM est chargé
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOMContentLoaded fired, attempting to initialize AccessibilityPopup.');
    try {
        new AccessibilityPopup();
    } catch (error) {
        console.error('Error during AccessibilityPopup instantiation:', error);
    }
});
