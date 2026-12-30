// Deterministic game engine for Cloud9 Reflex Arena.
//
// The engine is a pure, seeded state machine: given a seed and a recorded
// list of inputs { t, kind, x, y } it produces exactly the same events and
// scores on every machine. That is what makes instant replays and the
// leaderboard integrity check possible without storing any video.
//
// Coordinates live in the logical 1000 x 1000 arena space.

import { mulberry32 } from './rng.js';
import {
  FLICK, flickMultiplier,
  REACT, reactScore,
  STEAL, stealScore,
  TRANSITION, tierFor,
} from './config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class ArenaEngine {
  /**
   * @param {number} seed 32-bit unsigned integer (must be non-zero)
   */
  constructor(seed) {
    this.seed = (seed >>> 0) || 1;
    this.rng = mulberry32(this.seed);
    this.now = 0;
    this._pending = [];
    this.inputs = [];          // full input timeline recorded by input()
    this._targetId = 0;

    this.phase = 'flick';      // flick | transition | react | steal | done
    this.transition = null;
    this.completed = false;
    this.endT = null;

    this.flick = {
      startT: 0,
      endT: FLICK.duration,
      score: 0,
      streak: 0,
      bestStreak: 0,
      hits: 0,
      missClicks: 0,
      expires: 0,
      dtSum: 0,
      rawSum: 0,
      active: null,
      nextSpawnT: FLICK.firstSpawn,
      lastPos: null,
    };

    this.react = {
      startT: null,
      trial: 0,
      trials: REACT.trials,
      status: 'idle',          // idle | wait | go | feedback | done
      armT: 0,
      goT: 0,
      timeoutT: 0,
      feedback: null,
      feedbackEnd: 0,
      results: [],
    };

    this.steal = {
      startT: null,
      rep: 0,
      reps: STEAL.reps,
      status: 'idle',          // idle | active | feedback | done
      armT: 0,
      drainMs: 0,
      center: 0,
      half: 0,
      expireT: 0,
      feedback: null,
      feedbackEnd: 0,
      results: [],
    };
  }

  // ------------------------------------------------------------------ helpers

  _emit(t, type, data = {}) {
    this._pending.push({ t, type, ...data });
  }

  _drain() {
    const out = this._pending;
    this._pending = [];
    return out;
  }

  // ------------------------------------------------------------- state queries

  /** Current HP% of the core during STEAL (0..100). */
  stealHp(t = this.now) {
    const s = this.steal;
    if (s.status !== 'active') return s.status === 'idle' ? 100 : 0;
    const hp = 100 * (1 - (t - s.armT) / s.drainMs);
    return clamp(hp, 0, 100);
  }

  /** Current FLICK streak multiplier (1 when the streak is broken). */
  flickMult() {
    return flickMultiplier(this.flick.streak);
  }

  /** Score accumulated so far across all rounds. */
  totalScore() {
    const r = this.react.results.reduce((a, b) => a + b.points, 0);
    const s = this.steal.results.reduce((a, b) => a + b.points, 0);
    return this.flick.score + r + s;
  }

  // ---------------------------------------------------------------- public API

  /**
   * Advance the simulation to time `t` (ms since run start).
   * Returns the events emitted since the previous call.
   */
  step(t) {
    if (!Number.isFinite(t)) t = this.now;
    if (t < this.now) t = this.now;
    let guard = 0;
    while (guard++ < 5000) {
      const d = this._nextDeadline();
      if (d === null || d > t) break;
      this._processDeadline(d);
    }
    this.now = t;
    return this._drain();
  }

  /**
   * Apply a player input at time `t`.
   * kind: 'pointer' (x, y in logical arena space) or 'key' (SPACE).
   * Returns the events emitted (including any deadline events up to t).
   */
  input(t, inp) {
    // Quantize time and coordinates to the same precision that is stored in
    // the input log, so a live run and its replay are exactly identical.
    const tt = round2(Number(t) || 0);
    const evs = this.step(tt);
    const kind = inp && inp.kind === 'key' ? 'key' : 'pointer';
    const x = kind === 'pointer' ? round2(clamp(Number(inp.x) || 0, 0, 1000)) : null;
    const y = kind === 'pointer' ? round2(clamp(Number(inp.y) || 0, 0, 1000)) : null;
    this.inputs.push({ t: tt, kind, x, y });
    if (!this.completed) this._applyInput(this.now, { kind, x, y });
    return evs.concat(this._drain());
  }

  /** Build the final run summary (available once completed). */
  summary() {
    const f = this.flick;
    const r = this.react;
    const s = this.steal;
    const flickScore = f.score;
    const reactScoreTotal = r.results.reduce((a, b) => a + b.points, 0);
    const stealScoreTotal = s.results.reduce((a, b) => a + b.points, 0);
    const total = flickScore + reactScoreTotal + stealScoreTotal;

    const rHits = r.results.filter(x => x.ms !== null && x.points > 0);
    const reactAvg = rHits.length ? Math.round(rHits.reduce((a, b) => a + b.ms, 0) / rHits.length) : null;
    const reactBest = rHits.length ? Math.min(...rHits.map(x => x.ms)) : null;
    const stealHits = s.results.filter(x => x.points > 0);
    const stealPerfects = s.results.filter(x => x.perfect).length;
    const stealGoods = stealHits.length - stealPerfects;
    const stealMisses = s.results.length - stealHits.length;
    const stealAvgP = stealHits.length ? Number((stealHits.reduce((a, b) => a + b.p, 0) / stealHits.length).toFixed(3)) : 0;

    return {
      seed: this.seed,
      score: total,
      tier: tierFor(total),
      completed: this.completed,
      duration: this.endT ?? this.now,
      flick: {
        score: flickScore,
        hits: f.hits,
        missClicks: f.missClicks,
        expires: f.expires,
        bestStreak: f.bestStreak,
        avgMs: f.hits ? Math.round(f.dtSum / f.hits) : null,
        accuracy: f.hits / Math.max(1, f.hits + f.missClicks + f.expires),
      },
      react: {
        score: reactScoreTotal,
        trials: r.trials,
        hits: rHits.length,
        early: r.results.filter(x => x.label === 'EARLY').length,
        timeouts: r.results.filter(x => x.label === 'TIMEOUT').length,
        avgMs: reactAvg,
        bestMs: reactBest,
        results: r.results.map(x => ({ ...x })),
      },
      steal: {
        score: stealScoreTotal,
        reps: s.reps,
        hits: stealHits.length,
        perfects: stealPerfects,
        goods: stealGoods,
        misses: stealMisses,
        avgP: stealAvgP,
        results: s.results.map(x => ({ ...x })),
      },
    };
  }

  // ------------------------------------------------------------ deadline logic

  _nextDeadline() {
    if (this.phase === 'flick') {
      const f = this.flick;
      let d = f.endT;
      if (f.active) d = Math.min(d, f.active.expireT);
      else if (f.nextSpawnT !== null) d = Math.min(d, f.nextSpawnT);
      return d;
    }
    if (this.phase === 'transition') return this.transition.endT;
    if (this.phase === 'react') {
      const r = this.react;
      if (r.status === 'wait') return r.goT;
      if (r.status === 'go') return r.timeoutT;
      if (r.status === 'feedback') return r.feedbackEnd;
      return null;
    }
    if (this.phase === 'steal') {
      const s = this.steal;
      if (s.status === 'active') return s.expireT;
      if (s.status === 'feedback') return s.feedbackEnd;
      return null;
    }
    return null;
  }

  _processDeadline(d) {
    if (this.phase === 'flick') {
      const f = this.flick;
      if (f.endT <= d) { this._endFlick(f.endT); return; }
      if (f.active && f.active.expireT <= d) { this._expireTarget(f.active.expireT); return; }
      if (!f.active && f.nextSpawnT !== null && f.nextSpawnT <= d) { this._spawnTarget(f.nextSpawnT); return; }
      return;
    }
    if (this.phase === 'transition') {
      if (this.transition.next === 'react') this._startReact(this.transition.endT);
      else this._startSteal(this.transition.endT);
      return;
    }
    if (this.phase === 'react') {
      const r = this.react;
      if (r.status === 'wait' && r.goT <= d) {
        r.status = 'go';
        this._emit(r.goT, 'react_go', { trial: r.trial, goT: r.goT });
        return;
      }
      if (r.status === 'go' && r.timeoutT <= d) {
        const t = r.timeoutT;
        r.results.push({ trial: r.trial, ms: null, points: 0, label: 'TIMEOUT' });
        r.status = 'feedback';
        r.feedback = { trial: r.trial, label: 'TIMEOUT', ms: null, points: 0 };
        r.feedbackEnd = t + REACT.timeoutFeedback;
        this._emit(t, 'react_timeout', { trial: r.trial });
        return;
      }
      if (r.status === 'feedback' && r.feedbackEnd <= d) {
        this._afterReactFeedback(r.feedbackEnd);
        return;
      }
      return;
    }
    if (this.phase === 'steal') {
      const s = this.steal;
      if (s.status === 'active' && s.expireT <= d) {
        const t = s.expireT;
        s.results.push({ rep: s.rep, hp: 0, diff: -s.center, p: 0, points: 0, label: 'MISSED', perfect: false });
        s.status = 'feedback';
        s.feedback = { rep: s.rep, label: 'MISSED', points: 0, perfect: false, hp: 0, diff: -s.center };
        s.feedbackEnd = t + STEAL.feedbackMiss;
        this._emit(t, 'steal_expire', { rep: s.rep });
        return;
      }
      if (s.status === 'feedback' && s.feedbackEnd <= d) {
        this._afterStealFeedback(s.feedbackEnd);
      }
    }
  }

  // ---------------------------------------------------------------- FLICK logic

  _spawnTarget(t) {
    const f = this.flick;
    const span = 1000 - 2 * FLICK.pad;
    const r = Math.round(FLICK.minR + this.rng() * (FLICK.maxR - FLICK.minR));
    const corner = FLICK.safeZone.topRight;
    const reach = r + FLICK.safeZone.ringMargin;
    let x = 0, y = 0;
    for (let i = 0; i < 60; i++) {
      x = FLICK.pad + this.rng() * span;
      y = FLICK.pad + this.rng() * span;
      const far = !f.lastPos || Math.hypot(x - f.lastPos.x, y - f.lastPos.y) >= FLICK.minDist;
      const clear = !(x + reach > corner.x && y - reach < corner.y);
      if (far && clear) break;
    }
    // Deterministic last resort (practically never reached): pull the target
    // into the left half, which is always outside the top-right safe zone.
    if (x + reach > corner.x && y - reach < corner.y) {
      x = FLICK.pad + this.rng() * Math.max(1, corner.x - FLICK.pad - reach);
    }
    f.active = {
      id: ++this._targetId,
      x: round2(x),
      y: round2(y),
      r,
      spawnT: t,
      expireT: t + FLICK.life,
    };
    f.lastPos = { x: f.active.x, y: f.active.y };
    f.nextSpawnT = null;
    this._emit(t, 'target_spawn', { id: f.active.id, x: f.active.x, y: f.active.y, r });
  }

  _scheduleNextSpawn(t) {
    const f = this.flick;
    if (t + FLICK.respawnGap + FLICK.boundaryPad < f.endT) {
      f.nextSpawnT = t + FLICK.respawnGap;
    } else {
      f.nextSpawnT = null;
    }
  }

  _expireTarget(t) {
    const f = this.flick;
    const tg = f.active;
    if (!tg) return;
    f.expires++;
    f.streak = 0;
    f.active = null;
    this._emit(t, 'target_expire', { id: tg.id, x: tg.x, y: tg.y, r: tg.r });
    this._scheduleNextSpawn(t);
  }

  _endFlick(t) {
    const f = this.flick;
    f.active = null;
    f.nextSpawnT = null;
    this._emit(t, 'round_end', { mode: 'flick', score: f.score, stats: this.summary().flick });
    this._startTransition(t, 'react');
  }

  // ------------------------------------------------------------ REACT logic

  _startReact(t) {
    this.phase = 'react';
    const r = this.react;
    r.startT = t;
    r.trial = 0;
    r.results = [];
    this._emit(t, 'round_start', { mode: 'react' });
    this._armReactTrial(t);
  }

  _armReactTrial(t) {
    const r = this.react;
    r.status = 'wait';
    r.armT = t;
    r.feedback = null;
    const delay = Math.round(REACT.minDelay + this.rng() * (REACT.maxDelay - REACT.minDelay));
    r.goT = t + delay;
    r.timeoutT = r.goT + REACT.timeout;
    this._emit(t, 'react_wait', { trial: r.trial, delay });
  }

  _afterReactFeedback(t) {
    const r = this.react;
    if (r.trial + 1 < r.trials) {
      r.trial++;
      this._armReactTrial(t);
    } else {
      r.status = 'done';
      const score = r.results.reduce((a, b) => a + b.points, 0);
      this._emit(t, 'round_end', { mode: 'react', score, stats: this.summary().react });
      this._startTransition(t, 'steal');
    }
  }

  // ------------------------------------------------------------ STEAL logic

  _startSteal(t) {
    this.phase = 'steal';
    const s = this.steal;
    s.startT = t;
    s.rep = 0;
    s.results = [];
    this._emit(t, 'round_start', { mode: 'steal' });
    this._armStealRep(t);
  }

  _armStealRep(t) {
    const s = this.steal;
    s.status = 'active';
    s.armT = t;
    s.drainMs = STEAL.drains[s.rep];
    s.half = STEAL.halves[s.rep];
    s.center = round2(STEAL.centerMin + this.rng() * (STEAL.centerMax - STEAL.centerMin));
    s.expireT = t + s.drainMs;
    s.feedback = null;
    this._emit(t, 'steal_arm', {
      rep: s.rep,
      armT: t,
      drainMs: s.drainMs,
      center: s.center,
      half: s.half,
      expireT: s.expireT,
    });
  }

  _afterStealFeedback(t) {
    const s = this.steal;
    if (s.rep + 1 < s.reps) {
      s.rep++;
      this._armStealRep(t);
    } else {
      s.status = 'done';
      const score = s.results.reduce((a, b) => a + b.points, 0);
      this._emit(t, 'round_end', { mode: 'steal', score, stats: this.summary().steal });
      this._finish(t);
    }
  }

  _startTransition(t, next) {
    this.phase = 'transition';
    this.transition = { next, startT: t, endT: t + TRANSITION };
    this._emit(t, 'transition', { next, dur: TRANSITION });
  }

  _finish(t) {
    this.phase = 'done';
    this.completed = true;
    this.endT = t;
    const summary = this.summary();
    this._emit(t, 'run_end', { summary });
  }

  // --------------------------------------------------------------- input logic

  _applyInput(t, inp) {
    if (this.phase === 'flick') {
      const f = this.flick;
      if (!f.active) return;                 // clicks in the spawn gap are ignored
      if (inp.kind !== 'pointer') return;    // SPACE does nothing during FLICK
      const tg = f.active;
      const dist = Math.hypot(inp.x - tg.x, inp.y - tg.y);
      if (dist <= tg.r + FLICK.hitForgiveness) {
        const dt = Math.max(0, Math.round(t - tg.spawnT));
        const speed = clamp(1 - dt / FLICK.life, 0, 1);
        const raw = FLICK.basePoints + Math.round(FLICK.speedBonus * speed);
        f.streak++;
        f.bestStreak = Math.max(f.bestStreak, f.streak);
        const mult = flickMultiplier(f.streak);
        const points = Math.round(raw * mult);
        f.score += points;
        f.hits++;
        f.dtSum += dt;
        f.rawSum += raw;
        f.active = null;
        this._emit(t, 'target_hit', {
          id: tg.id, x: tg.x, y: tg.y, r: tg.r,
          hitX: inp.x, hitY: inp.y,
          dt, raw, mult, points, streak: f.streak,
        });
        this._scheduleNextSpawn(t);
      } else {
        f.missClicks++;
        f.streak = 0;
        f.score = Math.max(0, f.score - FLICK.clickPenalty);
        this._emit(t, 'miss_click', { x: inp.x, y: inp.y, penalty: FLICK.clickPenalty });
      }
      return;
    }

    if (this.phase === 'react') {
      const r = this.react;
      if (r.status === 'wait') {
        r.results.push({ trial: r.trial, ms: null, points: 0, label: 'EARLY' });
        r.status = 'feedback';
        r.feedback = { trial: r.trial, label: 'EARLY', ms: null, points: 0 };
        r.feedbackEnd = t + REACT.earlyFeedback;
        this._emit(t, 'react_early', { trial: r.trial });
      } else if (r.status === 'go') {
        const ms = Math.max(0, Math.round(t - r.goT));
        const points = reactScore(ms);
        r.results.push({ trial: r.trial, ms, points, label: 'HIT' });
        r.status = 'feedback';
        r.feedback = { trial: r.trial, label: 'HIT', ms, points };
        r.feedbackEnd = t + REACT.feedback;
        this._emit(t, 'react_hit', { trial: r.trial, ms, points });
      }
      return;
    }

    if (this.phase === 'steal') {
      const s = this.steal;
      if (s.status !== 'active') return;
      const hp = this.stealHp(t);
      const res = stealScore(hp, s.center, s.half);
      const entry = {
        rep: s.rep,
        hp: round2(hp),
        diff: round2(res.diff),
        p: Number(res.p.toFixed(3)),
        points: res.points,
        label: res.hit ? (res.perfect ? 'PERFECT' : 'GOOD') : (res.diff > 0 ? 'TOO EARLY' : 'TOO LATE'),
        perfect: res.perfect,
      };
      s.results.push(entry);
      s.status = 'feedback';
      s.feedback = { ...entry };
      s.feedbackEnd = t + (res.hit ? STEAL.feedbackHit : STEAL.feedbackMiss);
      if (res.hit) this._emit(t, 'steal_hit', { ...entry, center: s.center, half: s.half });
      else this._emit(t, 'steal_miss', { ...entry, center: s.center, half: s.half });
    }
  }
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** Encode an input as a compact tuple for storage: [t, kindCode, x, y]. */
export function encodeInput(inp) {
  return [round2(inp.t), inp.kind === 'key' ? 1 : 0, inp.x === null ? 0 : round2(inp.x), inp.y === null ? 0 : round2(inp.y)];
}

/** Decode a stored tuple back into an input object. */
export function decodeInput(tuple) {
  const [t, k, x, y] = tuple;
  return k === 1 ? { t, kind: 'key', x: null, y: null } : { t, kind: 'pointer', x, y };
}
