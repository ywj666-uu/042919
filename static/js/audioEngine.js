const AudioEngine = (function() {
    'use strict';

    let audioContext = null;
    let masterGain = null;
    let oscillators = {};
    let filters = {};
    let lfos = {};
    let envelopes = {};
    let isInitialized = false;

    let state = {
        a: 1, b: 0, c: 0,
        realRoots: [],
        discriminant: 0,
        volume: 0.5,
        isPlaying: false,
        isMuted: false
    };

    let callbacks = {
        onPlayStateChange: null
    };

    function init() {
        if (isInitialized) return;

        try {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            audioContext = new AudioContextClass();
            
            masterGain = audioContext.createGain();
            masterGain.gain.value = state.volume;
            masterGain.connect(audioContext.destination);

            createOscillators();
            createFilters();
            createLFOs();
            createEnvelopes();

            isInitialized = true;
            console.log('[AudioEngine] Initialized successfully');
        } catch (error) {
            console.error('[AudioEngine] Failed to initialize:', error);
        }
    }

    function createOscillators() {
        oscillators = {
            fundamental: {
                oscillator: audioContext.createOscillator(),
                gain: audioContext.createGain()
            },
            harmonic1: {
                oscillator: audioContext.createOscillator(),
                gain: audioContext.createGain()
            },
            harmonic2: {
                oscillator: audioContext.createOscillator(),
                gain: audioContext.createGain()
            },
            sub: {
                oscillator: audioContext.createOscillator(),
                gain: audioContext.createGain()
            },
            noise: {
                node: createNoiseSource(),
                gain: audioContext.createGain()
            }
        };

        oscillators.fundamental.oscillator.type = 'sine';
        oscillators.harmonic1.oscillator.type = 'triangle';
        oscillators.harmonic2.oscillator.type = 'square';
        oscillators.sub.oscillator.type = 'sine';

        oscillators.fundamental.gain.gain.value = 0;
        oscillators.harmonic1.gain.gain.value = 0;
        oscillators.harmonic2.gain.gain.value = 0;
        oscillators.sub.gain.gain.value = 0;
        oscillators.noise.gain.gain.value = 0;

        oscillators.fundamental.oscillator.start();
        oscillators.harmonic1.oscillator.start();
        oscillators.harmonic2.oscillator.start();
        oscillators.sub.oscillator.start();
        oscillators.noise.node.start();

        [
            oscillators.fundamental,
            oscillators.harmonic1,
            oscillators.harmonic2,
            oscillators.sub,
            oscillators.noise
        ].forEach(o => {
            o.gain.connect(masterGain);
        });
    }

    function createNoiseSource() {
        const bufferSize = 2 * audioContext.sampleRate;
        const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            output[i] = (lastOut + (0.02 * white)) / 1.02;
            lastOut = output[i];
            output[i] *= 3.5;
        }

        const noiseSource = audioContext.createBufferSource();
        noiseSource.buffer = noiseBuffer;
        noiseSource.loop = true;
        
        return noiseSource;
    }

    function createFilters() {
        filters = {
            lowpass: audioContext.createBiquadFilter(),
            highpass: audioContext.createBiquadFilter(),
            bandpass: audioContext.createBiquadFilter()
        };

        filters.lowpass.type = 'lowpass';
        filters.highpass.type = 'highpass';
        filters.bandpass.type = 'bandpass';

        filters.lowpass.frequency.value = 5000;
        filters.highpass.frequency.value = 20;
        filters.bandpass.frequency.value = 1000;
        filters.bandpass.Q.value = 1;

        filters.lowpass.Q.value = 1;
        filters.highpass.Q.value = 1;
    }

    function createLFOs() {
        lfos = {
            frequency: {
                oscillator: audioContext.createOscillator(),
                gain: audioContext.createGain()
            },
            amplitude: {
                oscillator: audioContext.createOscillator(),
                gain: audioContext.createGain()
            },
            filter: {
                oscillator: audioContext.createOscillator(),
                gain: audioContext.createGain()
            }
        };

        lfos.frequency.oscillator.type = 'sine';
        lfos.amplitude.oscillator.type = 'triangle';
        lfos.filter.oscillator.type = 'sine';

        lfos.frequency.gain.gain.value = 0;
        lfos.amplitude.gain.gain.value = 0;
        lfos.filter.gain.gain.value = 0;

        lfos.frequency.oscillator.start();
        lfos.amplitude.oscillator.start();
        lfos.filter.oscillator.start();
    }

    function createEnvelopes() {
        envelopes = {
            attack: 0.1,
            decay: 0.3,
            sustain: 0.5,
            release: 1.0
        };
    }

    function ensureInitialized() {
        if (!isInitialized) {
            init();
        }
        if (audioContext && audioContext.state === 'suspended') {
            audioContext.resume();
        }
    }

    function setCoefficients(a, b, c) {
        state.a = a;
        state.b = b;
        state.c = c;
        state.discriminant = b * b - 4 * a * c;
        state.realRoots = calculateRoots(a, b, c);
        
        updateAudioMapping();
    }

    function calculateRoots(a, b, c) {
        const discriminant = b * b - 4 * a * c;
        if (discriminant > 0) {
            const x1 = (-b + Math.sqrt(discriminant)) / (2 * a);
            const x2 = (-b - Math.sqrt(discriminant)) / (2 * a);
            return [x1, x2];
        } else if (Math.abs(discriminant) < 0.0001) {
            const x = -b / (2 * a);
            return [x];
        }
        return [];
    }

    function updateAudioMapping() {
        if (!isInitialized) return;

        const a = state.a;
        const b = state.b;
        const c = state.c;
        const discriminant = state.discriminant;
        const roots = state.realRoots;

        const baseFreq = mapCoefficientToFrequency(a);
        const harmonicRatio = Math.abs(b) / 10;
        const subRatio = Math.abs(c) / 50;

        oscillators.fundamental.oscillator.frequency.setTargetAtTime(
            baseFreq,
            audioContext.currentTime,
            0.1
        );

        oscillators.harmonic1.oscillator.frequency.setTargetAtTime(
            baseFreq * (2 + harmonicRatio),
            audioContext.currentTime,
            0.1
        );

        oscillators.harmonic2.oscillator.frequency.setTargetAtTime(
            baseFreq * (3 + harmonicRatio * 0.5),
            audioContext.currentTime,
            0.1
        );

        oscillators.sub.oscillator.frequency.setTargetAtTime(
            baseFreq * (0.5 - subRatio * 0.3),
            audioContext.currentTime,
            0.1
        );

        const openAmplitude = mapOpennessToAmplitude(a);
        const shiftModulation = mapShiftToModulation(b);
        const interceptColor = mapInterceptToColor(c);
        const discriminantHarmony = mapDiscriminantToHarmony(discriminant);

        oscillators.fundamental.gain.gain.setTargetAtTime(
            openAmplitude * 0.6 * discriminantHarmony.fundamental,
            audioContext.currentTime,
            0.1
        );

        oscillators.harmonic1.gain.gain.setTargetAtTime(
            openAmplitude * 0.3 * discriminantHarmony.harmonic1,
            audioContext.currentTime,
            0.1
        );

        oscillators.harmonic2.gain.gain.setTargetAtTime(
            openAmplitude * 0.2 * discriminantHarmony.harmonic2,
            audioContext.currentTime,
            0.1
        );

        oscillators.sub.gain.gain.setTargetAtTime(
            openAmplitude * 0.4 * discriminantHarmony.sub,
            audioContext.currentTime,
            0.1
        );

        const noiseAmount = discriminant < 0 ? 0.15 : 0.02;
        oscillators.noise.gain.gain.setTargetAtTime(
            noiseAmount,
            audioContext.currentTime,
            0.3
        );

        filters.lowpass.frequency.setTargetAtTime(
            1000 + interceptColor * 4000,
            audioContext.currentTime,
            0.2
        );

        filters.bandpass.Q.setTargetAtTime(
            1 + Math.abs(shiftModulation) * 5,
            audioContext.currentTime,
            0.1
        );

        lfos.frequency.oscillator.frequency.setTargetAtTime(
            Math.abs(shiftModulation) * 5,
            audioContext.currentTime,
            0.1
        );

        lfos.frequency.gain.gain.setTargetAtTime(
            Math.abs(shiftModulation) * 20,
            audioContext.currentTime,
            0.1
        );

        playRootTones(roots);
    }

    function mapCoefficientToFrequency(a) {
        const aAbs = Math.abs(a);
        const clampedA = Math.max(0.1, Math.min(10, aAbs));
        
        const minFreq = 80;
        const maxFreq = 880;
        
        return minFreq + (Math.log(clampedA) / Math.log(10)) * (maxFreq - minFreq);
    }

    function mapOpennessToAmplitude(a) {
        const aAbs = Math.abs(a);
        const clampedA = Math.max(0.1, Math.min(10, aAbs));
        
        return 0.2 + (1 - Math.log(clampedA) / Math.log(10)) * 0.6;
    }

    function mapShiftToModulation(b) {
        return Math.max(-1, Math.min(1, b / 20));
    }

    function mapInterceptToColor(c) {
        return Math.max(0, Math.min(1, (c + 50) / 100));
    }

    function mapDiscriminantToHarmony(discriminant) {
        if (discriminant > 1) {
            return {
                fundamental: 1.0,
                harmonic1: 0.8,
                harmonic2: 0.6,
                sub: 0.5
            };
        } else if (Math.abs(discriminant) <= 1) {
            return {
                fundamental: 1.0,
                harmonic1: 0.2,
                harmonic2: 0.1,
                sub: 0.8
            };
        } else {
            return {
                fundamental: 0.6,
                harmonic1: 0.3,
                harmonic2: 0.2,
                sub: 1.0
            };
        }
    }

    function playRootTones(roots) {
        if (roots.length === 0) return;

        roots.forEach((root, index) => {
            const rootFreq = mapRootToFrequency(root);
            
            const osc = audioContext.createOscillator();
            const gain = audioContext.createGain();
            
            osc.type = index === 0 ? 'sine' : 'triangle';
            osc.frequency.value = rootFreq;
            
            gain.gain.setValueAtTime(0, audioContext.currentTime);
            gain.gain.linearRampToValueAtTime(0.15, audioContext.currentTime + 0.1);
            gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 1.0);
            
            osc.connect(gain);
            gain.connect(masterGain);
            
            osc.start(audioContext.currentTime);
            osc.stop(audioContext.currentTime + 1.0);
        });
    }

    function mapRootToFrequency(root) {
        const baseMidi = 60;
        const midiOffset = root * 2;
        const midi = Math.round(baseMidi + midiOffset);
        
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    function playEquationSound() {
        ensureInitialized();
        state.isPlaying = true;
        
        updateAudioMapping();
        
        if (callbacks.onPlayStateChange) {
            callbacks.onPlayStateChange(state.isPlaying);
        }
    }

    function stopEquationSound() {
        if (!isInitialized) return;
        
        const now = audioContext.currentTime;
        
        Object.values(oscillators).forEach(osc => {
            if (osc.gain) {
                osc.gain.gain.cancelScheduledValues(now);
                osc.gain.gain.setTargetAtTime(0, now, 0.3);
            }
        });
        
        state.isPlaying = false;
        
        if (callbacks.onPlayStateChange) {
            callbacks.onPlayStateChange(state.isPlaying);
        }
    }

    function togglePlay() {
        if (state.isPlaying) {
            stopEquationSound();
        } else {
            playEquationSound();
        }
    }

    function playNote(frequency, duration = 0.3, type = 'sine') {
        ensureInitialized();
        
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        
        osc.type = type;
        osc.frequency.value = frequency;
        
        const now = audioContext.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(state.volume * 0.5, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        
        osc.connect(gain);
        gain.connect(masterGain);
        
        osc.start(now);
        osc.stop(now + duration);
    }

    function playSuccessSound() {
        playNote(523.25, 0.15, 'sine');
        setTimeout(() => playNote(659.25, 0.15, 'sine'), 100);
        setTimeout(() => playNote(783.99, 0.2, 'sine'), 200);
    }

    function playErrorSound() {
        playNote(200, 0.1, 'square');
        setTimeout(() => playNote(150, 0.15, 'square'), 100);
    }

    function playHintSound() {
        playNote(440, 0.1, 'triangle');
    }

    function setVolume(value) {
        state.volume = Math.max(0, Math.min(1, value));
        
        if (masterGain) {
            masterGain.gain.setTargetAtTime(
                state.isMuted ? 0 : state.volume,
                audioContext.currentTime,
                0.1
            );
        }
    }

    function toggleMute() {
        state.isMuted = !state.isMuted;
        
        if (masterGain) {
            masterGain.gain.setTargetAtTime(
                state.isMuted ? 0 : state.volume,
                audioContext.currentTime,
                0.1
            );
        }
        
        return state.isMuted;
    }

    function isMuted() {
        return state.isMuted;
    }

    function isPlaying() {
        return state.isPlaying;
    }

    function getState() {
        return {
            ...state,
            isInitialized: isInitialized
        };
    }

    function setCallback(name, callback) {
        if (callbacks.hasOwnProperty(name)) {
            callbacks[name] = callback;
        }
    }

    function getEquationDescription() {
        const a = state.a;
        const b = state.b;
        const c = state.c;
        const discriminant = state.discriminant;

        let description = '这是一个';
        
        if (a > 0) {
            description += '开口向上的抛物线。';
            description += '基音较低，代表抛物线开阔舒展。';
        } else {
            description += '开口向下的抛物线。';
            description += '基音较高，代表抛物线收敛紧凑。';
        }

        if (Math.abs(b) > 5) {
            description += '轴偏移较大，带有明显的颤音效果。';
        }

        if (discriminant > 0) {
            description += '判别式为正，有两个实根，音色和谐明亮。';
        } else if (Math.abs(discriminant) < 0.001) {
            description += '判别式为零，有一个重根，音色低沉统一。';
        } else {
            description += '判别式为负，没有实根，带有神秘的噪音效果。';
        }

        if (state.realRoots.length > 0) {
            description += `根的位置: ${state.realRoots.map(r => r.toFixed(2)).join(', ')}`;
        }

        return description;
    }

    function destroy() {
        if (audioContext) {
            audioContext.close();
        }
        isInitialized = false;
    }

    return {
        init: init,
        setCoefficients: setCoefficients,
        playEquationSound: playEquationSound,
        stopEquationSound: stopEquationSound,
        togglePlay: togglePlay,
        playNote: playNote,
        playSuccessSound: playSuccessSound,
        playErrorSound: playErrorSound,
        playHintSound: playHintSound,
        setVolume: setVolume,
        toggleMute: toggleMute,
        isMuted: isMuted,
        isPlaying: isPlaying,
        getState: getState,
        getEquationDescription: getEquationDescription,
        setCallback: setCallback,
        destroy: destroy
    };

})();
