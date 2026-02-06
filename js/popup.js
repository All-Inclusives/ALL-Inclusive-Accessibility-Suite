import { translations } from './i18n.js';
import { compose } from './msg.js';

const VOICE_MAPPING = {
    'fr-fr': 'fra',
    'en-us': 'eng', 'en-gb': 'eng',
    'de-de': 'deu',
    'es-es': 'spa',
    'it-it': 'ita',
    'pt-br': 'por',
    'zh-cn': 'cmn',
    'ja-jp': 'jpn',
    'ko-kr': 'kor',
    'hi-in': 'hin'
};

class AccessibilityPopup {
    constructor() {
        this.isTtsEnabled = false;
        this.isExtensionEnabled = true;
        this.currentSettings = {};
        this.language = 'fr'; // Langue par défaut
        this.isDirty = false; // Pour suivre les changements non appliqués
        this.init();
    }

    async init() {
        console.log('AccessibilityPopup init method called.');
        await this.loadLanguage();
        await this.loadSettings();
        this.loadTtsState();
        await this.loadExtensionState();
        this.setupEventListeners();
        this.setupModelDownloadUI();
        this.setDirtyState(false); // Assure que le bouton est propre au démarrage
        this.updateUI();
        await this.setLanguage(this.language);
        // Demande le statut du modèle TTS au chargement du popup (avec retries + timeout)
        this.getTtsModelStatusWithRetry(3, 2000, 500)
            .then(response => {
                if (response && response.status) {
                    this.updateModelStatus(response.status, response.data);
                } else {
                    this.updateModelStatus('unknown');
                }
            })
            .catch(err => {
                console.error('TTS status request failed:', err && err.message ? err.message : err);
                this.updateModelStatus('error', { message: err && err.message ? err.message : 'Could not connect to background service.' });
            });
    }

    async loadLanguage() {
        return new Promise(resolve => {
            chrome.storage.local.get(['uiLanguage'], (result) => {
                const browserLang = chrome.i18n.getUILanguage().split('-')[0];
                this.language = result.uiLanguage || (translations[browserLang] ? browserLang : 'fr');
                resolve();
            });
        });
    }

