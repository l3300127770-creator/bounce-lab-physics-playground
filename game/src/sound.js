// Sound: tiny synthesized pops, thuds and booms from one WebAudio context, no audio files.
// The context is created lazily on the first user gesture (browsers refuse it sooner), and
// every call is a no-op until then, so screenshot scenes stay silent and safe.

export function createSound() {
  let ctx = null;
  let lastThud = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freqFrom, freqTo, seconds, type, gainPeak) {
    const ac = ensure();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), t + seconds);
    gain.gain.setValueAtTime(gainPeak, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  function noise(seconds, gainPeak, lowpass) {
    const ac = ensure();
    if (!ac) return;
    const t = ac.currentTime;
    const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(gainPeak, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start(t);
  }

  return {
    unlock() { ensure(); },
    /** A cheerful blip when a shape is spawned; pitch falls as the shape grows. */
    pop(size) { tone(420 + Math.max(0, 260 - size * 3), 180, 0.09, 'sine', 0.12); },
    click() { tone(660, 520, 0.05, 'triangle', 0.06); },
    /** A soft thud for a hard landing, throttled so stacks settling stay quiet. */
    thud(strength) {
      const now = performance.now();
      if (now - lastThud < 70) return;
      lastThud = now;
      noise(0.08, Math.min(0.2, 0.05 + strength * 0.05), 420);
    },
    boom() {
      noise(0.5, 0.5, 300);
      tone(120, 34, 0.45, 'sine', 0.4);
    },
    spring() { tone(300, 720, 0.12, 'sine', 0.07); },
  };
}
