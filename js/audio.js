// Zero-asset sound design: every effect is synthesised live with Web Audio.
// No music, no samples, no third-party audio — the whole game stays offline
// friendly and free of copyright concerns.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.supported = typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.01);
    }
  }

  /** Must be called from a user gesture at least once (browser autoplay policy). */
  unlock() {
    if (!this.supported) return null;
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.55;
        this.master.connect(this.ctx.destination);
      } catch (e) {
        this.supported = false;
        return null;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /** @param {{freq?: number, freq2?: number|null, dur?: number, type?: string, vol?: number, when?: number}} opts */
  _tone({ freq = 500, freq2 = null, dur = 0.1, type = 'sine', vol = 0.2, when = 0.005 }) {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freq2 !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** @param {{dur?: number, vol?: number, freq?: number, q?: number, when?: number}} opts */
  _noise({ dur = 0.12, vol = 0.15, freq = 1200, q = 0.8, when = 0.005 }) {
    if (this.muted) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  ui() { this._tone({ freq: 740, dur: 0.045, type: 'square', vol: 0.06 }); }

  start() {
    [392, 523, 659, 784].forEach((f, i) => this._tone({ freq: f, dur: 0.09, type: 'triangle', vol: 0.16, when: 0.01 + i * 0.055 }));
  }

  /** Sound for an engine event. `data` is the engine event payload. */
  onEvent(ev) {
    switch (ev.type) {
      case 'target_spawn':
        this._tone({ freq: 620, dur: 0.025, type: 'sine', vol: 0.035 });
        break;
      case 'target_hit': {
        const f = Math.min(1500, 520 + ev.streak * 34);
        this._tone({ freq: f, dur: 0.07, type: 'triangle', vol: 0.16 });
        this._tone({ freq: f * 1.5, dur: 0.06, type: 'sine', vol: 0.07, when: 0.03 });
        break;
      }
      case 'target_expire':
        this._tone({ freq: 190, freq2: 110, dur: 0.16, type: 'sawtooth', vol: 0.08 });
        break;
      case 'miss_click':
        this._tone({ freq: 130, freq2: 70, dur: 0.12, type: 'square', vol: 0.1 });
        this._noise({ dur: 0.06, vol: 0.08, freq: 400 });
        break;
      case 'transition':
        this._noise({ dur: 0.32, vol: 0.1, freq: 900, q: 0.4 });
        this._tone({ freq: 330, freq2: 660, dur: 0.28, type: 'sine', vol: 0.08 });
        break;
      case 'round_start':
        break;
      case 'react_wait':
        this._tone({ freq: 300, dur: 0.09, type: 'sine', vol: 0.07 });
        break;
      case 'react_go':
        this._tone({ freq: 1040, dur: 0.12, type: 'square', vol: 0.13 });
        this._tone({ freq: 1560, dur: 0.16, type: 'triangle', vol: 0.12, when: 0.01 });
        break;
      case 'react_hit':
        this._tone({ freq: 880, dur: 0.07, type: 'triangle', vol: 0.15 });
        this._tone({ freq: 1320, dur: 0.11, type: 'triangle', vol: 0.13, when: 0.06 });
        break;
      case 'react_early':
      case 'react_timeout':
        this._tone({ freq: 180, freq2: 90, dur: 0.26, type: 'sawtooth', vol: 0.11 });
        break;
      case 'steal_arm':
        this._tone({ freq: 330, freq2: 520, dur: 0.16, type: 'sine', vol: 0.09 });
        break;
      case 'steal_hit':
        if (ev.perfect) {
          [1046, 1318, 1568, 2093].forEach((f, i) => this._tone({ freq: f, dur: 0.1, type: 'triangle', vol: 0.13, when: i * 0.045 }));
        } else {
          [784, 988].forEach((f, i) => this._tone({ freq: f, dur: 0.1, type: 'triangle', vol: 0.12, when: i * 0.05 }));
        }
        break;
      case 'steal_miss':
      case 'steal_expire':
        this._tone({ freq: 150, freq2: 80, dur: 0.22, type: 'sawtooth', vol: 0.1 });
        break;
      case 'round_end':
        [523, 659, 784].forEach((f, i) => this._tone({ freq: f, dur: 0.12, type: 'triangle', vol: 0.11, when: i * 0.06 }));
        break;
      case 'run_end': {
        const notes = [523, 659, 784, 1046, 1318];
        notes.forEach((f, i) => this._tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.14, when: i * 0.085 }));
        this._tone({ freq: 262, dur: 0.55, type: 'sine', vol: 0.1, when: 0.0 });
        break;
      }
      default:
        break;
    }
  }

  click() { this.ui(); }
}
