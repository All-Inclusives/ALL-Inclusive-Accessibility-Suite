console.log("All-Inclusive Accessibility Suite : Le script de contenu est injecté et démarre.");

class ContentScriptApp {
    constructor() {
        console.log("ContentScriptApp constructor called.");
        this.currentAppliedSettings = {};
        this._activeDynamicStyles = {}; // Initialise ici, avant _initializeDynamicStyles()
        this._styleElements = new Map(); // Un <style> par fonctionnalité
        this.readingGuideMouseMoveHandler = null; // Gestionnaire pour le guide de lecture
        this._initializeDynamicStyles();
    }

    _initializeDynamicStyles() {
        console.log("ContentScriptApp: _initializeDynamicStyles called.");
        // Une feuille unique était utilisée auparavant : on la retire au profit
        // d'un <style> par réglage (voir _styleElementPour).
        const ancienneFeuille = document.getElementById('all-inclusive-accessibility-dynamic-styles');
        if (ancienneFeuille) ancienneFeuille.remove();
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
        const element = this._styleElementPour(id);
        if (this._activeDynamicStyles[id] === cssRule && element.textContent === cssRule) return;
        this._activeDynamicStyles[id] = cssRule;
        if (element.textContent !== cssRule) element.textContent = cssRule;
    }

    _removeDynamicStyle(id) {
        console.log(`ContentScriptApp: Removing dynamic style for ID: ${id}`);
        delete this._activeDynamicStyles[id];
        const element = this._styleElements.get(id) || document.getElementById('aias-style-' + id);
        if (element) element.remove();
        this._styleElements.delete(id);
    }

    /**
     * Un <style> par fonctionnalité. Modifier la taille du texte ne réécrit donc
     * plus la feuille entière : la règle de filtre n'est plus reconstruite à
     * chaque réglage, ce qui supprimait le clignotement observé dans Firefox.
     */
    _styleElementPour(id) {
        let element = this._styleElements.get(id);
        if (element && element.isConnected) return element;
        element = document.getElementById('aias-style-' + id);
        if (!element) {
            element = document.createElement('style');
            element.id = 'aias-style-' + id;
            document.head.appendChild(element);
        }
        this._styleElements.set(id, element);
        return element;
    }

