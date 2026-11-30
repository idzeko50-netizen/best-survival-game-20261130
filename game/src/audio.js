// Tiny synthesized sounds: every effect is a WebAudio oscillator or filtered noise
// burst, built at run time. No audio files, no network, nothing copied.
export function createAudio() {
  let context = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      amp.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  function noise(dur, gain, lowFreq) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowFreq || 1200;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(gain || 0.1, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      src.connect(filter);
      filter.connect(amp);
      amp.connect(ctx.destination);
      src.start();
    } catch {
      // See tone(): sound never breaks the game.
    }
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() { return muted; },
    chop() { noise(0.09, 0.16, 900); tone(180, 0.08, 'triangle', 0.06, 90); },
    mine() { tone(420, 0.07, 'square', 0.05, 240); noise(0.05, 0.1, 2400); },
    pickup() { tone(660, 0.1, 'sine', 0.07, 990); },
    eat() { tone(320, 0.12, 'sine', 0.07, 520); tone(520, 0.1, 'sine', 0.05, 700); },
    craft() { tone(440, 0.1, 'triangle', 0.07); tone(660, 0.14, 'triangle', 0.07); },
    fireLit() { noise(0.5, 0.12, 600); tone(220, 0.3, 'sawtooth', 0.03, 110); },
    hurt() { tone(140, 0.22, 'sawtooth', 0.1, 70); },
    wolfGrowl() { tone(90, 0.5, 'sawtooth', 0.06, 55); noise(0.4, 0.05, 300); },
    wolfYelp() { tone(700, 0.18, 'square', 0.06, 240); },
    spearSwing() { noise(0.12, 0.09, 1800); },
    dawn() { tone(523, 0.4, 'sine', 0.05, 784); },
    startCrackle() {
      if (crackleTimer !== null) return;
      crackleTimer = setInterval(() => {
        if (!muted) noise(0.05 + Math.random() * 0.08, 0.02 + Math.random() * 0.03, 500 + Math.random() * 500);
      }, 320);
    },
    stopCrackle() {
      if (crackleTimer !== null) { clearInterval(crackleTimer); crackleTimer = null; }
    },
  };
}
