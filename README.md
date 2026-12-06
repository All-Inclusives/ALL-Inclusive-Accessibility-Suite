all-inclusive-accessibility-suite/
│   
├── manifest.json               # Fichier de configuration de l'extension (V3)
├── popup.html                  # Interface utilisateur principale
├── README.md                   # Documentation générale du projet
│
├── css/
│   ├── popup.css               # Styles pour l'interface utilisateur
│   └── content.css             # Styles injectés dans les pages web
│
├── js/
│   ├── background.js           # Service Worker pour les tâches de fond
│   ├── content.js              # Script de contenu injecté dans les pages
│   └── popup.js                # Logique de l'interface utilisateur
│
├── src/
│   └── logo.png                # Icône principale de l'extension
│
└── assets/
    └── fonts/                  # Polices de caractères pour l'accessibilité
        ├── Andika/
        ├── ... (autres polices)
        └── README.md           # Documentation sur les polices

---

## Navigateurs pris en charge

- **Chrome et navigateurs Chromium** (Edge, Brave, Opera…) : `manifest.json`.
- **Firefox** (142 et plus) : `manifest.firefox.json`.

Une seule base de code : les deux versions partagent `popup.html`, `css/`, `js/`, `assets/` et `src/`.
Seul le manifeste change. Voir [BUILD.md](BUILD.md) pour construire, tester et publier.

Les réglages exportés au format JSON (`Exporter` / `Importer`) sont **identiques et interchangeables**
entre les deux navigateurs.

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

---

## Analyse et Architecture - Version 2.0.0

Cette section documente l'architecture technique et les capacités de l'extension telles qu'analysées à partir du `manifest.json` et de la structure du code.

### Architecture Technique

*   **Manifest V3** : L'extension est construite sur la plateforme Manifest V3, garantissant sécurité, performance et conformité avec les standards modernes de Google Chrome.
*   **Service Worker** : Utilise un Service Worker (`js/background.js`) pour la gestion des événements en arrière-plan, comme l'initialisation des paramètres par défaut au premier lancement.
*   **Injection de Scripts et Styles** : Le cœur de la fonctionnalité repose sur l'injection dynamique de `js/content.js` et `css/content.css` dans les pages web visitées. Cela permet une modification en temps réel du DOM et des styles pour appliquer les aides d'accessibilité.
*   **Permissions Requises** :
    *   `storage` : Pour la persistance des réglages utilisateur entre les sessions.
    *   `activeTab` : Pour interagir avec l'onglet actif.
    *   `host_permissions` sur `<all_urls>` : Pour fonctionner sur l'ensemble du web.

### Capacités Fonctionnelles

*   **Interface Utilisateur (Popup)** : L'interface `popup.html` est structurée avec des onglets clairs et des contrôles intuitifs (sliders, boutons, toggles) pour une expérience utilisateur fluide. Elle inclut également un interrupteur général et une fonction de lecture d'écran (TTS) pour sa propre interface.
*   **Ressources Web Accessibles** : Les polices de caractères sont embarquées et mises à disposition des pages web via la directive `web_accessible_resources`, assurant leur bon chargement.
*   **Modularité du Code** : La séparation claire des responsabilités entre les différents fichiers JavaScript (`popup.js` pour l'UI, `content.js` pour la manipulation de page, `background.js` pour la logique de fond) rend le projet maintenable et évolutif.

---

## Mises à jour récentes

*   **Correction de la mise en page du Popup :** Résolution des problèmes d'affichage qui cachaient certains contrôles dans l'onglet "Vision" et qui plaçaient les contrôles de l'onglet "Cognitive" en dehors de la zone de contenu. La structure HTML a été corrigée et les styles CSS ajustés pour une présentation stable et fonctionnelle.
*   **Initialisation des paramètres :** Implémentation de la logique d'initialisation des paramètres par défaut dans `js/background.js` lors de la première installation de l'extension. Cela garantit une plus grande robustesse et un comportement prévisible dès le premier lancement.

---

## Nouvelles fonctionnalités et améliorations (Post-v2.0.0)

Cette section détaille les ajouts majeurs depuis la version 2.0.0.

*   **Changement de Nom du Projet :** Le projet a été entièrement renommé de "WebYes" à "All-Inclusive Accessibility Suite" pour mieux refléter sa mission. Tous les identifiants techniques et les textes visibles ont été mis à jour.

*   **Gestion de Profil Utilisateur :**
    *   **Import / Export :** Ajout de boutons "Importer" et "Exporter" dans le pied de page. Les utilisateurs peuvent désormais sauvegarder leur configuration complète dans un fichier `.json` et la recharger sur n'importe quel ordinateur, garantissant la portabilité de leurs réglages.

*   **Personnalisation Avancée des Outils :**
    *   **Guide de lecture :** Ajout d'un sélecteur de couleur et d'un slider pour l'opacité.
    *   **Curseur agrandi :** Le curseur est maintenant personnalisable en **couleur** et en **taille** (Normal, Grand, Très Grand).
    *   **Indicateur de focus :** L'indicateur de focus est également personnalisable en **couleur** et en **largeur**.

*   **Améliorations de la Navigation au Clavier :**
    *   La section "Mobilité" a été renommée **"Navigation & Clavier"** pour plus de clarté.
    *   **Liens d'évitement :** La fonctionnalité est maintenant pleinement implémentée, ajoutant un lien "Aller au contenu principal".
    *   **Navigation au clavier (curseur) :** Ajout d'un nouveau toggle pour activer le "Caret Browsing".
    *   **Exclusion Mutuelle :** La "Navigation au clavier" et les "Liens d'évitement" sont désormais mutuellement exclusifs pour éviter les conflits de navigation.