    async setLanguage(lang) {
        if (!translations[lang]) lang = 'fr'; // Fallback
        this.language = lang;
        await new Promise(resolve => chrome.storage.local.set({ uiLanguage: lang }, resolve));

        document.documentElement.lang = lang;
        document.documentElement.dir = (lang === 'ar') ? 'rtl' : 'ltr';

        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.dataset.i18n;
            const translated = this.translate(key);
            if (translated !== key) el.textContent = translated;
        });
        document.querySelectorAll('[data-i18n-title]').forEach(el => {
            const key = el.dataset.i18nTitle;
            const translated = this.translate(key);
            if (translated !== key) el.title = translated;
        });

        document.getElementById('ui-language-select').value = this.language;
        this.updateUI();
    }

    async loadSettings() {
        console.log('loadSettings called.');
        return new Promise((resolve) => {
            chrome.storage.sync.get(['accessibilitySettings'], (result) => {
                this.currentSettings = result.accessibilitySettings || this.getDefaultSettings();
                resolve();
            });
        });
    }

    async loadTtsState() {
        return new Promise(resolve => {
            chrome.storage.local.get(['ttsEnabled'], (result) => {
                this.isTtsEnabled = !!result.ttsEnabled;
                this.updateTtsButtonState();
                resolve();
            });
        });
    }

    async loadExtensionState() {
        return new Promise(resolve => {
            chrome.storage.local.get(['isExtensionEnabled'], (result) => {
                this.isExtensionEnabled = result.isExtensionEnabled !== false; // Activé par défaut
                this.updateTtsButtonState();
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
                fontFamily: 'default', // Police par défaut
                letterSpacing: 0,
                lineHeight: 1.2,
                readingGuide: {
                    enabled: false,
                    height: 25, // Hauteur par défaut en pixels
                    isFrame: false // Mode par défaut : 'ligne'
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
            },
            speech: {
                language: 'fr-fr'
            }
        };
    }

    setupEventListeners() {
        // Interrupteur général de l'extension
        document.getElementById('extension-toggle-switch').addEventListener('change', (e) => {
            this.toggleExtension(e.target.checked);
        });

        // Sélecteur de langue de l'UI
        document.getElementById('ui-language-select').addEventListener('change', (e) => {
            this.setLanguage(e.target.value);
        });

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
            this.setDirtyState(true);
        });

        // Hauteur de ligne
        document.getElementById('lineHeightSlider').addEventListener('input', (e) => {
            this.updateLineHeight(e.target.value);
            this.setDirtyState(true);
        });

        // Hauteur du guide de lecture
        document.getElementById('readingGuideHeightSlider').addEventListener('input', (e) => {
            this.updateReadingGuideHeight(e.target.value);
        });

        // Couleur du guide de lecture
        document.getElementById('readingGuideColor').addEventListener('input', (e) => {
            this.updateReadingGuideColor(e.target.value);
            this.setDirtyState(true);
        });

        // Opacité du guide de lecture
        document.getElementById('readingGuideOpacitySlider').addEventListener('input', (e) => {
            this.updateReadingGuideOpacity(e.target.value);
            this.setDirtyState(true);
        });

        // Couleur du curseur agrandi
        document.getElementById('bigCursorColor').addEventListener('input', (e) => {
            this.updateBigCursorColor(e.target.value);
            this.setDirtyState(true);
        });

        // Taille du curseur agrandi
        document.getElementById('bigCursorSizeSlider').addEventListener('input', (e) => {
            this.updateBigCursorSize(e.target.value);
            this.setDirtyState(true);
        });

        // Couleur de l'indicateur de focus
        document.getElementById('focusIndicatorColor').addEventListener('input', (e) => {
            this.updateFocusIndicatorColor(e.target.value);
            this.setDirtyState(true);
        });

        // Largeur de l'indicateur de focus
        document.getElementById('focusIndicatorWidthSlider').addEventListener('input', (e) => {
            this.updateFocusIndicatorWidth(e.target.value);
            this.setDirtyState(true);
        });

        // Taille de police
        document.getElementById('fontSizeSlider').addEventListener('input', (e) => {
            this.updateFontSize(e.target.value);
            this.setDirtyState(true);
        });

        // Boutons de taille
        document.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = e.target.dataset.action;
                this.handleSizeAction(action);
                this.setDirtyState(true);
            });
        });

        // Contraste
        document.querySelectorAll('.contrast-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.setContrast(e.target.dataset.contrast, e);
                this.setDirtyState(true);
            });
        });

        // Saturation
        document.querySelectorAll('.saturation-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.setSaturation(e.target.dataset.saturation, e);
                this.setDirtyState(true);
            });
        });

        this.buildFontMenu(); // On construit le menu des polices ici

        // Tous les interrupteurs (toggles)
        document.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            // Exclut l'interrupteur général de la logique "dirty"
            if (checkbox.id === 'extension-toggle-switch') return;

            checkbox.addEventListener('change', (e) => {
                this.handleToggleChange(e.target.id, e.target.checked);
                this.setDirtyState(true);
            });
        });
        
        // --- Écouteurs pour la section Oralisation ---
        document.getElementById('tts-language-select').addEventListener('change', async (e) => {
            this.currentSettings.speech.language = e.target.value;
            this.updateModelDownloadUI(); // Met à jour l'UI de téléchargement pour la nouvelle langue
            await this.saveSettings();
        });

        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            if (message.action === 'tts-model-status') {
                this.updateModelStatus(message.status, message.data);
                sendResponse({ status: 'received' });
                // Update download UI when model status changes
                this.updateModelDownloadUI();
            }
        });


        // Écouteur pour synchroniser l'état du toggle avec le stockage
        chrome.storage.onChanged.addListener((changes, namespace) => {
            if (namespace === 'local' && changes.isExtensionEnabled) {
                this.handleExternalStateChange(changes.isExtensionEnabled.newValue);
            }
        });

        // Boutons globaux
        document.getElementById('resetAll').addEventListener('click', () => {
            this.resetAllSettings();
        });

        document.getElementById('applyAll').addEventListener('click', () => {
            this.applyAllSettings();
        });

        // Bouton TTS
        document.getElementById('tts-toggle-switch').addEventListener('change', (e) => {
            this.toggleTts(e.target.checked);
        });
    }

    // --- Model download UI ---
    setupModelDownloadUI() {
        this.downloadBtn = document.getElementById('downloadModelBtn');
        if (!this.downloadBtn) return;
        this.downloadBtn.addEventListener('click', () => this.downloadModel());
        // Initial update
        this.updateModelDownloadUI();
    }

    getModelIdForCurrentLanguage() {
        const lang = this.currentSettings.speech.language || 'fr-fr';
        const code = VOICE_MAPPING[lang] || 'fra';
        return `Xenova/mms-tts-${code}`;
    }

    async isModelPresentLocally() {
        try {
            // On vérifie uniquement si le fichier de configuration du modèle est dans le cache.
            // C'est la seule source de vérité pour les modèles téléchargés par l'utilisateur.
            const modelId = this.getModelIdForCurrentLanguage();
            const cache = await caches.open('ai-models-v1');
            const cachedResponse = await cache.match(`https://huggingface.co/${modelId}/resolve/main/config.json`);

            // Si une réponse est trouvée dans le cache et qu'elle est valide (status 200),
            // on considère que le modèle est présent localement.
            if (cachedResponse && cachedResponse.ok) {
                return true;
            }
            return false;
        } catch (err) {
            return false;
        }
    }

    async updateModelDownloadUI() {
        if (!this.downloadBtn) return;
        const local = await this.isModelPresentLocally();
        // If model exists locally or UI indicates ready, hide the download button
        if (local) {
            this.downloadBtn.style.display = 'none';
            return;
        }

        // Otherwise show the button and enable it
        this.downloadBtn.style.display = '';
        this.downloadBtn.disabled = false;
        this.downloadBtn.textContent = 'Télécharger le modèle localement';
    }

    async downloadModel() {
        if (!this.downloadBtn) return;
        this.downloadBtn.disabled = true;
        this.downloadBtn.textContent = 'Téléchargement en cours...';

        const modelId = this.getModelIdForCurrentLanguage();

        // 1) Demander estimation de taille via background (HEAD requests)
        try {
            const sizeResp = await new Promise((resolve, reject) => {
                 chrome.runtime.sendMessage(compose({ action: 'get-remote-model-size', modelId: modelId }), (response) => {
                    if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
                    resolve(response);
                });
            });

            if (sizeResp && sizeResp.status === 'ok') {
                const mb = (sizeResp.totalBytes || 0) / (1024 * 1024);
                const readable = mb > 0 ? `${mb.toFixed(2)} MB` : 'taille inconnue';
                // Affiche la taille estimée dans l'UI
                const subtextEl = document.getElementById('model-status-subtext');
                if (subtextEl) subtextEl.textContent = this.translate('model_size_estimation', { size: readable });
                const proceed = confirm(this.translate('confirm_download', { size: readable }));
                if (!proceed) {
                    this.downloadBtn.disabled = false;
                    this.downloadBtn.textContent = 'Télécharger le modèle localement';
                    return;
                }
            }
        } catch (err) {
            console.warn('Could not estimate remote model size:', err?.message || err);
            const proceed = confirm(this.translate('confirm_download_no_size'));
            if (!proceed) {
                this.downloadBtn.disabled = false;
                this.downloadBtn.textContent = 'Télécharger le modèle localement';
                return;
            }
        }

        // 2) Demander au background de télécharger le modèle distant et de le mettre en cache
        try {
            await new Promise((resolve, reject) => {
                 chrome.runtime.sendMessage(compose({ action: 'download-remote-model', modelId: modelId }), (response) => {
                    if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
                    resolve(response);
                });
            });
        } catch (err) {
            console.error('downloadModel failed:', err && err.message ? err.message : err);
            this.downloadBtn.disabled = false;
            this.downloadBtn.textContent = 'Télécharger le modèle localement';
            return;
        }

        // Poll for local presence for a short while (model files may be cached by transformers)
        const start = Date.now();
        const timeout = 30000;
        while (Date.now() - start < timeout) {
            const local = await this.isModelPresentLocally();
            if (local) break;
            await new Promise(r => setTimeout(r, 1000));
        }

        // Final update
        await this.updateModelDownloadUI();
        // Audio confirmation
        try {
            this.speak('Téléchargement terminé, modèle prêt.');
        } catch (e) {
            console.warn('Failed to play audio confirmation', e);
        }
    }
    setupImportExportListeners() {
        const importBtn = document.getElementById('importBtn');
        const importFile = document.getElementById('importFile');
        const exportSettingsBtn = document.getElementById('exportSettings');

        importBtn.addEventListener('click', () => {
            importFile.click(); // Déclenche le champ de fichier caché
        });

        importFile.addEventListener('change', (event) => this.importSettings(event));
        exportSettingsBtn.addEventListener('click', () => this.exportSettings());
    }

    async toggleExtension(isEnabled) {
        this.isExtensionEnabled = isEnabled;
        await chrome.storage.local.set({ isExtensionEnabled: this.isExtensionEnabled });

        // Envoyer le message au script de contenu
        await this.sendMessageToContentScript({
            action: 'set-enabled-state',
            enabled: this.isExtensionEnabled
        });

        // Mettre à jour l'interface
        this.updateUIAfterToggle();
    }

    handleExternalStateChange(newState) {
        console.log('Popup received external state change:', newState);
        this.isExtensionEnabled = newState;
        document.getElementById('extension-toggle-switch').checked = newState;
        this.updateUIAfterToggle();
    }

    updateUIAfterToggle() {
        const mainContent = document.querySelector('.popup-content');
        const footer = document.querySelector('.popup-footer');
        const isEnabled = this.isExtensionEnabled;
        mainContent.style.opacity = isEnabled ? '1' : '0.5';
        mainContent.style.pointerEvents = isEnabled ? 'auto' : 'none';
        footer.style.opacity = isEnabled ? '1' : '0.5';
        footer.style.pointerEvents = isEnabled ? 'auto' : 'none';
    }

    toggleTts(isEnabled) {
        this.isTtsEnabled = isEnabled;
        this.updateTtsButtonState();

        chrome.storage.local.set({ ttsEnabled: this.isTtsEnabled });

        if (this.isTtsEnabled) {
            this.speak(this.translate('tts_feedback_enabled'));
            this.addTtsListeners();
        } else {
            this.removeTtsListeners();
            speechSynthesis.cancel(); // Arrête toute lecture en cours
            this.speak(this.translate('tts_feedback_disabled'));
        }
    }

    updateTtsButtonState() {
        const ttsOnIcon = document.getElementById('tts-on-icon');
        const ttsOffIcon = document.getElementById('tts-off-icon');
        document.getElementById('tts-toggle-switch').checked = this.isTtsEnabled;
        if (this.isTtsEnabled) {
            ttsOnIcon.classList.remove('hidden');
            ttsOffIcon.classList.add('hidden');
        } else {
            ttsOnIcon.classList.add('hidden');
            ttsOffIcon.classList.remove('hidden');
        }
    }
    
    updateModelStatus(status, data) {
        const statusText = document.getElementById('model-status-text');
        const subtext = document.getElementById('model-status-subtext');
        const progressBar = document.getElementById('model-progress-bar');

        if (!statusText || !subtext || !progressBar) return;

        switch (status) {
            case 'loading':
                statusText.textContent = this.translate('model_status_loading');
                progressBar.style.backgroundColor = 'var(--primary-color)';
                if (data && data.file) {
                    subtext.textContent = `${this.translate('file')}: ${data.file}`;
                }
                if (data && typeof data.progress === 'number') {
                    progressBar.style.width = `${data.progress}%`;
                }
                break;
            case 'ready':
                statusText.textContent = this.translate('model_status_ready');
                subtext.textContent = this.translate('model_status_ready_subtext');
                progressBar.style.width = '100%';
                progressBar.style.backgroundColor = 'var(--success-color)';
                break;
            case 'error':
                statusText.textContent = this.translate('model_status_error');
                subtext.textContent = data.message || this.translate('model_status_error_subtext');
                progressBar.style.width = '100%';
                progressBar.style.backgroundColor = 'var(--danger-color)';
                break;
            default:
                statusText.textContent = this.translate('model_status_unloaded');
                subtext.textContent = '';
                progressBar.style.width = '0%';
                progressBar.style.backgroundColor = 'var(--primary-color)';
        }
    }

    // Envoie une requête runtime.sendMessage avec timeout
    getTtsModelStatusOnce(timeoutMs = 2000) {
        return new Promise((resolve, reject) => {
            let resolved = false;
            try {
                 chrome.runtime.sendMessage(compose({ action: 'get-tts-model-status' }), (response) => {
                    if (resolved) return;
                    resolved = true;
                    if (chrome.runtime.lastError) {
                        return reject(new Error(chrome.runtime.lastError.message));
                    }
                    resolve(response);
                });
            } catch (err) {
                if (!resolved) {
                    resolved = true;
                    reject(err);
                }
            }

            // Timeout
            setTimeout(() => {
                if (!resolved) {
                    resolved = true;
                    reject(new Error('timeout'));
                }
            }, timeoutMs);
        });
    }

    // Tente plusieurs fois la requête avec délai entre chaque essai
    async getTtsModelStatusWithRetry(retries = 3, timeoutMs = 2000, delayMs = 500) {
        let lastError = null;
        for (let i = 0; i < retries; i++) {
            try {
                const resp = await this.getTtsModelStatusOnce(timeoutMs);
                return resp;
            } catch (err) {
                lastError = err;
                // Petit délai avant le retry sauf si c'est le dernier essai
                if (i < retries - 1) await new Promise(r => setTimeout(r, delayMs));
            }
        }
        throw lastError || new Error('Failed to get TTS model status');
    }

    translate(key, replacements = {}) {
        const lang = this.language || 'fr';
        const translationSet = translations[lang] || translations['fr'];
        let text = translationSet[key] || key;
        for (const placeholder in replacements) {
            text = text.replace(`{{${placeholder}}}`, replacements[placeholder]);
        }
        return text;
    }

    speak(text) {
        const utterance = new SpeechSynthesisUtterance(text);
        // Utilise la langue de l'UI pour la rétroaction de l'UI
        const langMap = {
            'fr': 'fr-FR', 'en': 'en-US', 'es': 'es-ES', 'de': 'de-DE', 'ar': 'ar-SA',
            'it': 'it-IT',
            'pt': 'pt-BR',
            'zh': 'zh-CN',
            'ja': 'ja-JP',
            'ko': 'ko-KR',
            'hi': 'hi-IN'
        };
        utterance.lang = langMap[this.language] || 'fr-FR';
        speechSynthesis.speak(utterance);
    }

    addTtsListeners() {
        if (!this.ttsEventHandler) {
            this.ttsEventHandler = (e) => {
                if (!this.isTtsEnabled) return;

                let target = e.target;
                let textToSpeak = '';

                // Remonte dans l'arbre DOM pour trouver un élément avec du texte à lire
                for (let i = 0; i < 3 && target && target !== document.body; i++) {
                    textToSpeak = this.getTextFromElement(target);
                    if (textToSpeak) break;
                    target = target.parentElement;
                }
                
                if (textToSpeak) {
                    speechSynthesis.cancel(); // Annule la lecture précédente pour éviter les superpositions
                    this.speak(textToSpeak);
                }
            };
        }
        // Ajoute les écouteurs d'événements pour le survol et la mise au focus
        document.querySelector('.accessibility-popup').addEventListener('mouseover', this.ttsEventHandler);
        document.querySelector('.accessibility-popup').addEventListener('focusin', this.ttsEventHandler);
    }

    removeTtsListeners() {
        if (this.ttsEventHandler) {
            document.querySelector('.accessibility-popup').removeEventListener('mouseover', this.ttsEventHandler);
            document.querySelector('.accessibility-popup').removeEventListener('focusin', this.ttsEventHandler);
        }
    }

    getTextFromElement(element) {
        // Priorité à l'aria-label pour une description explicite
        if (element.getAttribute('aria-label')) {
            return element.getAttribute('aria-label');
        }
        // Pour les labels, les boutons, et les titres, on lit le texte visible
        if (element.classList.contains('toggle-label') || element.tagName === 'BUTTON' || element.tagName === 'H3' || element.classList.contains('slider-container')) {
            // .innerText est plus intelligent que .textContent, il ne lit pas le contenu des balises <style> ou <script>
            return element.innerText;
        }
        // Pour les sliders, on lit leur label et leur valeur actuelle
        if (element.type === 'range' && element.previousElementSibling) {
            return element.previousElementSibling.innerText;
        }
        return null;
    }

    buildFontMenu() {
        // --- CONFIGURATION DES POLICES ---
        // Chaque clé est le nom du bouton (ex: "Andika").
        // La liste 'variants' doit contenir les noms exacts des polices à appliquer.
        // Ces noms doivent correspondre à ceux définis dans votre CSS (via @font-face).
        // J'ai mis des noms probables, mais vous devez les vérifier.
        const fontFamilies = {
            "Andika": {
                type: 'web',
                variants: ["Andika-Regular", "Andika-Bold", "Andika-Italic", "Andika-BoldItalic", "Andika-Medium", "Andika-SemiBold"]
            },
            "Atkinson": {
                type: 'web',
                variants: ["Atkinson-Hyperlegible-Regular-102a", "Atkinson-Hyperlegible-Bold-102a", "Atkinson-Hyperlegible-Italic-102a", "Atkinson-Hyperlegible-BoldItalic-102a"]
            },
            "Lexend": {
                type: 'web',
                variants: ["Lexend-Thin", "Lexend-Light", "Lexend-Regular", "Lexend-Medium", "Lexend-SemiBold", "Lexend-Bold", "Lexend-ExtraBold", "Lexend-Black"]
            },
            "Luciole": {
                type: 'web',
                variants: ["Luciole-Regular", "Luciole-Bold", "Luciole-Italic", "Luciole-BoldItalic"]
            },
            "OpenDyslexic": {
                type: 'web',
                variants: [
                    "OpenDyslexic-Regular", "OpenDyslexic-Bold", "OpenDyslexic-Italic", "OpenDyslexic-BoldItalic",
                    "OpenDyslexicAlta-Regular", "OpenDyslexicAlta-Bold", "OpenDyslexicAlta-Italic", "OpenDyslexicAlta-BoldItalic",
                    "OpenDyslexicMono-Regular"
                ]
            },
            "Ubuntu": {
                type: 'web',
                variants: ["Ubuntu-L", "Ubuntu-LI", "Ubuntu-R", "Ubuntu-RI", "Ubuntu-M", "Ubuntu-MI", "Ubuntu-B", "Ubuntu-BI"]
            },
             "Système": {
                type: 'system',
                variants: ["Arial", "Comic Sans MS", "Verdana", "Calibri", "Trebuchet MS"]
            }
        };

        // Cible directement la section des outils pour y injecter les boutons
        const container = document.querySelector('#reading-content .tool-section');
        if (!container) return; // Sécurité si le conteneur n'est pas trouvé
        container.innerHTML = ''; // Vide le conteneur

        // 1. Bouton "Par Défaut"
        const defaultWrapper = document.createElement('div');
        defaultWrapper.className = 'font-family-wrapper';
        const defaultBtn = document.createElement('button');
        defaultBtn.className = 'font-family-btn';
        defaultBtn.textContent = this.translate('font_default');
        defaultBtn.dataset.font = 'default';
        defaultBtn.addEventListener('click', () => this.setFontFamily('default', 'default'));
        defaultWrapper.appendChild(defaultBtn);
        container.appendChild(defaultWrapper);

        // 2. Boutons pour chaque famille de police (le bouton "Par Défaut" est déjà ajouté)
        for (const familyName in fontFamilies) {
            const familyData = fontFamilies[familyName];
            const wrapper = document.createElement('div');
            wrapper.className = 'font-family-wrapper';

            const btn = document.createElement('button');
            btn.className = 'font-family-btn';
            btn.textContent = familyName;
            btn.dataset.family = familyName;

            // --- NOUVEAU : Applique le style de police directement sur le bouton ---
            if (familyData.type === 'web') {
                // Pour les polices web, on prend la première variante (souvent "Regular") comme aperçu.
                btn.style.fontFamily = `'${familyData.variants[0]}', sans-serif`;
            } else if (familyData.type === 'system') {
                // Pour les polices système, on utilise la première de la liste (Arial).
                if (familyName === 'Système') {
                    btn.style.fontFamily = 'Arial, sans-serif';
                }
            }

            const selector = document.createElement('select');
            selector.className = 'font-variant-selector hidden';
            selector.dataset.family = familyName;

            const placeholder = document.createElement('option');
            placeholder.value = "";
            placeholder.textContent = this.translate('font_select_placeholder', { familyName: familyName });
            placeholder.disabled = true;
            placeholder.selected = true;
            selector.appendChild(placeholder);

            familyData.variants.forEach(variant => {
                const option = document.createElement('option');
                option.value = variant;
                option.textContent = variant.replace(/-/g, ' ');
                selector.appendChild(option);
            });

            wrapper.appendChild(btn);
            wrapper.appendChild(selector);
            container.appendChild(wrapper);
        }

        // 3. Bouton "Mais que fait la police"
        const readmeWrapper = document.createElement('div');
        readmeWrapper.id = 'font-readme-wrapper'; // Ajout d'un ID pour le ciblage CSS
        readmeWrapper.className = 'font-family-wrapper';
        const readmeLink = document.createElement('a');
        readmeLink.className = 'font-family-btn';
        readmeLink.textContent = this.translate('font_readme');
        readmeLink.href = chrome.runtime.getURL('assets/fonts/README.md'); // Assurez-vous que ce chemin est correct
        readmeLink.target = '_blank';
        readmeWrapper.appendChild(readmeLink);
        container.appendChild(readmeWrapper);

        // Après avoir construit le menu, on attache les écouteurs d'événements
        container.addEventListener('click', (e) => {
            const target = e.target.closest('.font-family-btn');
            if (target && target.dataset.family) { // S'assurer que ce n'est pas le bouton "Par Défaut" ou le lien
                this.toggleFontDropdown(target);
            }
        });
        container.addEventListener('change', (e) => {
            if (e.target.classList.contains('font-variant-selector')) {
                const selectedFont = e.target.value;
                if (selectedFont) {
                    this.setFontFamily(selectedFont, e.target.dataset.family);
                }
            }
        });
    }

    toggleFontDropdown(button) {
        const family = button.dataset.family;
        const wrapper = button.closest('.font-family-wrapper');
        if (!wrapper) return;

        const selector = wrapper.querySelector('.font-variant-selector');
        if (!selector) return;

        // Cache tous les autres menus déroulants
        document.querySelectorAll('.font-variant-selector').forEach(s => {
            if (s !== selector) {
                s.classList.add('hidden');
            }
        });

        selector.classList.toggle('hidden');
    }

    setFontFamily(font, familyGroup) {
        document.querySelectorAll('.font-family-btn').forEach(btn => btn.classList.remove('active'));
        const activeButton = document.querySelector(`.font-family-btn[data-family="${familyGroup}"]`) || document.querySelector(`.font-family-btn[data-font="default"]`);
        if (activeButton) activeButton.classList.add('active');
        
        this.currentSettings.reading.fontFamily = font;
        this.applySetting('fontFamily', font);
    }

    setDirtyState(isDirty) {
        this.isDirty = isDirty;
        const applyBtn = document.getElementById('applyAll');
        applyBtn.classList.toggle('dirty', this.isDirty);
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
        // Fait correspondre les IDs des éléments HTML aux chemins dans l'objet de paramètres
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

            // --- Logique pour gérer l'exclusion mutuelle entre les modes de navigation ---
            if (isEnabled) {
                if (settingId === 'skipLinks') {
                    // Si les liens d'évitement sont activés, on désactive la navigation au clavier
                    document.getElementById('caretBrowsing').checked = false;
                    this.setNestedProperty(this.currentSettings, settingMap['caretBrowsing'], false);
                    this.applySetting('caretBrowsing', false);
                } else if (settingId === 'caretBrowsing') {
                    // Si la navigation au clavier est activée, on désactive les liens d'évitement
                    document.getElementById('skipLinks').checked = false;
                    this.setNestedProperty(this.currentSettings, settingMap['skipLinks'], false);
                    this.applySetting('skipLinks', false);
                }
            }

            // Applique le changement immédiatement
            this.applySetting(settingId, isEnabled);
        }
    }

    exportSettings() {
        console.log('Exporting settings...');
        // Utilise une copie profonde de currentSettings pour plus de sécurité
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

                // Une validation de base pourrait être ajoutée ici pour vérifier la structure du fichier

                this.currentSettings = importedSettings;
                await this.saveSettings();
                this.updateUI();
                await this.setLanguage(this.language); // Appliquer la langue
                await this.applyAllSettings();
                alert(this.translate('alert_import_success'));

            } catch (error) {
                alert(this.translate('alert_import_error'));
            }
        };
        reader.readAsText(file);

        // Réinitialise le champ de fichier pour que l'événement 'change' se déclenche à nouveau pour le même fichier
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

        // Vérifie si l'onglet est une page Chrome restreinte où les scripts de contenu ne peuvent pas s'exécuter
        if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:'))) {
            console.warn('sendMessageToContentScript: Content scripts cannot run on this type of page:', tab.url);
            return false; // Indique que le message n'a pas pu être envoyé
        }

        const MAX_RETRIES = 3;
        const RETRY_DELAY_MS = 500; // Délai de 500ms

        for (let i = 0; i < MAX_RETRIES; i++) {
            try {
                // Nous attendons une réponse pour savoir si le script de contenu est prêt
                const response = await chrome.tabs.sendMessage(tab.id, compose(message));
                console.log('sendMessageToContentScript: Message sent successfully to content script. Response:', response);
                return true; // Le message a été envoyé avec succès
            } catch (error) {
                if (error.message.includes('Could not establish connection. Receiving end does not exist.')) {
                    console.warn(`sendMessageToContentScript: Content script not ready. Retrying... (${i + 1}/${MAX_RETRIES}) for message:`, message);
                    if (i < MAX_RETRIES - 1) {
                        // Attend avant de réessayer
                        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
                    } else {
                        console.error('sendMessageToContentScript: Max retries reached. Content script did not respond for message:', message);
                        return false;
                    }
                } else {
                    console.error('sendMessageToContentScript: An unexpected error occurred while sending message:', message, 'Error:', error);
                    return false; // Autre erreur, pas de nouvelle tentative
                }
            }
        }
        return false; // N'a pas réussi après toutes les tentatives
    }

    async applySetting(setting, value) {
        // N'envoie un message que si ce n'est pas un toggle géré par handleToggleChange,
        // pour éviter d'envoyer des données incomplètes.
        if (setting !== 'focusIndicator' && setting !== 'bigCursor' && setting !== 'readingGuide') {
            await this.sendMessageToContentScript({
                action: 'applySetting',
                setting: setting,
                value: value
            });
        }
        // Sauvegarde les paramètres
        await this.saveSettings();
    }

    updateFocusIndicatorWidth(width) {
        const value = parseInt(width, 10);
        document.getElementById('focusIndicatorWidthValue').textContent = `${value}px`;
        this.currentSettings.mobility.focusIndicator.width = value;
        this.applySetting('focusIndicatorWidth', value);
    }

    async applyAllSettings() {
        // 1. Sauvegarde les paramètres actuels
        await this.saveSettings();
        this.setDirtyState(false); // Les changements sont appliqués, le bouton redevient propre

        // 2. Envoie un message au script de contenu pour rafraîchir la page
        await this.sendMessageToContentScript({
            action: 'reloadPage'
        });

    }

    async resetAllSettings() {
        if (confirm(this.translate('confirm_reset'))) {
            this.currentSettings = this.getDefaultSettings();
            await this.saveSettings();
            this.updateUI();
            this.setDirtyState(false); // Après un reset, tout est propre

            await this.sendMessageToContentScript({
                action: 'resetAllSettings'
            });
        }
    }

    updateUI() {
        console.log('updateUI called.');
        // Met à jour l'interface utilisateur avec les paramètres actuels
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

        // Mise à jour de l'interface pour la police
        const currentFont = settings.reading.fontFamily;
        document.querySelectorAll('.font-family-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.font-variant-selector').forEach(sel => {
            sel.classList.add('hidden');
            sel.value = "";
        });

        if (currentFont === 'default') {
            document.querySelector('.font-family-btn[data-font="default"]')?.classList.add('active');
        } else if (currentFont) {
            const selector = Array.from(document.querySelectorAll('.font-variant-selector')).find(s => Array.from(s.options).some(o => o.value === currentFont));
            if (selector) {
                const family = selector.dataset.family;
                const familyBtn = document.querySelector(`.font-family-btn[data-family="${family}"]`);
                familyBtn?.classList.add('active');
                selector.value = currentFont;
            }
        }

        // Espacement des lettres
        const letterSpacing = settings.reading.letterSpacing || 0;
        document.getElementById('letterSpacingSlider').value = letterSpacing;
        this.updateLetterSpacing(letterSpacing);

        // Hauteur de ligne
        const lineHeight = settings.reading.lineHeight || 1.2;
        document.getElementById('lineHeightSlider').value = lineHeight;
        this.updateLineHeight(lineHeight);
        
        // --- Section Oralisation ---
        const speechSettings = settings.speech || { language: 'fr-fr' };
        const ttsLanguageSelect = document.getElementById('tts-language-select');
        if (ttsLanguageSelect) {
            ttsLanguageSelect.value = speechSettings.language;
        }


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

        // Met à jour l'interrupteur général et l'état de l'UI
        document.getElementById('extension-toggle-switch').checked = this.isExtensionEnabled;
        this.updateUIAfterToggle();
    }
}

// Initialise le popup lorsque le DOM est chargé
document.addEventListener('DOMContentLoaded', () => {
    const popup = new AccessibilityPopup();
    popup.setupImportExportListeners();
});
