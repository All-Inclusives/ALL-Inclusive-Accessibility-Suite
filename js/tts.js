// js/tts.js - Module pour la synthèse vocale avec transformers.js

import { pipeline, env } from './lib/transformers.min.js';

// Configuration de l'environnement pour autoriser les modèles locaux et optimiser les backends
env.allowLocalModels = true;
env.backends.onnx.wasm.numThreads = 1;

class TTSPipeline {
    static instance = null;
    static model_id = 'Xenova/kokoro-speech-synthesis-t5-base';

    constructor() {
        this.synthesiser = null;
        this.status = 'unloaded'; // unloaded, loading, ready, error
    }

    static async getInstance() {
        if (this.instance === null) {
            this.instance = new TTSPipeline();
            await this.instance.load();
        }
        return this.instance;
    }

    async load() {
        if (this.synthesiser !== null || this.status === 'loading') {
            console.log('TTS model already loading or loaded.');
            return;
        }

        this.status = 'loading';
        this.updateStatus('loading');

        try {
            console.log('Loading TTS model...');
            this.synthesiser = await pipeline('text-to-speech', TTSPipeline.model_id, {
                quantized: true, // Utiliser les modèles quantifiés pour de meilleures performances
                progress_callback: (data) => {
                    if (data.status === 'progress') {
                        this.updateStatus('loading', {
                            file: data.file,
                            progress: data.progress,
                        });
                    }
                }
            });
            this.status = 'ready';
            this.updateStatus('ready');
            console.log('TTS model loaded successfully.');
        } catch (error) {
            console.error('Failed to load TTS model:', error);
            this.status = 'error';
            this.updateStatus('error', { message: error.message });
        }
    }

    async synthesise(text, language) {
        if (this.status !== 'ready' || !this.synthesiser) {
            console.error('TTS synthesiser not ready.');
            // Tenter de recharger le modèle si l'état n'est pas prêt
            await TTSPipeline.getInstance();
            if (this.status !== 'ready') {
                return null;
            }
        }
        
        try {
            // Le modèle Kokoro utilise le speaker_id pour déterminer la langue.
            // Il faut mapper nos codes de langue à ceux attendus par le modèle.
            // Cette cartographie est une estimation et pourrait nécessiter des ajustements
            // en fonction de la documentation exacte du modèle.
            const speakerId = this.getSpeakerIdForLanguage(language);
            
            console.log(`Synthesising text with language: ${language} (Speaker ID: ${speakerId})`);
            
            const result = await this.synthesiser(text, {
                speaker_id: speakerId
            });

            console.log('Synthesis result:', result);
            return result.audio;

        } catch (error) {
            console.error('Speech synthesis failed:', error);
            return null;
        }
    }
    
    getSpeakerIdForLanguage(lang) {
        // La cartographie des langues pour Kokoro est basée sur des IDs numériques.
        // La liste exacte est à vérifier, mais voici une supposition basée sur d'autres modèles similaires.
        const langMap = {
            'en-us': 0,
            'en-gb': 1,
            'fr-fr': 2,
            'de-de': 3,
            'es-es': 4,
            'it-it': 5,
            'pt-br': 6,
            'zh-cn': 7,
            'ja-jp': 8,
            'ko-kr': 9,
            'hi-in': 10
        };
        // Retourne l'ID correspondant ou un ID par défaut (anglais US) si non trouvé.
        return langMap[lang.toLowerCase()] || 0;
    }

    updateStatus(status, data) {
        // Envoie un message au popup (et à d'autres parties de l'extension si nécessaire)
        chrome.runtime.sendMessage({
            action: 'tts-model-status',
            status: status,
            data: data
        }).catch(err => {
            if (err.message.includes("Could not establish connection")) {
                // Le popup n'est probablement pas ouvert, c'est normal.
            } else {
                console.error("Error sending TTS status message:", err);
            }
        });
        
        // Mettre à jour l'état interne
        this.status = status;
    }
}

export default TTSPipeline;