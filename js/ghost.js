// Ghost Duel runtime (v1.1): re-plays a recorded leaderboard run in lockstep
// with the live engine, using the same deterministic ArenaEngine and input
// log as the replay player. Nothing here touches the DOM.

import { ArenaEngine, decodeInput } from './engine.js';

export class GhostRunner {
  /** @param {{seed:number, inputs:Array}} entry a leaderboard entry with replay data */
  constructor(entry) {
    this.entry = entry;
    this.engine = new ArenaEngine(entry.seed);
    this.inputs = (entry.inputs || []).map(decodeInput);
    this.idx = 0;
    this.pos = null;     // last pointer position reached by the ghost {x, y, t}
  }

  /**
   * Advance the ghost to time `t` (ms since run start). Feeds every recorded
   * input due by `t`, then steps the engine. Returns the ghost's engine events.
   */
  advance(t) {
    const evs = [];
    while (this.idx < this.inputs.length && this.inputs[this.idx].t <= t) {
      const inp = this.inputs[this.idx++];
      const out = this.engine.input(inp.t, inp);
      if (inp.kind === 'pointer') this.pos = { x: inp.x, y: inp.y, t: inp.t };
      for (const e of out) evs.push(e);
    }
    const out = this.engine.step(t);
    for (const e of out) evs.push(e);
    return evs;
  }

  /** Ghost score at the current time (final once the ghost's run completes). */
  score() {
    return this.engine.totalScore();
  }

  get done() {
    return this.engine.completed;
  }

  /** Run the ghost to the end of its run and return the verified final score. */
  finish() {
    let guard = 0;
    while (!this.engine.completed && guard++ < 400) this.advance(Math.min(120000, this.engine.now + 500));
    return this.engine.summary().score;
  }
}
