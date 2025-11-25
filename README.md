webyes-accessibility-extension/
│
├── manifest.json                 # Configuration de l'extension
├── popup.html                    # Interface du popup
├── options.html                  # Page des options
│
├── css/
│   ├── popup.css                 # Styles du popup
│   ├── options.css               # Styles de la page d'options
│   └── content.css               # Styles injectés dans les pages
│
├── js/
│   ├── background.js             # Script background (si nécessaire)
│   ├── content.js                # Script injecté dans les pages
│   ├── popup.js                  # Logique du popup
│   ├── options.js                # Logique de la page d'options
│   └── accessibility-core.js     # Code principal désobfusqué
│
├── icons/                        # Icons de l'extension
│   ├── icon16.png
│   ├── icon48.png
│   ├── icon128.png
│   └── accessibility-icon.svg    # Icone SVG pour le widget
│
└── assets/
    ├── fonts/                    # Polices spécialisées
    │   └── OpenDyslexic3.woff
    └── images/                   # Images supplémentaires

---

## État Actuel - Version Stable

Cette section sert de point de référence pour une version où toutes les fonctionnalités implémentées sont stables et fonctionnelles.

### Fonctionnalités Implémentées :

*   **Navigation par Onglets :** La navigation entre les catégories "Vision", "Lecture", "Mobilité" et "Cognitive" est pleinement fonctionnelle.

*   **Catégorie Vision :**
    *   **Taille du texte :** Le slider et les boutons `A-`/`A+` fonctionnent et modifient la taille de la police sur la page.
    *   **Contraste des couleurs :** Les boutons "Normal", "Sombre", "Clair" et "Élevé" appliquent les filtres de couleur correspondants.
    *   **Saturation des couleurs :** Les boutons "Normal", "Élevée", "Faible" et "Monochrome" fonctionnent.
    *   **Éléments en surbrillance :** Les toggles pour surligner les titres et les liens sont fonctionnels.

*   **Catégorie Lecture :**
    *   **Police de lecture :** Les boutons "Par défaut", "Dyslexie" et le menu déroulant "OpenDyslexic" fonctionnent et changent la police de la page.
    *   **Espacement du texte :** Les sliders pour l'espacement des lettres et la hauteur des lignes sont fonctionnels.
    *   **Guide de lecture :** Le toggle active un masque de lecture qui suit la souris. Le slider pour ajuster sa hauteur est également fonctionnel.

*   **Catégorie Mobilité & Cognitive :**
    *   Tous les toggles ("Curseur agrandi", "Indicateur de focus", "Réduire les animations", etc.) sont fonctionnels et appliquent les styles correspondants.

*   **Fonctionnalités Globales :**
    *   **Sauvegarde :** Tous les paramètres sont correctement sauvegardés et restaurés lors de la réouverture du popup ou de la navigation vers une nouvelle page.
    *   **Réinitialiser :** Le bouton "Réinitialiser" remet tous les paramètres à leurs valeurs par défaut.