    _rebuildDynamicStyles() {
        for (const [id, cssRule] of Object.entries(this._activeDynamicStyles)) {
            const element = this._styleElementPour(id);
            if (element.textContent !== cssRule) element.textContent = cssRule;
        }
        // Supprime les feuilles orphelines (après une réinitialisation).
        for (const element of document.querySelectorAll('style[id^="aias-style-"]')) {
            const id = element.id.slice('aias-style-'.length);
            if (!(id in this._activeDynamicStyles)) element.remove();
        }
        for (const id of [...this._styleElements.keys()]) {
            if (!(id in this._activeDynamicStyles)) this._styleElements.delete(id);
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
    
        // Applique le filtre à tous les enfants directs de <body>, en excluant notre lien d'évitement.
        // Cela évite de créer un contexte d'empilement sur le body lui-même.
        const readingGuideTopId = 'all-inclusive-reading-guide-top';
        const readingGuideBottomId = 'all-inclusive-reading-guide-bottom';
        const filterStyle = `body > *:not(#${skipLinkId}):not(#${readingGuideTopId}):not(#${readingGuideBottomId}) { 
            filter: ${filterValue} !important; 
        }`;
        this._updateDynamicStyle('filters', filterStyle);
        console.log("ContentScriptApp: Applied filter style:", filterStyle);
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

    /* =====================================================================
       LIGNES ALTERNÉES — fond coloré et/ou couleur du texte
       ---------------------------------------------------------------------
       Une « ligne » n'existe pas dans le DOM : ce sont les line boxes du
       moteur de rendu. Range.getClientRects() en renvoie un rectangle par
       ligne rendue, ce qui permet de colorier le fond (canvas) et le texte
       (CSS Custom Highlight API) sans jamais toucher au balisage de la page.
       ===================================================================== */

    /** Vrai si l'élément est dans un conteneur fixed/sticky (rects non fiables). */
    _estDansConteneurFixe(el, cache) {
        let courant = el;
        while (courant && courant !== document.documentElement) {
            if (cache.has(courant)) return cache.get(courant);
            const position = getComputedStyle(courant).position;
            if (position === 'fixed' || position === 'sticky') {
                cache.set(courant, true);
                return true;
            }
            courant = courant.parentElement;
        }
        return false;
    }

    /**
     * Renvoie les lignes rendues de la page, en coordonnées document.
     * Chaque ligne : { top, height, left, right, fragments: [{ noeud, debut, fin }] }
     */
    _lignesDeLaPage() {
        if (!document.body) return [];
        const fragments = [];
        const cacheFixe = new Map();

        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode: (noeud) => {
                const texte = noeud.nodeValue;
                if (!texte || !texte.trim()) return NodeFilter.FILTER_REJECT;
                const el = noeud.parentElement;
                if (!el) return NodeFilter.FILTER_REJECT;
                if (el.closest('#aias-line-stripes, #all-inclusive-reading-guide-top, #all-inclusive-reading-guide-bottom, #all-inclusive-skip-link, script, style, noscript, textarea, input, select, option, svg, canvas, [contenteditable="true"]')) {
                    return NodeFilter.FILTER_REJECT;
                }
                const st = getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return NodeFilter.FILTER_REJECT;
                if (this._estDansConteneurFixe(el, cacheFixe)) return NodeFilter.FILTER_REJECT;
                return NodeFilter.FILTER_ACCEPT;
            }
        });

        const plage = document.createRange();
        let noeud;
        let noeudsVus = 0;

        while ((noeud = walker.nextNode())) {
            if (++noeudsVus > 6000) break;                 // garde-fou : pages démesurées
            const longueur = noeud.nodeValue.length;
            if (longueur > 20000) continue;

            // Conteneur d'alternance : le bloc de texte (paragraphe, item, titre)
            // puis son parent. Deux colonnes voisines ont ainsi deux conteneurs
            // distincts, donc deux alternances indépendantes.
            const blocTexte = noeud.parentElement.closest(
                'p, li, h1, h2, h3, h4, h5, h6, dd, dt, blockquote, td, th, figcaption, pre'
            ) || noeud.parentElement;
            const conteneur = blocTexte.parentElement || blocTexte;

            let debut = 0;
            while (debut < longueur) {
                plage.setStart(noeud, debut);
                plage.setEnd(noeud, debut + 1);
                const boite = plage.getBoundingClientRect();
                if (boite.width < 0.5 && boite.height < 0.5) { debut++; continue; } // espace replié
                const haut = boite.top;

                // Recherche dichotomique de la fin de la ligne (top monotone).
                let bas = debut + 1;
                let borneHaute = longueur;
                while (bas < borneHaute) {
                    const milieu = (bas + borneHaute) >> 1;
                    plage.setStart(noeud, milieu);
                    plage.setEnd(noeud, milieu + 1);
                    const m = plage.getBoundingClientRect();
                    if (Math.abs(m.top - haut) <= 2) bas = milieu + 1;
                    else borneHaute = milieu;
                }
                const borneFin = bas;

                plage.setStart(noeud, debut);
                plage.setEnd(noeud, borneFin);
                const rect = plage.getBoundingClientRect();
                if (rect.width >= 0.5 && rect.height >= 0.5) {
                    fragments.push({
                        noeud, debut, fin: borneFin,
                        top: rect.top + window.scrollY,
                        height: rect.height,
                        left: rect.left + window.scrollX,
                        right: rect.right + window.scrollX,
                        conteneur
                    });
                }
                debut = borneFin;
            }
        }

        fragments.sort((a, b) => (a.top - b.top) || (a.left - b.left));

        const lignes = [];
        for (const fragment of fragments) {
            const derniere = lignes[lignes.length - 1];

            // Un fragment appartient à la ligne courante s'il la chevauche
            // verticalement. Les exposants, le code en ligne ou les petites
            // capitales ont un « top » différent : sans ce test, ils créaient
            // une fausse ligne et décalaient l'alternance de toute la suite.
            const chevauche = derniere && fragment.top < derniere.bas - 1;

            if (chevauche) {
                derniere.fragments.push(fragment);
                derniere.left = Math.min(derniere.left, fragment.left);
                derniere.right = Math.max(derniere.right, fragment.right);
                derniere.bas = Math.max(derniere.bas, fragment.top + fragment.height);

                // La géométrie de la bande suit le fragment le plus large
                // (le texte principal), pas un exposant qui la déformerait.
                const largeur = fragment.right - fragment.left;
                if (largeur > derniere.largeurRef) {
                    derniere.largeurRef = largeur;
                    derniere.top = fragment.top;
                    derniere.height = fragment.height;
                    derniere.conteneur = fragment.conteneur;
                }
            } else {
                lignes.push({
                    top: fragment.top,
                    height: fragment.height,
                    bas: fragment.top + fragment.height,
                    left: fragment.left,
                    right: fragment.right,
                    largeurRef: fragment.right - fragment.left,
                    conteneur: fragment.conteneur,
                    fragments: [fragment]
                });
            }
        }
        // Écarte les fragments situés hors du document (éléments masqués par un
        // décalage de plusieurs milliers de pixels). Ils faussaient la parité et
        // le cadrage horizontal des bandes.
        const hauteurDocument = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
        const retenues = lignes.filter((ligne) =>
            ligne.top + ligne.height > -400 && ligne.top < hauteurDocument + 400
        );

        // Alternance PAR CONTENEUR : chaque colonne, chaque bloc de texte a sa
        // propre grille. Une alternance globale décalait forcément une colonne
        // dès que deux blocs ont des rythmes de lignes différents.
        const groupes = new Map();
        for (const ligne of retenues) {
            const cle = ligne.conteneur || null;
            if (!groupes.has(cle)) groupes.set(cle, []);
            groupes.get(cle).push(ligne);
        }

        for (const groupe of groupes.values()) {
            groupe.sort((a, b) => a.top - b.top);

            let gauche = Infinity;
            let droite = -Infinity;
            for (const ligne of groupe) {
                if (ligne.left < gauche) gauche = ligne.left;
                if (ligne.right > droite) droite = ligne.right;
            }

            for (let i = 0; i < groupe.length; i++) {
                const ligne = groupe[i];
                const suivante = groupe[i + 1];
                const ecart = suivante ? suivante.top - ligne.top : 0;

                // La bande occupe tout l'interligne et se centre sur le texte :
                // sinon un trou subsiste entre deux lignes.
                if (ecart > 0 && ecart <= ligne.height * 1.8) {
                    const marge = (ecart - ligne.height) / 2;
                    ligne.bandTop = ligne.top - marge;
                    ligne.bandHeight = ecart;
                } else {
                    ligne.bandTop = ligne.top;
                    ligne.bandHeight = ligne.height;
                }

                ligne.bandLeft = gauche;
                ligne.bandRight = droite;
                ligne.parite = i % 2;
            }
        }
        return retenues;
    }

