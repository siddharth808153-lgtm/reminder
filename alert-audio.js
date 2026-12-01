(() => {
  const SAMPLE_RATE = 44100;

  const PRESETS = {
    chime: [
      { freq: 523.25, delay: 0, duration: 0.42, type: "sine", gain: 0.42 },
      { freq: 659.25, delay: 0.12, duration: 0.46, type: "sine", gain: 0.42 },
      { freq: 783.99, delay: 0.24, duration: 0.68, type: "triangle", gain: 0.34 }
    ],
    bell: [
      { freq: 880, delay: 0, duration: 0.72, type: "sine", gain: 0.45 },
      { freq: 1318.51, delay: 0, duration: 0.45, type: "sine", gain: 0.22 },
      { freq: 880, delay: 0.32, duration: 0.8, type: "sine", gain: 0.38 }
    ],
    ping: [
      { freq: 783.99, delay: 0, duration: 0.26, type: "sine", gain: 0.45 },
      { freq: 1046.5, delay: 0.18, duration: 0.38, type: "sine", gain: 0.45 }
    ],
    urgent: [
      { freq: 880, delay: 0, duration: 0.16, type: "triangle", gain: 0.48 },
      { freq: 880, delay: 0.2, duration: 0.16, type: "triangle", gain: 0.48 },
      { freq: 1046.5, delay: 0.4, duration: 0.38, type: "triangle", gain: 0.52 }
    ]
  };

  const wavUrlCache = new Map();
  let sharedCtx = null;

  function sampleWave(type, phase) {
    if (type === "triangle") {
      return 2 * Math.abs(2 * (phase - Math.floor(phase + 0.5))) - 1;
    }
    return Math.sin(2 * Math.PI * phase);
  }

  function buildWavUrl(preset) {
    if (wavUrlCache.has(preset)) return wavUrlCache.get(preset);

    const notes = PRESETS[preset] || PRESETS.chime;
    const totalSec = Math.max(...notes.map(n => n.delay + n.duration)) + 0.05;
    const numSamples = Math.ceil(totalSec * SAMPLE_RATE);
    const mix = new Float32Array(numSamples);

    for (const n of notes) {
      const startIdx = Math.floor(n.delay * SAMPLE_RATE);
      const len = Math.floor(n.duration * SAMPLE_RATE);
      const attackLen = Math.max(1, Math.floor(0.015 * SAMPLE_RATE));

      for (let i = 0; i < len && startIdx + i < numSamples; i++) {
        const t = i / SAMPLE_RATE;
        const env = i < attackLen
          ? i / attackLen
          : Math.exp(-4.5 * ((i - attackLen) / Math.max(1, len - attackLen)));
        const val = sampleWave(n.type, n.freq * t) * n.gain * env;
        mix[startIdx + i] += val;
      }
    }

    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true); // PCM
    view.setUint16(20, 1, true); // linear PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, SAMPLE_RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, numSamples * 2, true);

    for (let i = 0; i < numSamples; i++) {
      const clamped = Math.max(-1, Math.min(1, mix[i]));
      view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
    }

    const url = URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
    wavUrlCache.set(preset, url);
    return url;
  }

  async function playWithAudioElement(preset, volume) {
    if (typeof Audio !== "function") return false;
    const url = buildWavUrl(preset);
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, volume));

    await audio.play();

    await new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        audio.removeEventListener("ended", done);
        audio.removeEventListener("error", done);
        resolve();
      };
      const timer = setTimeout(done, 2500);
      audio.addEventListener("ended", done, { once: true });
      audio.addEventListener("error", done, { once: true });
    });
    return true;
  }

  async function playWithWebAudio(preset, volume) {
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return false;
    if (!sharedCtx || sharedCtx.state === "closed") {
      sharedCtx = new Ctx();
    }
    if (sharedCtx.state === "suspended") {
      await Promise.race([
        sharedCtx.resume(),
        new Promise(resolve => setTimeout(resolve, 250))
      ]);
      if (sharedCtx.state !== "running") return false;
    }

    const notes = PRESETS[preset] || PRESETS.chime;
    const start = sharedCtx.currentTime + 0.02;
    let maxEnd = 0;

    for (const n of notes) {
      const osc = sharedCtx.createOscillator();
      const gain = sharedCtx.createGain();
      const t0 = start + n.delay;
      const t1 = t0 + n.duration;
      const peak = Math.max(0.001, Math.min(1, n.gain * volume));

      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, t0);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      osc.connect(gain);
      gain.connect(sharedCtx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);

      if (n.delay + n.duration > maxEnd) maxEnd = n.delay + n.duration;
    }

    await new Promise(resolve => setTimeout(resolve, Math.ceil(maxEnd * 1000) + 120));
    return true;
  }

  async function playSound(preset = "chime", volume = 0.9) {
    try {
      const played = await playWithAudioElement(preset, volume);
      if (played) return true;
    } catch {
      // Fallback to Web Audio if HTMLAudioElement playback is blocked
    }
    try {
      return await playWithWebAudio(preset, volume);
    } catch {
      return false;
    }
  }

  function triggerVibration(pattern = [220, 100, 220]) {
    const supported = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
    if (!supported) {
      return { supported: false, triggered: false };
    }
    try {
      const triggered = Boolean(navigator.vibrate(pattern));
      return { supported: true, triggered };
    } catch {
      return { supported: true, triggered: false };
    }
  }

  globalThis.MeetingAlertAudio = {
    playSound,
    triggerVibration
  };
})();
