# Utilisation de modèles TTS locaux

Ce dossier peut contenir des modèles TTS (ex: `Xenova/mms-tts-fra`) que l'extension chargera localement.

Pourquoi utiliser un modèle local ?
- Évite les appels réseau répétés et les problèmes de CORS.
- Permet d'utiliser `transformers.min.js` en mode `env.allowLocalModels = true`.

Structure attendue (exemple pour `Xenova/mms-tts-fra`):

models/
└─ Xenova/
   └─ mms-tts-fra/
      ├─ config.json
      ├─ preprocessor_config.json
      ├─ tokenizer.json
      ├─ tokenizer_config.json
      └─ onnx/
         └─ model_quantized.onnx

Les fichiers nécessaires peuvent varier selon le modèle ; les logs du offscreen indiqueront les fichiers demandés (404 si manquants).

Options pour obtenir les fichiers (Windows) :

Option A — via `git` / `git lfs` (recommandé si disponible)
1. Installez Git (https://git-scm.com/) et Git LFS (https://git-lfs.github.com/).
2. Ouvrez PowerShell dans le dossier racine du projet (`p:\All-Inclusive APPS\RGAA4All`).
3. Exécutez :

```powershell
git lfs install
git clone https://huggingface.co/Xenova/mms-tts-fra models/Xenova/mms-tts-fra
```

Option B — via le navigateur (manuellement)
1. Naviguez sur la page du modèle sur Hugging Face (ex: https://huggingface.co/Xenova/mms-tts-fra).
2. Téléchargez les fichiers listés (config.json, tokenizer.json, préprocesseur, le fichier ONNX si présent).
3. Placez les fichiers dans `models/Xenova/mms-tts-fra/` en respectant l'arborescence.

Option C — via `huggingface-cli` (requiert un token)
1. Installez Hugging Face CLI : `pip install huggingface_hub`.
2. Connectez-vous : `huggingface-cli login` (entrez votre token).
3. Téléchargez le repo :

```powershell
huggingface-cli repo clone Xenova/mms-tts-fra models/Xenova/mms-tts-fra
```

Vérifier après placement :
- Confirmez que `models/Xenova/mms-tts-fra/preprocessor_config.json` (et les autres fichiers) existent.
- Rechargez l'extension (chrome://extensions → Reload).
- Ouvrez l'offscreen (Inspect views) et regardez les logs : les 404 devraient disparaître.

Remarques :
- Le manifeste a déjà été modifié pour exposer `models/**` via `web_accessible_resources`.
- Si vous ne pouvez pas mettre les fichiers localement, on peut configurer un fallback pour charger depuis Hugging Face (mais cela peut nécessiter token/CORS).

Souhaitez-vous que je :
- ajoute un script PowerShell dans le repo pour cloner automatiquement (si `git lfs` est installé), ou
- tente de configurer un fallback automatique dans `TTSPipeline` pour charger depuis un autre modèle distant ?

