/**
 * Sands Arcade — Procedural Background Music Engine (Web Audio API)
 * Unique looping soundtrack for each of the 4 games.
 * Works 100% offline & inside Android WebView with zero external audio downloads.
 * Preferences saved in localStorage under 'sands_audio_prefs_v1'.
 */
(function () {
    const PREF_KEY = 'sands_audio_prefs_v1';
    const DEFAULTS = {
        enabled: true,
        volume: 0.6
    };

    function loadPrefs() {
        try {
            const raw = JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {};
            return {
                enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULTS.enabled,
                volume: typeof raw.volume === 'number' ? Math.max(0, Math.min(1, raw.volume)) : DEFAULTS.volume
            };
        } catch {
            return { ...DEFAULTS };
        }
    }

    function savePrefs(p) {
        try {
            localStorage.setItem(PREF_KEY, JSON.stringify(p));
        } catch {
            // ignore storage errors
        }
    }

    function detectGame() {
        const path = (window.location.pathname || '').toLowerCase();
        if (path.includes('snake')) return 'snake';
        if (path.includes('breakout')) return 'breakout';
        if (path.includes('flappy')) return 'flappy';
        return 'prince';
    }

    // MIDI note -> Hz
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);

    // 4 distinct game tracks (16-step patterns, null = rest)
    const TRACKS = {
        // Prince of the Sands — D Hijaz (Phrygian Dominant) desert palace adventure
        prince: {
            bpm: 118,
            leadWave: 'triangle',
            leadGain: 0.22,
            leadDecay: 0.34,
            bassWave: 'sine',
            bassGain: 0.28,
            melody: [62, null, 63, 66, 67, null, 66, 63, 62, null, 66, 67, 69, null, 67, 66],
            arp:    [74, 70, 69, 66, 74, 70, 67, 66, 74, 69, 66, 63, 69, 66, 63, 62],
            bass:   [38, null, null, 38, null, 45, null, null, 38, null, null, 39, null, 38, null, null],
            kick:   [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1],
            hat:    [0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0]
        },
        // Desert Viper — E minor pentatonic hypnotic mosaic groove
        snake: {
            bpm: 126,
            leadWave: 'sine',
            leadGain: 0.2,
            leadDecay: 0.22,
            bassWave: 'triangle',
            bassGain: 0.2,
            melody: [64, null, 67, null, 71, 67, null, 69, 64, null, 74, null, 71, null, 69, 67],
            arp:    [76, 79, 76, 71, 79, 76, 74, 71, 76, 79, 83, 79, 76, 74, 71, 69],
            bass:   [40, null, 40, null, 43, null, 45, null, 40, null, 40, null, 47, null, 45, null],
            kick:   [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
            hat:    [1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 0]
        },
        // Sapphire Breaker — C major / A minor crystal arcade synthwave
        breakout: {
            bpm: 136,
            leadWave: 'sawtooth',
            leadGain: 0.1,
            leadDecay: 0.2,
            bassWave: 'triangle',
            bassGain: 0.22,
            melody: [72, 76, 79, null, 76, 79, 84, null, 79, 76, 74, null, 71, 74, 79, null],
            arp:    [60, 64, 67, 72, 60, 64, 67, 72, 57, 60, 64, 69, 55, 59, 62, 67],
            bass:   [48, null, 48, null, 48, null, 48, null, 45, null, 45, null, 43, null, 43, null],
            kick:   [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
            hat:    [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0]
        },
        // Sky Carpet — F Lydian breezy twilight soaring theme
        flappy: {
            bpm: 108,
            leadWave: 'triangle',
            leadGain: 0.19,
            leadDecay: 0.44,
            bassWave: 'sine',
            bassGain: 0.22,
            melody: [65, null, 69, 72, null, 71, 69, null, 67, null, 72, 76, null, 74, 72, null],
            arp:    [77, null, 72, null, 81, null, 76, null, 79, null, 74, null, 84, null, 79, null],
            bass:   [41, null, null, null, 41, null, null, null, 43, null, null, null, 48, null, null, null],
            kick:   [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
            hat:    [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0]
        }
    };

    let prefs = loadPrefs();
    const gameId = detectGame();
    const track = TRACKS[gameId] || TRACKS.prince;

    let ctx = null;
    let masterGain = null;
    let timer = null;
    let stepIdx = 0;
    let unlocked = false;
    let noiseBuffer = null;

    function ensureContext() {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ctx = new AC();
            masterGain = ctx.createGain();
            // Gentle overall cap so music sits comfortably under focus
            masterGain.gain.value = prefs.enabled ? prefs.volume * 0.42 : 0;
            masterGain.connect(ctx.destination);

            // Short white-noise buffer for subtle hi-hat / shaker
            const len = Math.floor(ctx.sampleRate * 0.08);
            noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
            const data = noiseBuffer.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        }
        return ctx;
    }

    function applyGain() {
        if (!ctx || !masterGain) return;
        const target = prefs.enabled ? prefs.volume * 0.42 : 0;
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(target, now, 0.04);
    }

    function playTone(midi, wave, peak, decay, detune = 0, filterFreq = 0) {
        if (!ctx || !masterGain || midi == null) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(hz(midi), now);
        if (detune) osc.detune.value = detune;

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peak, now + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

        if (filterFreq > 0) {
            const flt = ctx.createBiquadFilter();
            flt.type = 'lowpass';
            flt.frequency.setValueAtTime(filterFreq, now);
            osc.connect(flt);
            flt.connect(env);
        } else {
            osc.connect(env);
        }
        env.connect(masterGain);
        osc.start(now);
        osc.stop(now + decay + 0.03);
    }

    function playKick() {
        if (!ctx || !masterGain) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        env.gain.setValueAtTime(0.28, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        osc.connect(env);
        env.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.2);
    }

    function playHat() {
        if (!ctx || !masterGain || !noiseBuffer) return;
        const now = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6000, now);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.055, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        src.connect(hp);
        hp.connect(env);
        env.connect(masterGain);
        src.start(now);
        src.stop(now + 0.07);
    }

    function tick() {
        if (!ctx || ctx.state !== 'running' || !prefs.enabled || prefs.volume <= 0) return;
        const i = stepIdx % 16;
        stepIdx++;

        const m = track.melody[i];
        const a = track.arp[i];
        const b = track.bass[i];

        if (m != null) {
            playTone(m, track.leadWave, track.leadGain, track.leadDecay, 0, track.leadWave === 'sawtooth' ? 1400 : 2600);
        }
        if (a != null) {
            playTone(a, 'sine', 0.065, 0.18, 4, 2200);
        }
        if (b != null) {
            playTone(b, track.bassWave, track.bassGain, 0.36, 0, 420);
        }
        if (track.kick[i]) playKick();
        if (track.hat[i]) playHat();
    }

    function startLoop() {
        if (timer) return;
        const stepMs = Math.round((60 / track.bpm / 4) * 1000 * 2); // eighth-note groove
        timer = setInterval(tick, stepMs);
    }

    function stopLoop() {
        if (timer) {
            clearInterval(timer);
            timer = null;
        }
    }

    function unlock() {
        const c = ensureContext();
        if (!c) return;
        if (c.state === 'suspended') {
            c.resume().catch(() => {});
        }
        unlocked = true;
        applyGain();
        if (prefs.enabled) startLoop();
    }

    function setEnabled(val) {
        prefs.enabled = Boolean(val);
        savePrefs(prefs);
        if (prefs.enabled) {
            unlock();
        } else {
            applyGain();
        }
    }

    function setVolume(vol) {
        const v = Math.max(0, Math.min(1, Number(vol)));
        prefs.volume = Number.isFinite(v) ? v : DEFAULTS.volume;
        if (prefs.volume > 0 && !prefs.enabled) {
            prefs.enabled = true;
        }
        savePrefs(prefs);
        if (unlocked || prefs.enabled) unlock();
        applyGain();
    }

    function reset() {
        prefs = { ...DEFAULTS };
        savePrefs(prefs);
        applyGain();
        if (unlocked) startLoop();
    }

    // Unlock audio on first user gesture (required by mobile & desktop browsers)
    function onFirstGesture() {
        unlock();
        window.removeEventListener('pointerdown', onFirstGesture, true);
        window.removeEventListener('keydown', onFirstGesture, true);
    }
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });

    // Pause music when app/tab goes to background
    document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) {
            ctx.suspend().catch(() => {});
        } else if (unlocked && prefs.enabled) {
            ctx.resume().catch(() => {});
        }
    });

    window.SandsAudio = {
        gameId,
        getPrefs: () => ({ ...prefs }),
        setEnabled,
        setVolume,
        toggle: () => { setEnabled(!prefs.enabled); return prefs.enabled; },
        unlock,
        reset,
        start: unlock,
        stop: stopLoop
    };
})();

