// js/tts.js - Module pour la synthèse vocale avec transformers.js

import { pipeline, env } from './lib/transformers.min.js';

// Configuration de l'environnement
env.allowLocalModels = true;
env.backends.onnx.wasm.numThreads = 1;

class TTSPipeline {
    static instance = null;
    static model_id = 'Xenova/mms-tts-fra'; // Modèle spécifique au français

    constructor() {
        this.synthesiser = null;
        this.status = 'unloaded'; // unloaded, loading, ready, error
    }

    static async getInstance() {
        if (this.instance === null) {
            this.instance = new TTSPipeline();
            await this.instance.load(); // Charger automatiquement le modèle lors de la première instanciation
        }
        return this.instance;
    }

    async load() {
        if (this.synthesiser !== null || this.status === 'loading') {
            return;
        }

        this.status = 'loading';
        console.log(`Loading TTS model: ${TTSPipeline.model_id}`);

        // Notifier UI via runtime message si possible
        try {
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'loading', data: { file: TTSPipeline.model_id } }); } catch(e){}
            }

            this.synthesiser = await pipeline('text-to-speech', TTSPipeline.model_id, {
                quantized: true
            });

            this.status = 'ready';
            console.log('TTS model loaded successfully.');

            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'ready' }); } catch(e){}
            }

        } catch (error) {
            this.status = 'error';
            console.error('Failed to load TTS model:', error);
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'error', data: { message: String(error && error.message ? error.message : error) } }); } catch(e){}
            }
        }
    }

    async synthesise(text, language) {
        if (this.status !== 'ready' || !this.synthesiser) {
            console.error('TTS synthesiser not ready.');
            return null;
        }
        
        try {
            const speakerId = this.getSpeakerIdForLanguage(language);
            console.log(`Synthesising text with language: ${language} (Speaker ID: ${speakerId})`);
            
            const result = await this.synthesiser(text, {
                speaker_id: speakerId,
            });

            console.log('Synthesis result:', result);
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'synthesised' }); } catch(e){}
            }
            return result.audio;

        } catch (error) {
            console.error('Speech synthesis failed:', error);
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try { chrome.runtime.sendMessage({ action: 'tts-model-status', status: 'error', data: { message: String(error && error.message ? error.message : error) } }); } catch(e){}
            }
            return null;
        }
    }

    getSpeakerIdForLanguage(lang) {
        return 'fra';
    }
}

export default TTSPipeline;