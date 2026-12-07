// Lapangan Senja — every sound is made here, in code, with WebAudio: no audio
// files, no network. A whistle, a kick thump, a crowd cheer (filtered noise)
// and a short goal horn. Audio starts only after a user gesture, as browsers require.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, type, gain, when) {
    const ac = ensure();
    if (!ac || muted) return;
    const t0 = ac.currentTime + (when || 0);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(ac.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, gain, filterFreq, when) {
    const ac = ensure();
    if (!ac || muted) return;
    const t0 = ac.currentTime + (when || 0);
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = 0.8;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(g); g.connect(ac.destination);
    src.start(t0);
  }

  return {
    unlock() { const ac = ensure(); if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); },
    kick(power) { tone(140 + power * 60, 0.09, 'sine', 0.5); noise(0.06, 0.25, 900); },
    pass() { tone(320, 0.06, 'triangle', 0.25); },
    whistle(long) {
      tone(2350, 0.16, 'square', 0.16);
      tone(2350, 0.16, 'square', 0.16, 0.2);
      if (long) tone(2350, 0.5, 'square', 0.18, 0.42);
    },
    cheer() {
      noise(1.6, 0.5, 1100);
      noise(1.2, 0.35, 1800, 0.1);
      tone(523, 0.5, 'triangle', 0.12, 0.05);
      tone(659, 0.5, 'triangle', 0.12, 0.15);
      tone(784, 0.7, 'triangle', 0.14, 0.25);
    },
    groan() { noise(0.9, 0.25, 500); tone(196, 0.5, 'sawtooth', 0.06, 0.05); },
    save() { noise(0.5, 0.3, 1400); tone(440, 0.15, 'triangle', 0.15); },
    setMuted(value) { muted = !!value; },
    isMuted() { return muted; },
  };
}
