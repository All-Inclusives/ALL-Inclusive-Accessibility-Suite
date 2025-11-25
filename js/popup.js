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
                bigCursor: {
                    enabled: false,
                    color: '#000000',
                    size: 1
                },
                focusIndicator: {
                    enabled: false,
                    color: '#ED7203',
                    width: 4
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

        // Couleur du guide de lecture
        document.getElementById('readingGuideColor').addEventListener('input', (e) => {
            this.updateReadingGuideColor(e.target.value);
        });

        // Opacité du guide de lecture
        document.getElementById('readingGuideOpacitySlider').addEventListener('input', (e) => {
            this.updateReadingGuideOpacity(e.target.value);
        });

        // Couleur du curseur agrandi
        document.getElementById('bigCursorColor').addEventListener('input', (e) => {
            this.updateBigCursorColor(e.target.value);
        });

        // Taille du curseur agrandi
        document.getElementById('bigCursorSizeSlider').addEventListener('input', (e) => {
            this.updateBigCursorSize(e.target.value);
        });

        // Couleur de l'indicateur de focus
        document.getElementById('focusIndicatorColor').addEventListener('input', (e) => {
            this.updateFocusIndicatorColor(e.target.value);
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
    setupImportExportListeners() {
        const importBtn = document.getElementById('importBtn');
        const importFile = document.getElementById('importFile');
        const exportSettingsBtn = document.getElementById('exportSettings');

        importBtn.addEventListener('click', () => {
            importFile.click(); // Trigger the hidden file input
        });

        importFile.addEventListener('change', (event) => this.importSettings(event));
        exportSettingsBtn.addEventListener('click', () => this.exportSettings());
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

    updateReadingGuideColor(color) {
        this.currentSettings.reading.readingGuide.color = color;
        this.applySetting('readingGuideColor', color);
    }

    updateReadingGuideOpacity(opacity) {
        const value = parseFloat(opacity);
        const percentage = Math.round(value * 100);
        document.getElementById('readingGuideOpacityValue').textContent = `${percentage}%`;
        this.currentSettings.reading.readingGuide.opacity = value;
        this.applySetting('readingGuideOpacity', value);
    }

    updateBigCursorColor(color) {
        this.currentSettings.mobility.bigCursor.color = color;
        this.applySetting('bigCursorColor', color);
    }

    updateBigCursorSize(size) {
        const value = parseInt(size, 10);
        let sizeLabel = 'Normal';
        if (value === 2) {
            sizeLabel = 'Grand';
        } else if (value === 3) {
            sizeLabel = 'Très Grand';
        }

        document.getElementById('bigCursorSizeValue').textContent = sizeLabel;
        this.currentSettings.mobility.bigCursor.size = value;
        this.applySetting('bigCursorSize', value);
    }

    updateFocusIndicatorColor(color) {
        this.currentSettings.mobility.focusIndicator.color = color;
        this.applySetting('focusIndicatorColor', color);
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
            'readingGuideColor': 'reading.readingGuide.color',
            'readingGuideOpacity': 'reading.readingGuide.opacity',
            'bigCursor': 'mobility.bigCursor.enabled',
            'bigCursorColor': 'mobility.bigCursor.color',
            'bigCursorSize': 'mobility.bigCursor.size',
            'focusIndicator': 'mobility.focusIndicator.enabled',
            'focusIndicatorColor': 'mobility.focusIndicator.color',
            'focusIndicatorWidth': 'mobility.focusIndicator.width',
            'skipLinks': 'mobility.skipLinks',
            'caretBrowsing': 'mobility.caretBrowsing',
            'stopAnimations': 'cognitive.stopAnimations',
            'simplifyLayout': 'cognitive.simplifyLayout',
            'hideImages': 'cognitive.hideImages'
        };

        const settingPath = settingMap[settingId];
        if (settingPath) {
            this.setNestedProperty(this.currentSettings, settingPath, isEnabled);
            // We only save the settings here. The "apply" action will be triggered
            // by more specific functions or the "Apply All" button.
            this.saveSettings();
            
            // --- Gérer l'exclusion mutuelle ---
            if (isEnabled) {
                if (settingId === 'skipLinks') {
                    // Si les liens d'évitement sont activés, désactiver la navigation au clavier
                    document.getElementById('caretBrowsing').checked = false;
                    this.setNestedProperty(this.currentSettings, settingMap['caretBrowsing'], false);
                    this.applySetting('caretBrowsing', false);
                } else if (settingId === 'caretBrowsing') {
                    // Si la navigation au clavier est activée, désactiver les liens d'évitement
                    document.getElementById('skipLinks').checked = false;
                    this.setNestedProperty(this.currentSettings, settingMap['skipLinks'], false);
                    this.applySetting('skipLinks', false);
                }
            }
        }
    }

    exportSettings() {
        console.log('Exporting settings...');
        // Use a deep copy of currentSettings to be safe
        const settingsToExport = JSON.stringify(this.currentSettings, null, 2);
        const blob = new Blob([settingsToExport], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = 'all-inclusive-settings.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        console.log('Settings exported.');
    }

    importSettings(event) {
        const file = event.target.files[0];
        if (!file) {
            console.log('No file selected for import.');
            return;
        }

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const importedSettings = JSON.parse(e.target.result);
                console.log('Successfully parsed imported settings:', importedSettings);

                // Basic validation could be added here to check if the structure is correct

                this.currentSettings = importedSettings;
                await this.saveSettings();
                this.updateUI();
                await this.applyAllSettings();
                alert('Profil importé avec succès !');

            } catch (error) {
                console.error('Error parsing or applying imported settings:', error);
                alert('Erreur : Le fichier de profil est invalide ou corrompu.');
            }
        };
        reader.readAsText(file);

        // Reset the file input so the 'change' event fires again for the same file
        event.target.value = '';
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
        // Only send message if it's not a toggle being handled by handleToggleChange
        // to avoid sending incomplete data.
        if (setting !== 'focusIndicator' && setting !== 'bigCursor' && setting !== 'readingGuide') {
            await this.sendMessageToContentScript({
                action: 'applySetting',
                setting: setting,
                value: value
            });
        }
        // Sauvegarder les settings
        await this.saveSettings();
    }

    updateFocusIndicatorWidth(width) {
        const value = parseInt(width, 10);
        document.getElementById('focusIndicatorWidthValue').textContent = `${value}px`;
        this.currentSettings.mobility.focusIndicator.width = value;
        this.applySetting('focusIndicatorWidth', value);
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
        document.querySelectorAll('.contrast-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelector(`[data-contrast="${settings.vision.contrast}"]`)?.classList.add('active');

        // Saturation
        document.querySelectorAll('.saturation-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelector(`[data-saturation="${settings.vision.saturation}"]`)?.classList.add('active');

        // Font Family
        const currentFont = settings.reading.fontFamily;
        let fontButtonFound = false;

        document.querySelectorAll('.font-selection-group button').forEach(btn => {
            btn.classList.remove('active');
        });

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
        document.getElementById('readingGuideColor').value = readingGuideSettings.color;
        document.getElementById('readingGuideOpacitySlider').value = readingGuideSettings.opacity;
        this.updateReadingGuideHeight(readingGuideSettings.height);
        this.updateReadingGuideOpacity(readingGuideSettings.opacity);

        const bigCursorSettings = settings.mobility.bigCursor || { enabled: false, color: '#000000', size: 1 };
        document.getElementById('bigCursor').checked = bigCursorSettings.enabled;
        document.getElementById('bigCursorColor').value = bigCursorSettings.color;
        document.getElementById('bigCursorSizeSlider').value = bigCursorSettings.size;
        this.updateBigCursorSize(bigCursorSettings.size);

        const focusIndicatorSettings = settings.mobility.focusIndicator || { enabled: false, color: '#ED7203', width: 4 };
        document.getElementById('focusIndicator').checked = focusIndicatorSettings.enabled;
        document.getElementById('focusIndicatorColor').value = focusIndicatorSettings.color;
        document.getElementById('focusIndicatorWidthSlider').value = focusIndicatorSettings.width;
        this.updateFocusIndicatorWidth(focusIndicatorSettings.width);

        document.getElementById('skipLinks').checked = settings.mobility.skipLinks;
        document.getElementById('caretBrowsing').checked = settings.mobility.caretBrowsing;
        document.getElementById('stopAnimations').checked = settings.cognitive.stopAnimations;
        document.getElementById('simplifyLayout').checked = settings.cognitive.simplifyLayout;
        document.getElementById('hideImages').checked = settings.cognitive.hideImages;
    }
}

// Initialiser le popup quand le DOM est chargé
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOMContentLoaded fired, attempting to initialize AccessibilityPopup.');
    try {
        const popup = new AccessibilityPopup();
        popup.setupImportExportListeners(); // Call the new setup function
    } catch (error) {
        console.error('Error during AccessibilityPopup instantiation:', error);
    }
});
