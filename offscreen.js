// offscreen.js - Gère la lecture audio dans un document offscreen

// Crée un contexte audio une seule fois.
const audioContext = new AudioContext();

// Écoute les messages provenant du service worker (background.js).
chrome.runtime.onMessage.addListener(async (message) => {
    if (message.action === 'play-audio-offscreen') {
        if (message.audioData) {
            await playAudio(message.audioData);
        }
    }
});

/**
 * Décode les données audio brutes (Float32Array) et les joue.
 * @param {Array<number>} rawAudioData - Le tableau de données audio à jouer.
 */
async function playAudio(rawAudioData) {
    try {
        // Convertit le tableau simple en Float32Array.
        const audioData = new Float32Array(rawAudioData);

        // Crée un AudioBuffer. Le nombre de canaux est 1 (mono), 
        // la longueur est celle du tableau, et le sample rate est celui du modèle (par ex. 24000).
        const buffer = audioContext.createBuffer(
            1,                      // Nombre de canaux (mono)
            audioData.length,       // Nombre de 'frames' ou d'échantillons
            24000                   // Taux d'échantillonnage (doit correspondre à celui du modèle Kokoro)
        );

        // Remplit le buffer avec les données audio.
        buffer.copyToChannel(audioData, 0);

        // Crée une source pour jouer le buffer.
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(audioContext.destination);

        // Démarre la lecture.
        source.start(0);

        // Optionnel : ferme le document offscreen une fois la lecture terminée.
        source.onended = () => {
            source.disconnect();
            // Laisser le document ouvert peut être plus performant si on lit de l'audio fréquemment.
            // Pour fermer, décommenter la ligne suivante :
            // window.close(); 
        };

    } catch (error) {
        console.error('Error playing audio in offscreen document:', error);
    }
}