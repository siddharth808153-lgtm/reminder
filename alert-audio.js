(() => {
  const PRESETS = {
    chime: [
      { freq: 523.25, delay: 0, duration: 0.38, type: "sine", gain: 0.28 },
      { freq: 659.25, delay: 0.12, duration: 0.42, type: "sine", gain: 0.28 },
      { freq: 783.99, delay: 0.24, duration: 0.65, type: "triangle", gain: 0.22 }
    ],
    bell: [
      { freq: 880, delay: 0, duration: 0.75, type: "sine", gain: 0.32 },
      { freq: 1318.51, delay: 0, duration: 0.45, type: "sine", gain: 0.14 },
      { freq: 880, delay: 0.32, duration: 0.85, type: "sine", gain: 0.26 }
    ],
    ping: [
      { freq: 783.99, delay: 0, duration: 0.24, type: "sine", gain: 0.3 },
      { freq: 1046.5, delay: 0.18, duration: 0.36, type: "sine", gain: 0.3 }
    ],
    urgent: [
      { freq: 880, delay: 0, duration: 0.16, type: "triangle", gain: 0.32 },
      { freq: 880, delay: 0.2, duration: 0.16, type: "triangle", gain: 0.32 },
      { freq: 1046.5, delay: 0.4, duration: 0.38, type: "triangle", gain: 0.34 }
    ]
  };

  let sharedCtx = null;

  function getAudioContext() {
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedCtx || sharedCtx.state === "closed") {
      sharedCtx = new Ctx();
    }
    return sharedCtx;
  }

  async function playSound(preset = "chime", volume = 0.85) {
    const notes = PRESETS[preset] || PRESETS.chime;
    const ctx = getAudioContext();
    if (!ctx) return 0;

    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    const start = ctx.currentTime + 0.02;
    let maxEnd = 0;

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = start + n.delay;
      const t1 = t0 + n.duration;
      const peak = Math.max(0.001, Math.min(1, n.gain * volume));

      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, t0);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t0);
      osc.stop(t1 + 0.02);
      if (n.delay + n.duration > maxEnd) {
        maxEnd = n.delay + n.duration;
      }
    }

    return Math.ceil(maxEnd * 1000) + 120;
  }

  function triggerVibration(pattern = [220, 100, 220]) {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        return navigator.vibrate(pattern);
      }
    } catch {
      // Vibration API unsupported or blocked in this context
    }
    return false;
  }

  globalThis.MeetingAlertAudio = {
    playSound,
    triggerVibration
  };
})();
