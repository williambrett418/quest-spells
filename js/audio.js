// Spell sounds in the headset, synthesised with Web Audio (no files to load).
// Each element has a pickup sound, a quiet loop while you hold the orb, a
// launch sound and an impact sound. Sounds are positioned in 3D (HRTF), so
// they come from the orb.
//   fire: crackle and whoosh · frost: tinkles and hiss · nature: rustle and chirps
//   arcane: shimmering chords · lightning: electric buzz, zaps and thunder

const rand = (a, b) => a + Math.random() * (b - a);

export class SpellAudio {
  constructor() {
    this.ctx = null;
    this.hold = null;
    // Browsers only allow audio after a user gesture
    const unlock = () => this.ensure();
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { passive: true });
  }

  ensure() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 1.1;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') {
      try { this.ctx.resume().catch(() => {}); } catch { /* not resumable yet */ }
    }
    return this.ctx;
  }

  // ── Building blocks ───────────────────────────────────────────────────────

  panner(pos) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 0.6;
    this.place(p, pos);
    p.connect(this.master);
    return p;
  }

  place(p, pos) {
    if (p.positionX) {
      p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
    } else {
      p.setPosition(pos.x, pos.y, pos.z);
    }
  }

  // Gain envelope: quick attack, exponential decay to silence.
  env(out, t, dur, gain, attack = 0.01) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);
    return g;
  }

  // Filtered noise burst. freq→freqEnd sweeps the filter.
  noise(out, t, dur, { type = 'bandpass', freq = 1000, freqEnd = freq, q = 1, gain = 0.5, attack = 0.01 } = {}) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    src.connect(f).connect(this.env(out, t, dur, gain, attack));
    src.start(t, rand(0, 1.5));
    src.stop(t + dur + 0.05);
  }

  // Oscillator tone. freq→freqEnd glides the pitch.
  tone(out, t, dur, { type = 'sine', freq = 440, freqEnd = freq, gain = 0.3, attack = 0.01 } = {}) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    o.connect(this.env(out, t, dur, gain, attack));
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // ── Public API ────────────────────────────────────────────────────────────

  // kind: 'pickup' | 'launch' | 'impact'
  play(element, kind, pos) {
    if (!this.ensure()) return;
    const recipe = ONE_SHOTS[element]?.[kind];
    if (recipe) recipe(this, this.panner(pos), this.ctx.currentTime + 0.01);
  }

  // A quiet loop that follows the held orb. getPos() returns its position.
  startHold(element, getPos) {
    this.stopHold();
    if (!this.ensure() || !LOOPS[element]) return;
    const out = this.panner(getPos());
    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    bus.gain.linearRampToValueAtTime(2, this.ctx.currentTime + 0.25); // loops are quiet; lift them a little
    bus.connect(out);
    const loop = LOOPS[element](this, bus);
    this.hold = { element, getPos, out, bus, ...loop };
  }

  stopHold() {
    const h = this.hold;
    if (!h) return;
    this.hold = null;
    const t = this.ctx.currentTime;
    h.bus.gain.cancelScheduledValues(t);
    h.bus.gain.setValueAtTime(h.bus.gain.value, t);
    h.bus.gain.linearRampToValueAtTime(0.0001, t + 0.15);
    for (const n of h.sources || []) n.stop(t + 0.2);
    setTimeout(() => h.out.disconnect(), 400);
  }

  // Every frame: move the listener with your head and the loop with the orb.
  update(dt, camera) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const m = camera.matrixWorld.elements;
    const [px, py, pz] = [m[12], m[13], m[14]];
    const [fx, fy, fz] = [-m[8], -m[9], -m[10]];
    const [ux, uy, uz] = [m[4], m[5], m[6]];
    if (l.positionX) {
      l.positionX.value = px; l.positionY.value = py; l.positionZ.value = pz;
      l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = fz;
      l.upX.value = ux; l.upY.value = uy; l.upZ.value = uz;
    } else {
      l.setPosition(px, py, pz);
      l.setOrientation(fx, fy, fz, ux, uy, uz);
    }
    const h = this.hold;
    if (h) {
      this.place(h.out, h.getPos());
      h.tick?.(dt);
    }
  }
}

