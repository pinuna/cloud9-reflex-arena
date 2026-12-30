// Scripted players used by the calibration harness (tests/simulate.html) and
// the unit tests. Each bot plays the real deterministic engine at a fixed
// input cadence — no rendering, no timing luck — so results are repeatable.

import { Engine, mulberry32 } from './helpers.js';

export const SIM_PROFILES = [
  { name: 'Rookie — casual booth visitor', flickDelay: 640, flickMiss: 0.22, reactMs: 420, stealBias: 0.95, stealMiss: 0.40 },
  { name: 'Starter — plays games sometimes', flickDelay: 520, flickMiss: 0.12, reactMs: 345, stealBias: 0.78, stealMiss: 0.22 },
  { name: 'Contender — regular gamer', flickDelay: 410, flickMiss: 0.06, reactMs: 285, stealBias: 0.58, stealMiss: 0.12 },
  { name: 'Pro — high-ranked gamer', flickDelay: 320, flickMiss: 0.025, reactMs: 230, stealBias: 0.40, stealMiss: 0.05 },
  { name: 'Elite — tournament player', flickDelay: 250, flickMiss: 0.0, reactMs: 185, stealBias: 0.20, stealMiss: 0.0 },
  { name: 'Robot — near-human limit', flickDelay: 165, flickMiss: 0.0, reactMs: 140, stealBias: 0.05, stealMiss: 0.0 },
];

export function runBot(seed, profile) {
  const eng = new Engine(seed);
  const j = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  let t = 0;
  let pending = null;
  let flickTargetId = -1;
  let reactTrial = -1;
  let stealRep = -1;
  while (!eng.completed && t < 90000) {
    t += 5;
    if (eng.phase === 'flick' && eng.flick.active) {
      const tg = eng.flick.active;
      if (tg.id !== flickTargetId) {
        flickTargetId = tg.id;
        const delay = Math.max(70, profile.flickDelay * (0.8 + j() * 0.4));
        pending = {
          t: tg.spawnT + delay,
          kind: 'pointer',
          x: tg.x + (j() - 0.5) * 12,
          y: tg.y + (j() - 0.5) * 12,
        };
        if (profile.flickMiss && j() < profile.flickMiss) pending.x += 500;
      }
    } else if (eng.phase === 'react') {
      const r = eng.react;
      if (r.status === 'go' && reactTrial !== r.trial) {
        reactTrial = r.trial;
        pending = { t: r.goT + Math.max(120, profile.reactMs * (0.85 + j() * 0.3)), kind: 'key' };
      }
    } else if (eng.phase === 'steal') {
      const s = eng.steal;
      if (s.status === 'active' && stealRep !== s.rep) {
        stealRep = s.rep;
        const bias = (profile.stealBias ?? 0) * (j() * 2 - 1) * s.half;
        const hpTarget = s.center + bias;
        pending = { t: s.armT + s.drainMs * (1 - hpTarget / 100), kind: 'key' };
        if (profile.stealMiss && j() < profile.stealMiss) {
          pending.t = s.armT + s.drainMs * (1 - (s.center + s.half + 4) / 100);
        }
      }
    }
    if (pending && pending.t <= t) {
      eng.input(pending.t, pending);
      pending = null;
    }
    eng.step(t);
  }
  return { engine: eng, summary: eng.summary(), inputs: eng.inputs.slice() };
}