    _assurerCalqueLignes() {
        let canvas = document.getElementById('aias-line-stripes');
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'aias-line-stripes';
            canvas.setAttribute('aria-hidden', 'true');
            document.documentElement.appendChild(canvas);
        }
        canvas.style.display = 'block';
        return canvas;
    }

    /** Peint une bande sur deux derrière… non : au-dessus, en multiply. */
    _dessinerFondLignes(lignes, cfg) {
        const canvas = this._assurerCalqueLignes();
        const ctx = canvas.getContext('2d');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        // clientWidth/Height excluent les barres de défilement, contrairement à
        // innerWidth/Height : sans cela l'image était étirée horizontalement.
        const largeur = document.documentElement.clientWidth;
        const hauteur = document.documentElement.clientHeight;

        if (canvas.width !== Math.round(largeur * dpr) || canvas.height !== Math.round(hauteur * dpr)) {
            canvas.width = Math.round(largeur * dpr);
            canvas.height = Math.round(hauteur * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, largeur, hauteur);
        if (!lignes.length) return;

        const decalageY = window.scrollY;
        const decalageX = window.scrollX;
        ctx.globalAlpha = cfg.opacity === undefined ? 0.85 : cfg.opacity;

        lignes.forEach((ligne) => {
            const haut = ligne.bandTop - decalageY;
            if (haut + ligne.bandHeight < 0 || haut > hauteur) return;   // hors écran
            // Chaque bande couvre sa propre colonne, pas la largeur de la page :
            // les marges vides et les colonnes voisines restent intactes.
            const gauche = ligne.bandLeft - decalageX - 4;
            const largeurBande = ligne.bandRight - ligne.bandLeft + 8;
            ctx.fillStyle = ligne.parite === 0 ? cfg.colorA : cfg.colorB;
            ctx.fillRect(gauche, haut, largeurBande, ligne.bandHeight);
        });
        ctx.globalAlpha = 1;
    }

    /** Colorie le texte lui-même, une ligne sur deux, via ::highlight(). */
    _appliquerCouleurLignes(lignes, cfg) {
        if (!window.CSS || !CSS.highlights || typeof Highlight === 'undefined') {
            console.warn('Lignes alternées : CSS Custom Highlight API indisponible dans ce navigateur.');
            return;
        }
        const paires = new Highlight();
        const impaires = new Highlight();
        lignes.forEach((ligne) => {
            const cible = ligne.parite === 0 ? paires : impaires;
            for (const fragment of ligne.fragments) {
                if (fragment.fin <= fragment.debut) continue;
                const range = document.createRange();
                range.setStart(fragment.noeud, fragment.debut);
                range.setEnd(fragment.noeud, fragment.fin);
                cible.add(range);
            }
        });
        CSS.highlights.set('aias-lignes-paires', paires);
        CSS.highlights.set('aias-lignes-impaires', impaires);
        this._updateDynamicStyle('lineStripesText', `
            ::highlight(aias-lignes-paires) { color: ${cfg.colorA}; }
            ::highlight(aias-lignes-impaires) { color: ${cfg.colorB}; }
        `);
    }

    _retirerCouleurLignes() {
        if (window.CSS && CSS.highlights) {
            CSS.highlights.delete('aias-lignes-paires');
            CSS.highlights.delete('aias-lignes-impaires');
        }
        this._removeDynamicStyle('lineStripesText');
    }

    _rafraichirLignesStripes() {
        const cfg = this._lineStripesCfg;
        if (!cfg) return;

        const lignes = this._lignesDeLaPage();
        this._lineStripesLignes = lignes;

        if (cfg.background.enabled) {
            this._updateDynamicStyle('lineStripesCanvas', `
                #aias-line-stripes {
                    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                    pointer-events: none; z-index: 2147483646; mix-blend-mode: multiply;
                }
            `);
            this._dessinerFondLignes(lignes, cfg.background);
        } else {
            const canvas = document.getElementById('aias-line-stripes');
            if (canvas) canvas.style.display = 'none';
            this._removeDynamicStyle('lineStripesCanvas');
        }

        if (cfg.text.enabled) this._appliquerCouleurLignes(lignes, cfg.text);
        else this._retirerCouleurLignes();
    }

    _planifierLignesStripes(delai = 220) {
        if (!this._lineStripesCfg) return;
        clearTimeout(this._lineStripesTimer);
        this._lineStripesTimer = setTimeout(() => {
            this._lineStripesTimer = null;
            this._rafraichirLignesStripes();
        }, delai);
    }

    _brancherLignesStripes() {
        if (this._lineStripesBound) return;
        this._lineStripesBound = true;

        this._lineStripesScroll = () => {
            if (this._lineStripesRaf) return;
            this._lineStripesRaf = requestAnimationFrame(() => {
                this._lineStripesRaf = null;
                const cfg = this._lineStripesCfg;
                if (cfg && cfg.background.enabled && this._lineStripesLignes) {
                    this._dessinerFondLignes(this._lineStripesLignes, cfg.background);
                }
            });
        };
        window.addEventListener('scroll', this._lineStripesScroll, { passive: true });

        this._lineStripesResize = () => this._planifierLignesStripes();
        window.addEventListener('resize', this._lineStripesResize);

        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => this._planifierLignesStripes());
        }

        this._lineStripesObserver = new MutationObserver(() => this._planifierLignesStripes());
        if (document.body) {
            this._lineStripesObserver.observe(document.body, {
                childList: true, subtree: true, characterData: true
            });
        }
    }

    _arreterLignesStripes() {
        clearTimeout(this._lineStripesTimer);
        this._lineStripesTimer = null;
        if (this._lineStripesRaf) cancelAnimationFrame(this._lineStripesRaf);
        this._lineStripesRaf = null;

        if (this._lineStripesObserver) {
            this._lineStripesObserver.disconnect();
            this._lineStripesObserver = null;
        }
        if (this._lineStripesBound) {
            window.removeEventListener('scroll', this._lineStripesScroll);
            window.removeEventListener('resize', this._lineStripesResize);
            this._lineStripesBound = false;
        }

        this._retirerCouleurLignes();
        const canvas = document.getElementById('aias-line-stripes');
        if (canvas) canvas.remove();
        this._removeDynamicStyle('lineStripesCanvas');
        this._lineStripesLignes = null;
    }

    _applyLineStripes(cfg) {
        const valide = cfg && cfg.background && cfg.text;
        this._lineStripesCfg = valide ? cfg : null;
        const actif = valide && (cfg.background.enabled || cfg.text.enabled);
        if (!actif) { this._arreterLignesStripes(); return; }
        this._brancherLignesStripes();
        this._planifierLignesStripes(0);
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
            'hideImages': ['cognitive', 'hideImages'],
            'lineStripes': ['adapted', 'lineStripes']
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
            case 'lineStripes':
                this._applyLineStripes(value);
                break;
            default:
                console.warn(`ContentScriptApp: Unknown setting: ${setting}`);
        }

        // Les réglages typographiques modifient les retours à la ligne :
        // il faut recalculer la géométrie des lignes alternées.
        this._planifierLignesStripes();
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
        this._applyLineStripes(settings.adapted && settings.adapted.lineStripes);
    }

    resetAllSettings() {
        console.log('ContentScriptApp: Resetting all settings.');
        this._applyLineStripes(null);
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