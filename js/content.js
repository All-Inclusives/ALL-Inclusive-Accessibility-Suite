console.log("All-Inclusive Accessibility Suite : Le script de contenu est injecté et démarre.");

class ContentScriptApp {
    constructor() {
        console.log("ContentScriptApp constructor called.");
        this.currentAppliedSettings = {};
        this._activeDynamicStyles = {}; // Initialise ici, avant _initializeDynamicStyles()
        this.readingGuideMouseMoveHandler = null; // Gestionnaire pour le guide de lecture
        this._initializeDynamicStyles();
    }

    _initializeDynamicStyles() {
        console.log("ContentScriptApp: _initializeDynamicStyles called.");
        let styleTag = document.getElementById('all-inclusive-accessibility-dynamic-styles');
        if (!styleTag) {
            styleTag = document.createElement('style');
            styleTag.id = 'all-inclusive-accessibility-dynamic-styles';
            document.head.appendChild(styleTag);
            console.log("ContentScriptApp: Injected new dynamic style tag.");
        } else {
            console.log("ContentScriptApp: Re-using existing dynamic style tag.");
        }
        this.dynamicStyleTag = styleTag;
        this._injectFontFaces(); // Injecte les déclarations de polices à l'initialisation
    }

    _injectFontFaces() {
        console.log("ContentScriptApp: _injectFontFaces appelée. Tentative d'injection des règles @font-face.");
        // Structure pour générer les @font-face dynamiquement
        // Le nom de la clé doit correspondre au nom du dossier dans /assets/fonts/
        const fontDefinitions = {
            "Andika": ["Andika-Regular", "Andika-Bold", "Andika-Italic", "Andika-BoldItalic", "Andika-Medium", "Andika-SemiBold"],
            "Atkinson": ["Atkinson-Hyperlegible-Regular-102a", "Atkinson-Hyperlegible-Bold-102a", "Atkinson-Hyperlegible-Italic-102a", "Atkinson-Hyperlegible-BoldItalic-102a"],
            "Lexend": ["Lexend-Thin", "Lexend-Light", "Lexend-Regular", "Lexend-Medium", "Lexend-SemiBold", "Lexend-Bold", "Lexend-ExtraBold", "Lexend-Black"],
            "Luciole": ["Luciole-Regular", "Luciole-Bold", "Luciole-Italic", "Luciole-BoldItalic"],
            "Opendyslexic": [
                "OpenDyslexic-Regular", "OpenDyslexic-Bold", "OpenDyslexic-Italic", "OpenDyslexic-BoldItalic",
                "OpenDyslexicAlta-Regular", "OpenDyslexicAlta-Bold", "OpenDyslexicAlta-Italic", "OpenDyslexicAlta-BoldItalic",
                "OpenDyslexicMono-Regular"
            ],
            "Ubuntu": ["Ubuntu-L", "Ubuntu-LI", "Ubuntu-R", "Ubuntu-RI", "Ubuntu-M", "Ubuntu-MI", "Ubuntu-B", "Ubuntu-BI"]
        };

        let fontFacesCSS = "";
        for (const family in fontDefinitions) {
            for (const variant of fontDefinitions[family]) {
                // Gère les cas spéciaux pour les noms de fichiers
                let fileName = `${variant}.woff2`;
                
                // Gère les cas spéciaux pour les noms de police (font-family)
                let fontName = variant;
                if (variant === 'Atkinson-Hyperlegible-Regular-102a') fontName = 'Atkinson-Hyperlegible-Regular';
                if (variant === 'Atkinson-Hyperlegible-Bold-102a') fontName = 'Atkinson-Hyperlegible-Bold';
                if (variant === 'Atkinson-Hyperlegible-Italic-102a') fontName = 'Atkinson-Hyperlegible-Italic';
                if (variant === 'Atkinson-Hyperlegible-BoldItalic-102a') fontName = 'Atkinson-Hyperlegible-BoldItalic';

                fontFacesCSS += `
                    @font-face {
                        font-family: '${fontName}';
                        src: url('${chrome.runtime.getURL(`assets/fonts/${family}/${fileName}`)}') format('woff2');
                    }
                `;
            }
        }

        // Injecte ces déclarations @font-face comme faisant partie des styles dynamiques
        this._updateDynamicStyle('fontFaces', fontFacesCSS);
        console.log("ContentScriptApp : Toutes les règles @font-face ont été injectées.");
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
        const skipLinkId = 'all-inclusive-skip-link'; // ID de notre lien d'évitement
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
    
        const filterValue = filterParts.length > 0 ? filterParts.join(' ') : 'none';
    
        const readingGuideTopId = 'all-inclusive-reading-guide-top';
        const readingGuideBottomId = 'all-inclusive-reading-guide-bottom';
        
        // Le filtre principal est appliqué à tous les enfants directs de <body>,
        // en excluant nos propres éléments à position fixe.
        // Cela évite de créer un contexte d'empilement sur le body lui-même, ce qui casserait la position des éléments "fixed" de la page.
        const mainFilterStyle = `body > *:not(#${skipLinkId}):not(#${readingGuideTopId}):not(#${readingGuideBottomId}) { 
            filter: ${filterValue} !important; 
        }`;

        let mediaFixFilters = [];

        // Calcul des filtres inverses pour les images/vidéos afin de les exclure des effets globaux
        // 1. Inverses pour le Contraste
        if (contrast === 'dark') {
            mediaFixFilters.push('invert(1) hue-rotate(180deg)'); // L'inversion de l'inversion annule l'effet
        } else if (contrast === 'light') {
            mediaFixFilters.push('contrast(0.66) invert(1)'); // Approximation pour revenir à une image positive
        } else if (contrast === 'high') {
            mediaFixFilters.push('contrast(0.5)');
        }

        // 2. Inverses pour la Saturation
        if (saturation === 'high') {
            mediaFixFilters.push('saturate(50%)');
        } else if (saturation === 'low') {
            mediaFixFilters.push('saturate(200%)');
        }
        // Pas d'inverse pour 'monochrome', les images doivent rester en noir et blanc.

        let mediaFixStyle = '';
        if (mediaFixFilters.length > 0) {
            const mediaFixValue = mediaFixFilters.join(' ');
            mediaFixStyle = `
                img, picture, video, svg, canvas {
                    filter: ${mediaFixValue} !important;
                }
            `;
        }

        // Nous combinons les styles. L'ID 'filters' contiendra désormais les deux règles.
        this._updateDynamicStyle('filters', `${mainFilterStyle}\n${mediaFixStyle}`);
        console.log("ContentScriptApp: Applied filter style:", `${mainFilterStyle}\n${mediaFixStyle}`);
    }