// ── Recipes ─────────────────────────────────────────────────────────────────
// Each one-shot is (audio, out, startTime) => void.

const ONE_SHOTS = {
  red: { // Fire
    pickup: (a, o, t) => {
      a.noise(o, t, 0.5, { type: 'lowpass', freq: 300, freqEnd: 2500, gain: 0.5, attack: 0.08 });
      for (let i = 0; i < 6; i++) a.noise(o, t + rand(0, 0.4), 0.03, { type: 'highpass', freq: 2500, gain: 0.25 });
    },
    launch: (a, o, t) => {
      a.noise(o, t, 0.7, { type: 'bandpass', freq: 300, freqEnd: 3000, q: 0.7, gain: 0.8, attack: 0.05 });
      a.tone(o, t, 0.4, { type: 'sine', freq: 120, freqEnd: 50, gain: 0.4 });
    },
    impact: (a, o, t) => {
      a.noise(o, t, 1.2, { type: 'lowpass', freq: 1500, freqEnd: 150, gain: 0.8 });
      a.tone(o, t, 0.6, { type: 'sine', freq: 90, freqEnd: 35, gain: 0.6 });
      for (let i = 0; i < 10; i++) a.noise(o, t + rand(0.1, 0.9), 0.03, { type: 'highpass', freq: 3000, gain: 0.2 });
    },
  },
  blue: { // Frost
    pickup: (a, o, t) => {
      [2093, 2637, 3136].forEach((f, i) => a.tone(o, t + i * 0.06, 0.6, { freq: f, gain: 0.12 }));
      a.noise(o, t, 0.5, { type: 'highpass', freq: 5000, gain: 0.15, attack: 0.1 });
    },
    launch: (a, o, t) => {
      a.noise(o, t, 0.6, { type: 'bandpass', freq: 6000, freqEnd: 1500, q: 1.5, gain: 0.6, attack: 0.03 });
      a.tone(o, t, 0.5, { freq: 3500, freqEnd: 1800, gain: 0.1 });
    },
    impact: (a, o, t) => {
      a.noise(o, t, 0.4, { type: 'highpass', freq: 3000, gain: 0.5 });
      for (let i = 0; i < 14; i++) a.tone(o, t + rand(0, 0.35), rand(0.15, 0.4), { freq: rand(2000, 6000), gain: 0.07 });
    },
  },
  green: { // Nature
    pickup: (a, o, t) => {
      a.noise(o, t, 0.45, { type: 'bandpass', freq: 2500, q: 2, gain: 0.3, attack: 0.05 });
      a.tone(o, t, 0.5, { type: 'triangle', freq: 660, gain: 0.15 });
      a.tone(o, t + 0.08, 0.5, { type: 'triangle', freq: 880, gain: 0.12 });
    },
    launch: (a, o, t) => {
      a.noise(o, t, 0.6, { type: 'bandpass', freq: 800, freqEnd: 2500, q: 0.8, gain: 0.5, attack: 0.05 });
      [0.05, 0.18].forEach((d) => a.tone(o, t + d, 0.1, { freq: 2600, freqEnd: 4200, gain: 0.12 }));
    },
    impact: (a, o, t) => {
      a.noise(o, t, 0.8, { type: 'bandpass', freq: 3000, freqEnd: 1200, q: 1, gain: 0.5 });
      a.tone(o, t, 0.25, { type: 'triangle', freq: 180, freqEnd: 90, gain: 0.4 });
      a.tone(o, t + 0.25, 0.12, { freq: 3000, freqEnd: 4500, gain: 0.1 });
    },
  },
  purple: { // Arcane
    pickup: (a, o, t) => {
      [440, 554, 659, 880].forEach((f) => {
        a.tone(o, t, 1.0, { freq: f, gain: 0.08, attack: 0.25 });
        a.tone(o, t, 1.0, { freq: f * 1.005, gain: 0.06, attack: 0.25 });
      });
    },
    launch: (a, o, t) => {
      a.tone(o, t, 0.6, { freq: 300, freqEnd: 1400, gain: 0.2, attack: 0.05 });
      a.tone(o, t, 0.6, { freq: 450, freqEnd: 2100, gain: 0.12, attack: 0.05 });
      a.noise(o, t, 0.5, { type: 'highpass', freq: 4000, gain: 0.15, attack: 0.1 });
    },
    impact: (a, o, t) => {
      [523, 659, 784, 1047].forEach((f, i) => {
        for (let echo = 0; echo < 3; echo++) a.tone(o, t + i * 0.04 + echo * 0.18, 1.2, { freq: f, gain: 0.12 / (echo + 1) });
      });
    },
  },
  gold: { // Lightning
    pickup: (a, o, t) => {
      a.tone(o, t, 0.3, { type: 'sawtooth', freq: 1200, freqEnd: 90, gain: 0.15 });
      a.noise(o, t, 0.25, { type: 'highpass', freq: 3000, gain: 0.3 });
    },
    launch: (a, o, t) => {
      a.tone(o, t, 0.25, { type: 'square', freq: 2400, freqEnd: 80, gain: 0.18 });
      a.noise(o, t, 0.3, { type: 'bandpass', freq: 4000, freqEnd: 800, q: 0.8, gain: 0.5 });
    },
    impact: (a, o, t) => {
      a.noise(o, t, 0.15, { type: 'highpass', freq: 2000, gain: 0.9, attack: 0.002 });
      a.noise(o, t + 0.05, 1.6, { type: 'lowpass', freq: 600, freqEnd: 60, gain: 0.8, attack: 0.05 });
      a.tone(o, t, 0.12, { type: 'sawtooth', freq: 1800, freqEnd: 100, gain: 0.2 });
    },
  },
};

