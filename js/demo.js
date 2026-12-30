// Attract-mode auto-play (v1.1): an AI bot that plays the real deterministic
// engine in real time behind the attract screen, so people walking past the
// booth see the game being played before they touch anything.

import { mulberry32 } from './rng.js';

/** Scripted skill profile for the demo bot (a strong "regular gamer" bot). */
export const DEMO_PROFILE = {
  name: 'Demo — Pro bot',
  flickDelay: 330,
  flickMiss: 0,
  reactMs: 230,
  stealBias: 0.16,
  stealMiss: 0,
};

export class LiveBot {
  constructor(seed, profile = DEMO_PROFILE) {
    this.profile = profile;
    this.j = mulberry32(((seed ^ 0x9e3779b9) >>> 0) || 1);
    this.pending = null;
    this.flickTargetId = -1;
    this.reactTrial = -1;
    this.stealRep = -1;
  }

  /** Look at the live engine state and schedule the next human-like input. */
  observe(eng) {
    const p = this.profile;
    if (eng.phase === 'flick' && eng.flick.active) {
      const tg = eng.flick.active;
      if (tg.id !== this.flickTargetId) {
        this.flickTargetId = tg.id;
        const delay = Math.max(90, p.flickDelay * (0.8 + this.j() * 0.4));
        const miss = p.flickMiss && this.j() < p.flickMiss;
        this.pending = {
          t: tg.spawnT + delay,
          kind: 'pointer',
          x: Math.round(tg.x + (this.j() - 0.5) * 10 + (miss ? 500 : 0)),
          y: Math.round(tg.y + (this.j() - 0.5) * 10),
        };
      }
    } else if (eng.phase === 'react') {
      const r = eng.react;
      if (r.status === 'go' && this.reactTrial !== r.trial) {
        this.reactTrial = r.trial;
        this.pending = { t: r.goT + Math.max(120, p.reactMs * (0.85 + this.j() * 0.3)), kind: 'key' };
      }
    } else if (eng.phase === 'steal') {
      const s = eng.steal;
      if (s.status === 'active' && this.stealRep !== s.rep) {
        this.stealRep = s.rep;
        const bias = p.stealBias * (this.j() * 2 - 1) * s.half * 0.45;
        const hpTarget = s.center + bias;
        this.pending = { t: s.armT + s.drainMs * (1 - hpTarget / 100), kind: 'key' };
      }
    }
  }

  /** Returns the scheduled input once its time has come, otherwise null. */
  due(t) {
    if (this.pending && this.pending.t <= t) {
      const p = this.pending;
      this.pending = null;
      return p;
    }
    return null;
  }
}
