// Small WebAudio sound effects, synthesised on the fly: no audio files,
// nothing to download. The context is created on the first player gesture
// (browsers refuse to start audio before one), and every effect is a
// short oscillator or filtered-noise envelope.

export function createAudio() {
  let context = null;
  let master = null;
  let lastReelClick = 0;

  function ensureContext() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);
    return true;
  }

  /** A pitched blip that glides from one frequency to another. */
  function tone(fromHz, toHz, seconds, type, volume, delay = 0) {
    if (!ensureContext()) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(fromHz, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, toHz), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain).connect(master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  /** A burst of filtered noise — splashes, snaps and reel clicks. */
  function noise(seconds, filterHz, volume, delay = 0) {
    if (!ensureContext()) return;
    const start = context.currentTime + delay;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      samples[index] = (Math.random() * 2 - 1) * (1 - index / length);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterHz;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter).connect(gain).connect(master);
    source.start(start);
  }

  return {
    /** Call from any press so the context exists before effects are due. */
    unlock() { ensureContext(); },
    castWhoosh() { noise(0.35, 900, 0.12); },
    plop() { tone(420, 140, 0.16, 'sine', 0.35); noise(0.12, 1400, 0.1); },
    nibble() { tone(700, 520, 0.07, 'sine', 0.12); },
    bite() { tone(980, 1320, 0.14, 'triangle', 0.3); tone(1320, 1560, 0.16, 'triangle', 0.25, 0.09); },
    splash(big = false) { noise(big ? 0.45 : 0.25, 1100, big ? 0.3 : 0.16); },
    reelClick() {
      const now = performance.now();
      if (now - lastReelClick < 90) return;
      lastReelClick = now;
      noise(0.03, 2600, 0.08);
    },
    snap() { noise(0.08, 3200, 0.3); tone(300, 90, 0.25, 'sawtooth', 0.12); },
    caught() {
      tone(659, 659, 0.14, 'triangle', 0.25);
      tone(880, 880, 0.14, 'triangle', 0.25, 0.12);
      tone(1175, 1175, 0.3, 'triangle', 0.28, 0.24);
    },
    coin() { tone(1568, 2093, 0.12, 'square', 0.08); },
    denied() { tone(220, 180, 0.16, 'square', 0.1); },
  };
}
