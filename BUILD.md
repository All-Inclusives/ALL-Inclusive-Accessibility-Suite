# Construire et publier (Chrome + Firefox)

L'extension n'a **qu'une seule base de code**. Les deux navigateurs utilisent les mêmes
`popup.html`, `css/`, `js/`, `assets/` et `src/` ; seuls deux fichiers diffèrent :

| Fichier | Rôle |
|---|---|
| `manifest.json` | manifeste **Chrome / Chromium** (inchangé, publié sur le Chrome Web Store) |
| `manifest.firefox.json` | manifeste **Firefox** (même contenu, plus les clés propres à Firefox) |
| `tools/build.ps1` | assemble `dist/chrome/`, `dist/firefox/` et les deux `.zip` |

## Construire

```powershell
pwsh -File tools/build.ps1            # dossiers + zip
pwsh -File tools/build.ps1 -SkipZip   # dossiers seulement
```

Résultat dans `dist/` :

```
dist/chrome/                       dist/rgaa4all-chrome-3.0.zip
dist/firefox/                      dist/rgaa4all-firefox-3.0.zip
```

`dist/` est ignoré par Git. Le script refuse de produire un paquet si les deux manifestes
divergent (version différente, `service_worker` resté dans le manifeste Firefox,
`browser_specific_settings` ou `data_collection_permissions` manquant).

## Tester

**Firefox** — `about:debugging#/runtime/this-firefox` → *Charger un module complémentaire
temporaire* → choisir `dist/firefox/manifest.json`. Le chargement temporaire ne demande pas de
signature et disparaît au redémarrage.

**Chrome** — `chrome://extensions` → mode développeur → *Charger l'extension non empaquetée* →
`dist/chrome/`.

Validation du manifeste Firefox :

```powershell
npx --yes web-ext lint --source-dir dist/firefox
```

Guide pas à pas pour installer l'extension dans les deux navigateurs et tester les
fonctionnalités : [TESTER.md](TESTER.md). Ou double-clic sur `Tester.cmd`, qui construit les
paquets et ouvre les bons écrans.

## Publier sur AMO (addons.mozilla.org)

1. Incrémenter `version` **dans les deux manifestes** (le build bloque sinon).
2. Envoyer `dist/rgaa4all-firefox-3.0.zip` sur <https://addons.mozilla.org/developers/>.
3. Choisir *auto-distribution* pour garder la main sur la diffusion, ou *sur AMO* pour être
   référencé dans le catalogue Firefox.
4. Champ **Licence** : sélectionner *Mozilla Public License 2.0* (le fichier `LICENSE` du
   dépôt fait foi pour les deux navigateurs ; le Chrome Web Store n'a pas de champ licence).

Le manifeste Firefox contient déjà les trois éléments exigés par Mozilla :

| Clé | Valeur | Pourquoi |
|---|---|---|
| `browser_specific_settings.gecko.id` | `rgaa4all@all-inclusive.ovh` | obligatoire pour les extensions MV3 (signature AMO, `storage.sync`) |
| `browser_specific_settings.gecko.strict_min_version` | `142.0` | première version où `data_collection_permissions` est comprise |
| `browser_specific_settings.gecko.data_collection_permissions` | `{"required": ["none"]}` | obligatoire pour tout nouveau dépôt AMO depuis le 3 novembre 2025 ; l'extension ne collecte aucune donnée |

Une fois signée, l'extension s'installe définitivement. Firefox de production refuse les
`.xpi` non signés : la signature AMO est donc obligatoire pour une diffusion large.

## Différences Chrome → Firefox (à connaître pour la suite)

Le code est écrit pour Chrome. Pour rester compatible sans dupliquer, trois règles :

1. **Promesses.** Dans Firefox, `chrome.*` ne gère que les callbacks ; seul `browser.*` renvoie des
   promesses. Les deux fichiers concernés commencent par :
   ```js
   const api = globalThis.browser ?? chrome;
   ```
   → `await api.tabs.query(...)` pour un appel attendu, `chrome.*` pour un appel à callback.
   Ne jamais écrire `await chrome.something()` : sous Firefox cela vaut `undefined`.
2. **Arrière-plan.** Firefox n'a pas de *service worker* : le manifeste Firefox déclare
   `"background": { "scripts": ["js/background.js"] }`. Le fichier doit donc rester un script
   classique (pas d'`import` ES).
3. **API absentes de Firefox.** `chrome.offscreen` et `chrome.runtime.getContexts` n'existent pas
   dans Firefox. Ne pas les utiliser dans le code partagé (`main` n'en dépend pas). En revanche
   `'wasm-unsafe-eval'` dans la CSP, `chrome.scripting`, `chrome.action`, `chrome.commands` et
   `speechSynthesis` fonctionnent dans les deux.

## Lignes alternées : comment ça marche

« Les lignes » d'une page ne sont pas des éléments HTML : ce sont les *line boxes* du moteur de
rendu. `Range.getClientRects()` en renvoie un rectangle par ligne dessinée, ce qui permet de
reproduire le rendu réel sans toucher au balisage du site.

| Mode | Technique | Limite |
|---|---|---|
| Fond coloré | canvas fixe, `mix-blend-mode: multiply` | invisible sur les fonds très sombres (multiplier du noir ne change rien) |
| Texte coloré | CSS Custom Highlight API (`::highlight()`) | Chrome 105+, Firefox 140+ (compatible avec le minimum de 142) |

Les deux s'appuient sur la même géométrie, donc les lignes paires/impaires coïncident. La
géométrie est recalculée après un changement de police, de taille ou d'interligne, un
redimensionnement, le chargement des polices ou une mutation du DOM (amorti à 220 ms). Le
défilement ne redessine que le canvas.

Fichier de réglages exporté : **`AIAS-Réglages.json`**, avec un champ `schemaVersion`. À l'import,
le fichier est fusionné avec les valeurs par défaut : un JSON produit par une version antérieure
reste valide, dans les deux navigateurs.


## Réglages exportés : un seul format pour les deux navigateurs

L'export (`Exporter`) écrit `JSON.stringify(accessibilitySettings)`, l'import relit le même objet.
Le format ne contient **rien de spécifique au navigateur** : un fichier
`all-inclusive-settings.json` exporté depuis Chrome s'importe dans Firefox, et inversement.

À savoir : `uiLanguage`, `isExtensionEnabled` et `ttsEnabled` sont stockés séparément et ne font
pas partie de l'export. Le fichier ne porte pas encore de numéro de version de schéma ; en ajouter
un (`schemaVersion`) et fusionner avec les valeurs par défaut à l'import rendrait la compatibilité
durable dans les deux sens.

## Icônes

`icons/` contient les tailles exactes 16/32/48/128 dérivées de `src/logo.png` (96 × 96). Elles ne
servent qu'au manifeste Firefox, qui exige des tailles réelles sous peine d'avertissement AMO.
Le manifeste Chrome continue de pointer sur `src/logo.png`, inchangé.