// Hold loops: (audio, bus) => { sources, tick? }. Kept quiet.
function loopNoise(a, bus, type, freq, q, gain) {
  const src = a.ctx.createBufferSource();
  src.buffer = a.noiseBuffer;
  src.loop = true;
  const f = a.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(bus);
  src.start();
  return { src, filter: f, gain: g };
}

function loopTone(a, bus, type, freq, gain) {
  const o = a.ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = a.ctx.createGain();
  g.gain.value = gain;
  o.connect(g).connect(bus);
  o.start();
  return { src: o, gain: g };
}

// Random short pops (crackle) at `rate` per second.
function crackle(a, bus, rate, opts) {
  return (dt) => {
    if (Math.random() < rate * dt) a.noise(bus, a.ctx.currentTime, rand(0.02, 0.05), opts);
  };
}

const LOOPS = {
  red: (a, bus) => {
    const roar = loopNoise(a, bus, 'lowpass', 400, 0.7, 0.12);
    return { sources: [roar.src], tick: crackle(a, bus, 14, { type: 'highpass', freq: 2500, gain: 0.18 }) };
  },
  blue: (a, bus) => {
    const hiss = loopNoise(a, bus, 'highpass', 6000, 0.7, 0.05);
    const tinkle = (dt) => {
      if (Math.random() < 2.5 * dt) a.tone(bus, a.ctx.currentTime, 0.4, { freq: rand(2500, 5000), gain: 0.05 });
    };
    return { sources: [hiss.src], tick: tinkle };
  },
  green: (a, bus) => {
    const rustle = loopNoise(a, bus, 'bandpass', 2200, 1.5, 0.06);
    let t = 0;
    return {
      sources: [rustle.src],
      tick: (dt) => { t += dt; rustle.gain.gain.value = 0.04 + 0.04 * Math.max(0, Math.sin(t * 3.1) * Math.sin(t * 1.7)); },
    };
  },
  purple: (a, bus) => {
    const pads = [220, 220 * 1.006, 330].map((f) => loopTone(a, bus, 'sine', f, 0.035));
    let t = 0;
    return {
      sources: pads.map((p) => p.src),
      tick: (dt) => { t += dt; pads.forEach((p, i) => { p.gain.gain.value = 0.03 + 0.015 * Math.sin(t * (2 + i)); }); },
    };
  },
  gold: (a, bus) => {
    const hum = loopTone(a, bus, 'sawtooth', 60, 0.025);
    const buzz = loopNoise(a, bus, 'bandpass', 3000, 3, 0.03);
    return { sources: [hum.src, buzz.src], tick: crackle(a, bus, 10, { type: 'highpass', freq: 3500, gain: 0.15 }) };
  },
};
