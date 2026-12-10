# Tester l'extension en local

Guide pour installer l'extension dans Chrome et dans Firefox depuis ce dépôt, sans passer
par les boutiques.

## 1. Méthode rapide (recommandée)

Double-clic sur l'un de ces deux fichiers, à la racine du dépôt :

| Fichier | Ce qu'il fait |
|---|---|
| **`Tester Chrome.cmd`** | construit les paquets, ouvre Chrome avec l'extension **déjà chargée** et la page de test |
| **`Tester Firefox.cmd`** | construit les paquets, ouvre Firefox avec l'extension **déjà chargée** (via `web-ext run`) |

Aucun clic dans `chrome://extensions` ni dans `about:debugging`. Il ne reste qu'à cliquer sur
l'icône de l'extension, puis sur l'onglet **🎨 Lecture adaptée**.

Pour Firefox, la première exécution télécharge `web-ext` (quelques secondes) ; les suivantes
sont immédiates.

Le lanceur Chrome utilise un profil situé dans `%LOCALAPPDATA%\AIAS-dev\profil` : vos réglages
de test y sont conservés d'une session à l'autre, et il reste hors du dépôt (donc jamais
empaqueté). Si une instance de test traîne encore, elle est arrêtée automatiquement avant le
nouveau lancement — ne relancez donc pas le script en pensant « réutiliser » la fenêtre
ouverte : il la remplace.

> Si un lanceur échoue, la méthode manuelle ci-dessous fonctionne toujours.

## 2. Construire les paquets

À la racine du dépôt :

```powershell
pwsh -File tools/build.ps1
```

Cela crée `dist/chrome/`, `dist/firefox/` et les deux fichiers `.zip`. À refaire après chaque
modification du code — les lanceurs automatiques le font pour vous s'il manque.

## 3. Chrome / Edge

1. Ouvrir `chrome://extensions` (ou `edge://extensions`).
2. Activer **Mode développeur** (interrupteur en haut à droite).
3. Cliquer **Charger l'extension non empaquetée**.
4. Choisir le dossier **`dist/chrome`** — le dossier lui-même, pas un fichier à l'intérieur.
5. L'extension apparaît ; cliquer sur l'icône dans la barre d'outils.

Après une modification : bouton **↻ Actualiser** sur la carte de l'extension, puis recharger
l'onglet testé (F5).

## 4. Firefox

1. Ouvrir `about:debugging#/runtime/this-firefox`.
2. Cliquer **Charger un module complémentaire temporaire…**
3. Choisir le fichier **`dist/firefox/manifest.json`**.

Après une modification : bouton **Recharger** à côté de l'extension, puis recharger l'onglet.

> Le chargement temporaire disparaît à la fermeture de Firefox : c'est normal, et c'est ce qui
> permet d'installer une version non signée. Pour tester à nouveau, refaire les trois étapes.

## 5. Tester les lignes alternées

1. Ouvrir une page riche en texte, par exemple
   `https://fr.wikipedia.org/wiki/Dyslexie`.
2. Cliquer sur l'icône de l'extension.
3. Aller dans l'onglet **🎨 Lecture adaptée**.
4. Activer **Colorier le fond une ligne sur deux** : les lignes du texte doivent se colorer
   en alternance, sans que le texte perde en netteté.
5. Changer les deux couleurs et l'opacité.
6. Activer **Colorier le texte une ligne sur deux** : le texte lui-même alterne de couleur.
7. Les deux interrupteurs peuvent rester actifs ensemble.
8. Désactiver : la page doit retrouver son aspect d'origine.

Points à surveiller pendant le test :

- les bandes doivent suivre les retours à la ligne réels, y compris dans les titres et les listes ;
- après un changement de taille de police ou d'interligne (onglet Lecture), les bandes doivent
  se recalculer ;
- le défilement ne doit pas provoquer de saccade ;
- aucun clignotement de la page lors d'un changement de réglage.

## 6. Vérifier le panneau

- Le panneau doit faire **600 px de haut au maximum**, avec une barre de défilement dans la
  zone de contenu.
- Le pied de page (Importer / Exporter / Réinitialiser / Appliquer tout) doit rester visible
  sans défiler.

## 7. Tests automatisés

Ils nécessitent Chrome et Node.js, et pilotent l'extension réelle :

```powershell
node tools/captures/test-lignes.mjs       # lignes alternées (15 vérifications)
node tools/captures/test-regressions.mjs  # panneau 600 px et isolation des styles
```

## 8. Exporter / importer les réglages

- **Exporter** télécharge `AIAS-Réglages.json`.
- **Importer** accepte un fichier produit par Chrome comme par Firefox, y compris un fichier
  créé par une version antérieure.
