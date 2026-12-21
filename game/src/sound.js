// Tiny WebAudio bleeps, synthesised on the fly — no audio assets, no network.
// The context is created lazily on the first user gesture; every call is
// guarded so a browser without audio (or a muted tab) simply stays silent.

export function createSound() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }

  function tone(freq, dur, type = 'sine', vol = 1, delay = 0, slideTo = 0) {
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain).connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  function noise(dur, vol = 0.7, delay = 0) {
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      src.connect(filter).connect(gain).connect(master);
      src.start(t0);
    } catch {
      // Silent is fine.
    }
  }

  return {
    ensure,
    get muted() { return muted; },
    setMuted(value) { muted = !!value; },
    toggleMuted() { muted = !muted; return muted; },

    click() { tone(660, 0.07, 'triangle', 0.5); },
    pickup() { tone(523, 0.1, 'triangle', 0.7); tone(784, 0.14, 'triangle', 0.7, 0.08); },
    drop() { tone(880, 0.28, 'sine', 0.45, 0, 240); },
    perfect() {
      tone(784, 0.12, 'triangle', 0.8);
      tone(988, 0.12, 'triangle', 0.8, 0.09);
      tone(1319, 0.22, 'triangle', 0.9, 0.18);
    },
    good() { tone(659, 0.14, 'triangle', 0.75); tone(880, 0.2, 'triangle', 0.8, 0.1); },
    rescue() {
      tone(523, 0.12, 'triangle', 0.8);
      tone(659, 0.12, 'triangle', 0.8, 0.1);
      tone(784, 0.12, 'triangle', 0.8, 0.2);
      tone(1047, 0.3, 'triangle', 0.9, 0.3);
    },
    miss() { tone(220, 0.22, 'sawtooth', 0.35, 0, 110); noise(0.12, 0.25); },
    beacon() { tone(1175, 0.12, 'sine', 0.7); tone(1568, 0.2, 'sine', 0.7, 0.1); },
    crash() { noise(0.45, 0.9); tone(140, 0.4, 'sawtooth', 0.5, 0, 45); },
    level() { tone(440, 0.1, 'square', 0.3); tone(587, 0.1, 'square', 0.3, 0.1); tone(880, 0.18, 'square', 0.35, 0.2); },
    lowFuel() { tone(988, 0.09, 'square', 0.4); tone(988, 0.09, 'square', 0.4, 0.14); },
    refuel() { tone(330, 0.08, 'sine', 0.35); },
    gameOver() {
      tone(392, 0.25, 'triangle', 0.8);
      tone(330, 0.25, 'triangle', 0.8, 0.22);
      tone(262, 0.45, 'triangle', 0.85, 0.44);
    },
    win() {
      const notes = [523, 659, 784, 1047, 784, 1047, 1319];
      notes.forEach((f, i) => tone(f, 0.22, 'triangle', 0.8, i * 0.13));
    },
  };
}
