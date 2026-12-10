# Publier une mise à jour (3.0 → 3.1, puis les suivantes)

Il n'y a pas de « push » direct vers les boutiques par défaut, mais les deux publient depuis un
paquet identique à celui produit ici. **Une seule commande prépare tout.**

## 1. Préparer la version

```powershell
pwsh -File tools/release.ps1 -Version 3.1
```

La commande :

1. met à jour `version` dans **les deux manifestes** ;
2. reconstruit `dist/chrome` et `dist/firefox` ;
3. vérifie que les deux manifestes sont bien synchronisés ;
4. affiche la liste de contrôle et les chemins des deux `.zip`.

> Le script de build refuse de produire un paquet si les deux numéros divergent : c'est ce qui
> garantit qu'une version identique part sur les deux boutiques.

## 2. Chrome Web Store

1. <https://chrome.google.com/webstore/devconsole> → l'extension.
2. Onglet **Package** → *Mettre en ligne un nouveau paquet* → choisir
   `dist/rgaa4all-chrome-3.1.zip`.
3. **Envoyer pour examen**.

Délai : quelques heures à quelques jours. Les utilisateurs reçoivent la mise à jour
**automatiquement** une fois la version approuvée — rien à faire de leur côté.

> Automatisation possible : la *Chrome Web Store API* (v2) permet d'envoyer un paquet par
> script, mais elle exige de créer un projet Google Cloud, un identifiant OAuth et un jeton de
> rafraîchissement. À envisager seulement si les publications deviennent fréquentes.

## 3. addons.mozilla.org

1. <https://addons.mozilla.org/developers/> → l'add-on → **Nouvelle version**.
2. Envoyer `dist/rgaa4all-firefox-3.1.zip`.
3. Choisir la même distribution qu'en 3.0 (auto-distribution).

**La mise à jour automatique fonctionne.** Vérifié : le service de mise à jour de Mozilla
renvoie bien une entrée pour l'identifiant `rgaa4all@all-inclusive.ovh`, avec le lien du `.xpi`
signé et son empreinte. Inutile d'ajouter `update_url` au manifeste, et inutile d'être
référencé dans le catalogue.

> Automatisation : `npx web-ext sign --api-key <clé> --api-secret <secret> --source-dir dist/firefox`
> envoie et signe en une commande. Les clés se créent sur
> <https://addons.mozilla.org/developers/addon/api/key/>.

## 4. Après publication

- Mettre à jour la page publique : les badges `3.0`, la section « Nouveautés ».
- Republier la page (voir ci-dessous).
- Vérifier que les deux fiches affichent bien la nouvelle version.

## Republier la page publique

La page est servie depuis la branche **`gh-pages`** (instantané du dossier `docs/`).

```powershell
pwsh -File tools/publier-page.ps1
```

**Recommandation** : basculer la source vers `main` / `/docs` pour que toute modification du
dossier `docs/` soit publiée automatiquement, sans script.

> GitHub → *Settings* → *Pages* → *Build and deployment* → Source : **Deploy from a branch**,
> branche `main`, dossier **`/docs`**. La branche `gh-pages` devient alors inutile.

## Récapitulatif

| Étape | Commande / action | Effet |
|---|---|---|
| Versionner | `tools/release.ps1 -Version 3.1` | manifestes + paquets |
| Chrome | dépôt du `.zip` sur le dev console | examen, puis mise à jour auto |
| Firefox | dépôt du `.zip` sur AMO | signature, puis mise à jour auto |
| Page | `tools/publier-page.ps1` ou Pages sur `/docs` | site à jour |
