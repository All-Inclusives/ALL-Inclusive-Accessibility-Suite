// js/tts.js - Module pour la synthèse vocale avec transformers.js

import { pipeline, env } from './lib/transformers.min.js';
import { sendRuntimeMessage } from './msg.js';

// Configuration de l'environnement
env.allowLocalModels = true;
env.backends.onnx.wasm.numThreads = 1;

// Mapping des codes langues (popup) vers les codes modèles MMS (Hugging Face)
export const VOICE_MAPPING = {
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

class TTSPipeline {
    static instance = null;

    constructor() {
        this.synthesiser = null;
        this.status = 'unloaded'; // unloaded, loading, ready, error
        this.currentModelId = null;
    }

    static async getInstance() {
        if (this.instance === null) {
            this.instance = new TTSPipeline();
        }
        return this.instance;
    }

    async load(langCode = 'fr-fr') {
        const langKey = VOICE_MAPPING[langCode] || 'fra';
        const modelId = `Xenova/mms-tts-${langKey}`;

        // Si le modèle demandé est déjà chargé ou en cours de chargement, on ne fait rien
        if (this.currentModelId === modelId && (this.status === 'ready' || this.status === 'loading')) {
            return;
        }

        this.status = 'loading';
        this.currentModelId = modelId;
        console.log(`Loading TTS model: ${modelId}`);

        // Notifier UI via runtime message si possible
        try {
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { sendRuntimeMessage({ action: 'tts-model-status', status: 'loading', data: { file: modelId } }); } catch(e){}
            }

            this.synthesiser = await pipeline('text-to-speech', modelId, {
                quantized: true
            });

            this.status = 'ready';
            console.log('TTS model loaded successfully.');

            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { sendRuntimeMessage({ action: 'tts-model-status', status: 'ready' }); } catch(e){}
            }

        } catch (error) {
            this.status = 'error';
            console.error('Failed to load TTS model:', error);
            // Si le chargement a échoué à cause de fichiers manquants/local unavailable,
            // on peut tenter de déclencher le téléchargement distant des fichiers via
            // le background et réessayer une fois.
            if (!this._remoteDownloadAttempted) {
                this._remoteDownloadAttempted = true;
                try {
                    console.log(`Triggering remote model download via background for ${modelId}...`);
                    sendRuntimeMessage({ action: 'download-remote-model', modelId: modelId });

                    // Attend une courte période pour permettre au background d'enregistrer des fichiers dans le cache.
                    await new Promise(r => setTimeout(r, 10000));

                    console.log('Retrying model load after remote download attempt...');
                    this.synthesiser = await pipeline('text-to-speech', modelId, { quantized: true });
                    this.status = 'ready';
                    console.log('TTS model loaded successfully after remote download.');
                    try { sendRuntimeMessage({ action: 'tts-model-status', status: 'ready' }); } catch(e){}
                    return;
                } catch (retryErr) {
                    console.error('Retry to load TTS model after download failed:', retryErr);
                }
            }
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { sendRuntimeMessage({ action: 'tts-model-status', status: 'error', data: { message: String(error && error.message ? error.message : error) } }); } catch(e){}
            }
        }
    }

    async synthesise(text, language) {
        if (this.status !== 'ready' || !this.synthesiser) {
            console.error('TTS synthesiser not ready.');
            return null;
        }
        
        try {
            const speakerId = VOICE_MAPPING[language] || 'fra';
            console.log(`Synthesising text with language: ${language} (Speaker ID: ${speakerId})`);
            
            const result = await this.synthesiser(text, {
                speaker_id: speakerId,
            });

            console.log('Synthesis result:', result);
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { sendRuntimeMessage({ action: 'tts-model-status', status: 'synthesised' }); } catch(e){}
            }
            return result.audio;

        } catch (error) {
            console.error('Speech synthesis failed:', error);
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { sendRuntimeMessage({ action: 'tts-model-status', status: 'error', data: { message: String(error && error.message ? error.message : error) } }); } catch(e){}
            }
            return null;
        }
    }
}


export default TTSPipeline;