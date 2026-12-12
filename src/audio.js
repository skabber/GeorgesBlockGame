/**
 * Tiny synthesised sound effects with the Web Audio API – no audio assets needed.
 * The AudioContext is created lazily on the first user gesture.
 */

const MUTE_KEY = 'george-block-game.muted';

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false;
  }

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone({ freq = 440, endFreq = freq, type = 'sine', duration = 0.15, volume = 0.3, delay = 0 }) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  function noise({ duration = 0.3, volume = 0.4, delay = 0, filterStart = 2000, filterEnd = 200 }) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const length = Math.ceil(c.sampleRate * duration);
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = c.createBufferSource();
    source.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterStart, t0);
    filter.frequency.exponentialRampToValueAtTime(filterEnd, t0 + duration);
    const gain = c.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(t0);
    source.stop(t0 + duration);
  }

  return {
    /** Call from a user gesture so the browser lets us start audio. */
    unlock() {
      ensure();
    },
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      try {
        localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // ignore
      }
      if (!muted) ensure();
      return muted;
    },
    pickup() {
      tone({ freq: 480, endFreq: 720, type: 'triangle', duration: 0.08, volume: 0.18 });
    },
    place() {
      noise({ duration: 0.12, volume: 0.5, filterStart: 900, filterEnd: 200 });
      tone({ freq: 190, endFreq: 110, type: 'sine', duration: 0.14, volume: 0.35 });
    },
    invalid() {
      tone({ freq: 170, endFreq: 120, type: 'square', duration: 0.16, volume: 0.07 });
    },
    /** A line turning into water: a rush of noise sweeping down, plus droplets plinking. */
    splash(lines = 1) {
      noise({ duration: 0.45, volume: 0.6, filterStart: 6000, filterEnd: 400 });
      for (let i = 0; i < 4 + 2 * lines; i++) {
        tone({
          freq: 700 + Math.random() * 700,
          endFreq: 300 + Math.random() * 200,
          type: 'sine',
          duration: 0.09,
          volume: 0.12,
          delay: Math.random() * 0.4,
        });
      }
    },
    refill() {
      [0, 1, 2].forEach((i) =>
        tone({ freq: 300 + i * 90, endFreq: 430 + i * 90, type: 'sine', duration: 0.1, volume: 0.14, delay: 0.08 * i }),
      );
    },
    gameOver() {
      [392, 330, 262, 196].forEach((f, i) =>
        tone({ freq: f, type: 'triangle', duration: 0.35, volume: 0.25, delay: 0.22 * i }),
      );
    },
    highScore() {
      [523, 659, 784, 1047].forEach((f, i) =>
        tone({ freq: f, type: 'triangle', duration: 0.25, volume: 0.2, delay: 0.1 * i }),
      );
    },
  };
}
