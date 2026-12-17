/* Windowseat procedural audio. No samples or external dependencies. */
(function (root) {
  'use strict';
  const TRACKS = Object.freeze(['rain', 'fire', 'cafe', 'keyboard', 'pages']);
  const clamp = n => Math.max(0, Math.min(1, Number.isFinite(Number(n)) ? Number(n) : 0));
  class WindowseatAudio {
    constructor(options = {}) {
      this.context = options.context || null;
      this.ownsContext = !options.context;
      this.levels = Object.fromEntries(TRACKS.map(id => [id, 0.5]));
      this.muted = Object.fromEntries(TRACKS.map(id => [id, false]));
      this.nodes = {}; this.sources = []; this.timers = new Set();
      this.running = false; this.disposed = false;
      this.random = options.random || Math.random;
    }
    _context() {
      if (this.disposed) throw new Error('Audio engine has been disposed');
      if (!this.context) this.context = new (root.AudioContext || root.webkitAudioContext)();
      return this.context;
    }
    _build() {
      if (this.master) return;
      const c = this._context();
      this.master = c.createGain(); this.master.gain.value = 0.36;
      const limiter = c.createWaveShaper();
      limiter.curve = Float32Array.from({ length: 4097 }, (_, i) => Math.tanh((i / 2048 - 1) * 1.5) * 0.72);
      limiter.oversample = '4x';
      this.master.connect(limiter); limiter.connect(c.destination); this.limiter = limiter;
      for (const id of TRACKS) {
        const gain = c.createGain(); gain.gain.value = this.muted[id] ? 0 : this.levels[id]; gain.connect(this.master); this.nodes[id] = gain;
      }
    }
    _filter(type, freq, q = 0.7) {
      const f = this.context.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f;
    }
    _noise(seconds = 3) {
      const c = this.context, b = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate), a = b.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = this.random() * 2 - 1;
      // Crossfade the tail into the head so the repeating buffer has no hard seam.
      const fade = Math.min(Math.floor(c.sampleRate * 0.025), Math.floor(a.length / 2));
      for (let i = 0; i < fade; i++) {
        const mix = (i + 1) / fade;
        a[a.length - fade + i] = a[a.length - fade + i] * (1 - mix) + a[i] * mix;
      }
      a[a.length - 1] = a[0];
      return b;
    }
    _loop(id, filters, volume) {
      const c = this.context, source = c.createBufferSource(); source.buffer = this.noise; source.loop = true;
      // Randomized phase decorrelates the three continuously looping textures.
      let last = source;
      for (const f of filters) { last.connect(f); last = f; }
      const gain = c.createGain(); gain.gain.setValueAtTime(0, c.currentTime); gain.gain.linearRampToValueAtTime(volume, c.currentTime + 0.12); last.connect(gain); gain.connect(this.nodes[id]);
      source.start(0, this.random() * (this.noise.duration - 0.01)); this.sources.push(source);
    }
    _burst(id, when, duration, freq, volume, type = 'bandpass') {
      const c = this.context, s = c.createBufferSource(), f = this._filter(type, freq, 0.65), g = c.createGain();
      s.buffer = this.noise; s.connect(f); f.connect(g); g.connect(this.nodes[id]);
      g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(volume, when + Math.min(0.018, duration / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      s.start(when, this.random() * Math.max(0, this.noise.duration - duration)); s.stop(when + duration + 0.01);
    }
    _tone(id, when, freq, duration, volume) {
      const c = this.context, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = freq; o.connect(g); g.connect(this.nodes[id]);
      g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(volume, when + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, when + duration); o.start(when); o.stop(when + duration + 0.01);
    }
    _schedule(id) {
      if (!this.running) return;
      const t = this.context.currentTime + 0.025, r = this.random;
      let delay;
      if (id === 'fire') { this._burst(id, t, 0.055 + r() * 0.11, 450 + r() * 900, 0.035); delay = 250 + r() * 1000; }
      if (id === 'keyboard') { this._burst(id, t, 0.045 + r() * 0.035, 500 + r() * 600, 0.035); delay = 180 + r() * 1600; }
      if (id === 'pages') {
        if (r() < 0.65) this._burst(id, t, 0.45 + r() * 0.4, 750, 0.055, 'lowpass');
        else this._tone(id, t, [440, 523.25, 587.33, 659.25][Math.floor(r() * 4)], 1.6, 0.018);
        delay = 9000 + r() * 14000;
      }
      const timer = setTimeout(() => { this.timers.delete(timer); this._schedule(id); }, delay); this.timers.add(timer);
    }
    async start() {
      const c = this._context(); this._build();
      // Called from a user gesture; resume must be requested before awaiting anything.
      const resumed = c.state === 'suspended' ? c.resume() : Promise.resolve();
      await resumed;
      if (this.disposed) throw new Error('Audio engine has been disposed');
      if (this.running) return;
      this.running = true; this.noise = this._noise();
      this._loop('rain', [this._filter('lowpass', 1600), this._filter('highpass', 140)], 0.12);
      this._loop('fire', [this._filter('lowpass', 430)], 0.055);
      this._loop('cafe', [this._filter('lowpass', 380), this._filter('highpass', 90)], 0.09);
      for (const id of ['fire', 'keyboard', 'pages']) this._schedule(id);
    }
    _track(id) { if (!TRACKS.includes(id)) throw new RangeError('Unknown track: ' + id); }
    _update(id) {
      if (!this.nodes[id]) return;
      const p = this.nodes[id].gain, t = this.context.currentTime;
      p.cancelScheduledValues(t); p.setTargetAtTime(this.muted[id] ? 0 : this.levels[id], t, 0.025);
    }
    setVolume(id, value) { this._track(id); this.levels[id] = clamp(value); this._update(id); }
    setMuted(id, muted) { this._track(id); this.muted[id] = Boolean(muted); this._update(id); }
    getTrack(id) { this._track(id); return { volume: this.levels[id], muted: this.muted[id] }; }
    async chime() {
      const c = this._context(); this._build();
      if (c.state === 'suspended') await c.resume();
      if (this.disposed) throw new Error('Audio engine has been disposed');
      // Separate from track controls, so timer completion remains audible when a track is muted.
      const t = c.currentTime + 0.02;
      const g = c.createGain(); g.gain.value = 1; g.connect(this.master);
      for (const [offset, freq] of [[0, 523.25], [0.19, 659.25]]) {
        const o = c.createOscillator(), env = c.createGain(), at = t + offset;
        o.type = 'sine'; o.frequency.value = freq; o.connect(env); env.connect(g);
        env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(0.025, at + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0001, at + 1.1); o.start(at); o.stop(at + 1.12);
      }
    }
    async dispose() {
      if (this.disposed) return;
      this.disposed = true; this.running = false;
      for (const timer of this.timers) clearTimeout(timer); this.timers.clear();
      for (const source of this.sources) { try { source.stop(); } catch (_) {} }
      this.sources = [];
      if (this.master) this.master.disconnect();
      if (this.ownsContext && this.context && this.context.state !== 'closed') await this.context.close();
    }
  }
  WindowseatAudio.TRACKS = TRACKS;
  root.WindowseatAudio = WindowseatAudio;
})(globalThis);