    _applyFontSize(value) {
        console.log("ContentScriptApp: _applyFontSize called with value:", value);
        // Applique le changement de taille de police à l'élément racine (html).
        // Cela permet à toutes les unités relatives (rem, em) de s'adapter proportionnellement et évite les problèmes de cumul.
        const fontSizeStyle = `html { font-size: ${value * 100}% !important; }`;
        this._updateDynamicStyle('fontSize', fontSizeStyle);
    }

    _applyFontFamily(value) {
        console.log("ContentScriptApp: _applyFontFamily called with value:", value);
        let fontFamilyValue;
        // Si la police contient un tiret (ex: OpenDyslexic-Regular), on l'entoure de guillemets.
        // Sinon (ex: Arial), on ne le fait pas.
        if (value && value !== 'default') {
            this._updateDynamicStyle('fontFamily', `body, body * { font-family: '${value}', sans-serif !important; }`);
        } else {
            this._removeDynamicStyle('fontFamily');
        }
    }

    _applyLetterSpacing(value) {
        console.log("ContentScriptApp: _applyLetterSpacing called with value:", value);
        const letterSpacingStyle = `html, * { letter-spacing: ${value}px !important; }`;
        this._updateDynamicStyle('letterSpacing', letterSpacingStyle);
    }

    _applyLineHeight(value) {
        console.log("ContentScriptApp: _applyLineHeight called with value:", value);
        const lineHeightStyle = `html, * { line-height: ${value} !important; }`;
        this._updateDynamicStyle('lineHeight', lineHeightStyle);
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
        const color = guideSettings.color || '#0064FF';
        const opacity = guideSettings.opacity || 0.3;

        const guideIdTop = 'all-inclusive-reading-guide-top';
        const guideIdBottom = 'all-inclusive-reading-guide-bottom';
        let guideTop = document.getElementById(guideIdTop);
        let guideBottom = document.getElementById(guideIdBottom);
        
        if (enabled) {
            // Crée les éléments s'ils n'existent pas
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
                    pointer-events: none; /* Permet de cliquer à travers le guide */
                    transition: top 0.05s ease-out; /* Mouvement fluide */
                }
            `;

            let guideStyle;
            // Convertit la couleur hexadécimale en RGB pour appliquer l'opacité
            const hexToRgb = (hex) => {
                const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
                return `${r}, ${g}, ${b}`;
            };
            const bgColor = `rgba(${hexToRgb(color)}, ${opacity})`;

            if (isFrame) {
                // Mode cadre : deux superpositions semi-transparentes
                guideStyle = `
                    #${guideIdTop}, #${guideIdBottom} ${commonStyle}
                    #${guideIdTop} {
                        top: -100vh; /* Initially hidden */
                        height: 100vh;
                        background-color: ${bgColor};
                    }
                    #${guideIdBottom} {
                        top: 100vh; /* Initially hidden */
                        height: 100vh;
                        background-color: ${bgColor};
                    }
                `;
            } else {
                // Mode ligne : une seule bande colorée
                guideStyle = `
                    #${guideIdTop} ${commonStyle}
                    #${guideIdTop} {
                        top: -100px; /* Initially hidden */
                        height: ${height}px;
                        background-color: ${bgColor};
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
            // Nettoyage pour les deux modes
            if (this.readingGuideMouseMoveHandler) {
                document.removeEventListener('mousemove', this.readingGuideMouseMoveHandler);
                this.readingGuideMouseMoveHandler = null;
            }
            if (guideTop) guideTop.remove();
            if (guideBottom) guideBottom.remove();
            this._removeDynamicStyle('readingGuide'); // Nettoie les styles
        }

        // Si le mode passe de 'cadre' à 'ligne', supprime le guide inférieur s'il existe
        if (guideBottom && !isFrame) {
            guideBottom.remove();
        }
    }

    _applyBigCursor(cursorSettings) {
        console.log("ContentScriptApp: _applyBigCursor called with settings:", cursorSettings);
        const { enabled, color, size } = cursorSettings;

        if (enabled) {
            // Fait correspondre la valeur de taille à des dimensions en pixels
            const sizeMap = { 1: 32, 2: 48, 3: 64 };
            const cursorSize = sizeMap[size] || 32;
            const centerPoint = cursorSize / 2;

            // Encode la couleur pour l'utiliser dans une URI de données (data URI)
            const encodedColor = encodeURIComponent(color);
            
            // SVG pour un curseur en forme de croix. Le 'fill' est défini avec notre couleur dynamique.
            // Nous ajustons le viewBox pour mettre la croix à l'échelle correctement.
            const cursorSVG = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${cursorSize}' height='${cursorSize}' viewBox='0 0 24 24'%3E%3Cpath fill='${encodedColor}' d='M10 20v-6H4v-4h6V4h4v6h6v4h-6v6h-4z'/%3E%3C/svg%3E`;

            // Applique le curseur. La partie '12 12' (ou autre) centre le curseur.
            // Nous l'appliquons à html, body, et nous surchargeons spécifiquement les éléments interactifs courants.
            const cursorStyle = `
                html, body, a, button, [role="button"], input, textarea, select { 
                    cursor: url("${cursorSVG}") ${centerPoint} ${centerPoint}, auto !important; 
                }
            `;
            this._updateDynamicStyle('bigCursor', cursorStyle);
        } else {
            this._removeDynamicStyle('bigCursor');
        }
    }

    _applyFocusIndicator(indicatorSettings) {
        console.log("ContentScriptApp: _applyFocusIndicator called with settings:", indicatorSettings);
        const { enabled, color, width } = indicatorSettings;

        if (enabled) {
            // Convertit la couleur hexadécimale en RGBA avec 80% d'opacité pour l'anneau extérieur
            const hexToRgba = (hex) => `${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}`;
            const outerColor = `rgba(${hexToRgba(color)}, 0.8)`;

            const focusStyle = `
                *:focus {
                    outline: none !important; /* Supprime le contour par défaut pour le remplacer */
                    transition: box-shadow 0.2s ease-out !important;
                    box-shadow: 0 0 0 ${width}px ${outerColor}, 0 0 0 ${width + 3}px rgba(244, 252, 135, 1) !important;
                }
            `;
            this._updateDynamicStyle('focusIndicator', focusStyle);
        } else {
            this._removeDynamicStyle('focusIndicator');
        }
    }

    _applySkipLinks(enabled) {
        console.log(`ContentScriptApp: Skip Links ${enabled ? 'enabled' : 'disabled'}`);
        const skipLinkId = 'all-inclusive-skip-link';
        const mainContentId = 'all-inclusive-main-content';

        // Fonction de nettoyage pour supprimer le lien et les styles existants
        const cleanup = () => {
            const existingLink = document.getElementById(skipLinkId);
            if (existingLink) {
                existingLink.remove();
            }
            const mainContent = document.getElementById(mainContentId);
            if (mainContent) {
                mainContent.removeAttribute('id');
                mainContent.removeAttribute('tabindex');
            }
            this._removeDynamicStyle('skipLinks');
        };

        if (!enabled) {
            cleanup();
            return;
        }

        // --- Implémentation pour l'activation des liens d'évitement ---

        // 1. Trouve la zone de contenu principal
        const mainContent = document.querySelector('main, [role="main"], #main, #content');
        if (!mainContent) {
            console.warn('ContentScriptApp: Could not find a main content area for skip link.');
            return;
        }

        // 2. S'assure que le contenu principal peut être ciblé et recevoir le focus
        mainContent.id = mainContentId;
        mainContent.tabIndex = -1; // Le rend focusable par script

        // 3. Crée et injecte le lien d'évitement
        let skipLink = document.getElementById(skipLinkId);
        if (!skipLink) {
            skipLink = document.createElement('a');
            skipLink.id = skipLinkId;
            skipLink.href = `#${mainContentId}`;
            skipLink.textContent = 'Aller au contenu principal';
            document.body.insertBefore(skipLink, document.body.firstChild);
        }

        // 4. Ajoute les styles pour le lien d'évitement (caché par défaut, visible au focus)
        const skipLinkStyles = `
            #${skipLinkId} {
                position: absolute;
                top: -40px;
                left: 0;
                background: #ed7203;
                color: white;
                padding: 10px 15px;
                z-index: 2147483647; /* Max z-index */
                text-decoration: none;
                font-weight: bold;
                transition: top 0.3s;
            }
            #${skipLinkId}:focus {
                top: 0;
            }
        `;
        this._updateDynamicStyle('skipLinks', skipLinkStyles);

        // 5. Ajoute un gestionnaire de clic pour s'assurer que le focus se déplace correctement
        skipLink.addEventListener('click', (e) => {
            e.preventDefault();
            mainContent.focus();
        });
    }

    _applyCaretBrowsing(enabled) {
        console.log("ContentScriptApp: _applyCaretBrowsing called with enabled:", enabled);
        const currentState = document.body.contentEditable === 'true';

        // Ne modifie l'attribut que si l'état souhaité est différent de l'état actuel.
        // Cela évite de réinitialiser inutilement le style du curseur.
        if (enabled && !currentState) {
            // Rend tout le contenu du body éditable, ce qui active la navigation par curseur.
            document.body.contentEditable = 'true';
        } else if (!enabled && currentState) {
            document.body.contentEditable = 'false';
        }
    }

    _applyStopAnimations(enabled) {
        console.log("ContentScriptApp: _applyStopAnimations called with enabled:", enabled);
        if (enabled) {
            this._updateDynamicStyle('stopAnimations', '* { animation-duration: 0s !important; transition-duration: 0s !important; }');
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
        
        // Correction critique : s'assure que les paramètres sont chargés avant d'appliquer un changement unique.
        // Cela évite une condition de concurrence où les paramètres ne sont pas encore chargés.
        if (Object.keys(this.currentAppliedSettings).length === 0) {
            await this.loadAndApplyAllSettings();
        }

        // Met à jour les paramètres actuellement appliqués.
        // Cette partie fait correspondre le nom du paramètre à son chemin imbriqué dans currentAppliedSettings.
        const settingPathMap = {
            'fontSize': ['vision', 'fontSize'],
            'contrast': ['vision', 'contrast'],
            'saturation': ['vision', 'saturation'],
            'highlightTitles': ['vision', 'highlightTitles'],
            'highlightLinks': ['vision', 'highlightLinks'],
            'fontFamily': ['reading', 'fontFamily'],
            'letterSpacing': ['reading', 'letterSpacing'],
            'lineHeight': ['reading', 'lineHeight'],
            'readingGuide': ['reading', 'readingGuide', 'enabled'],
            'readingGuideHeight': ['reading', 'readingGuide', 'height'],
            'readingGuideMode': ['reading', 'readingGuide', 'isFrame'],
            'readingGuideColor': ['reading', 'readingGuide', 'color'],
            'readingGuideOpacity': ['reading', 'readingGuide', 'opacity'],
            'bigCursor': ['mobility', 'bigCursor', 'enabled'],
            'bigCursorColor': ['mobility', 'bigCursor', 'color'],
            'bigCursorSize': ['mobility', 'bigCursor', 'size'],
            'focusIndicator': ['mobility', 'focusIndicator', 'enabled'],
            'focusIndicatorColor': ['mobility', 'focusIndicator', 'color'],
            'focusIndicatorWidth': ['mobility', 'focusIndicator', 'width'],
            'skipLinks': ['mobility', 'skipLinks'],
            'caretBrowsing': ['mobility', 'caretBrowsing'],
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
                this._applyFilters(); // Ré-applique tous les filtres lorsque le contraste ou la saturation change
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
            case 'readingGuideColor':
            case 'readingGuideOpacity':
                this._applyReadingGuide(this.currentAppliedSettings.reading.readingGuide);
                break;
            case 'bigCursor':
            case 'bigCursorColor':
            case 'bigCursorSize':
                this._applyBigCursor(this.currentAppliedSettings.mobility.bigCursor);
                break;
            case 'focusIndicator':
            case 'focusIndicatorColor':
            case 'focusIndicatorWidth':
                this._applyFocusIndicator(this.currentAppliedSettings.mobility.focusIndicator);
                break;
            case 'skipLinks':
                this._applySkipLinks(value);
                break;
            case 'caretBrowsing':
                this._applyCaretBrowsing(value);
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
        this.currentAppliedSettings = { ...settings }; // Stocke tous les paramètres

        this._applyFontSize(settings.vision.fontSize);
        this._applyFilters(); // Apply combined filters
        this._applyFontFamily(settings.reading.fontFamily);
        this._applyLetterSpacing(settings.reading.letterSpacing);
        this._applyLineHeight(settings.reading.lineHeight);
        this._applyHighlightTitles(settings.vision.highlightTitles);
        this._applyHighlightLinks(settings.vision.highlightLinks);
        this._applyReadingGuide(settings.reading.readingGuide || { enabled: false, height: 25, isFrame: false });
        this._applyBigCursor(settings.mobility.bigCursor || { enabled: false, color: '#000000', size: 1 });
        this._applyFocusIndicator(settings.mobility.focusIndicator || { enabled: false, color: '#ED7203', width: 4 });
        this._applySkipLinks(settings.mobility.skipLinks);
        this._applyCaretBrowsing(settings.mobility.caretBrowsing);
        this._applyStopAnimations(settings.cognitive.stopAnimations);
        this._applySimplifyLayout(settings.cognitive.simplifyLayout);
        this._applyHideImages(settings.cognitive.hideImages);
    }

    resetAllSettings() {
        console.log('ContentScriptApp: Resetting all settings.');
        this._removeDynamicStyle('fontSize'); // Supprime le style de taille de police
        document.body.style.letterSpacing = '';
        document.body.style.lineHeight = '';
        document.body.contentEditable = 'false'; // S'assure que la navigation par curseur est désactivée

        // Efface tous les styles dynamiques
        this._activeDynamicStyles = {};
        this._injectFontFaces(); // Ré-injecte les @font-face car ils sont aussi effacés
        this._rebuildDynamicStyles();
        
        // Réinitialise les liens d'évitement s'ils ont été injectés
        this._applySkipLinks(false);

        this.currentAppliedSettings = {};
    }

    _resetReadingGuide() {
        // S'assure que le guide de lecture est correctement supprimé lors de la réinitialisation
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
        // Applique le paramètre uniquement si l'extension est activée
        chrome.storage.local.get('isExtensionEnabled', ({ isExtensionEnabled }) => {
            if (isExtensionEnabled) {
                contentAppInstance.applySetting(request.setting, request.value).then(() => sendResponse({ status: 'Setting applied.' }));
            }
        });
    } else if (request.action === 'applyAllSettings') {
        contentAppInstance.applyAllSettings(request.settings);
    } else if (request.action === 'resetAllSettings') {
        contentAppInstance.resetAllSettings();
        contentAppInstance._resetReadingGuide(); // Réinitialise explicitement le guide
    } else if (request.action === 'reloadPage') {
        location.reload();
    } else if (request.action === 'set-enabled-state') {
        if (request.enabled) {
            contentAppInstance.loadAndApplyAllSettings();
        } else {
            contentAppInstance.resetAllSettings();
        }
    } else if (request.action === 'get-selected-text') {
        const selectedText = window.getSelection().toString().trim();
        sendResponse({ selectedText: selectedText });
    }
    // Accuse réception du message.
    // Pour un applySetting asynchrone, la réponse est envoyée dans le bloc .then()
    return true; // Indique une réponse asynchrone.
});

// Applique immédiatement les paramètres lors de l'injection du script s'ils sont déjà stockés.
// Cela garantit que si un utilisateur navigue vers une nouvelle page, les paramètres existants sont appliqués.
console.log("All-Inclusive Accessibility Suite : Initialisation et application des paramètres stockés au chargement de la page.");
chrome.storage.local.get('isExtensionEnabled', ({ isExtensionEnabled }) => {
    // Par défaut, l'extension est activée si la valeur n'est pas encore définie
    if (isExtensionEnabled !== false) {
        contentAppInstance.loadAndApplyAllSettings();
    }
});