// Cloud9 Reflex Arena — booth telemetry & built-in soak test (v1.3).
//
// Objective, in-browser measurements for the booth floor. Nothing here touches
// the DOM, so every function is unit-testable and reusable by tests/bench.py:
//
//   · frame pacing   — average fps, worst-1% fps, longest frame, jank share
//   · input latency  — event timestamp → engine processed the input (p50/p95/max)
//   · pointer hit %  — FLICK + STEAL pointer taps that scored vs missed
//   · soak test      — N consecutive full bot runs through the real
//                      deterministic ArenaEngine; every run is replayed from
//                      its recorded input log and its score must match.

import { ArenaEngine, encodeInput, decodeInput } from './engine.js';
import { LiveBot, DEMO_PROFILE } from './demo.js';

/** Default number of consecutive runs for the in-app soak test. */
export const SOAK_DEFAULT_RUNS = 500;

/**
 * Skill profiles rotated across the soak runs so the whole engine surface is
 * exercised: clean hits, empty FLICK clicks (miss_click), slow reactions and
 * wide STEAL timing — not just a perfect bot. Mirrors the calibration
 * profiles in tests/bot.js.
 */
export const SOAK_PROFILES = [
  DEMO_PROFILE,
  { name: 'Soak — casual (misses)', flickDelay: 600, flickMiss: 0.22, reactMs: 420, stealBias: 0.90, stealMiss: 0.35 },
  { name: 'Soak — regular', flickDelay: 400, flickMiss: 0.07, reactMs: 285, stealBias: 0.55, stealMiss: 0.10 },
  { name: 'Soak — elite', flickDelay: 250, flickMiss: 0.0, reactMs: 185, stealBias: 0.20, stealMiss: 0.0 },
];

const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;

/** Linear-interpolated percentile of an ascending-sorted array. */
export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Frame-pacing summary from requestAnimationFrame intervals (ms).
 * Intervals longer than 1000 ms (tab in background / pause) are excluded.
 */
export function summarizeFrames(intervals) {
  const xs = (intervals || []).filter((v) => Number.isFinite(v) && v > 0 && v < 1000);
  if (!xs.length) return { frames: 0, fpsAvg: 0, fpsP1: 0, worstMs: 0, jankPct: 0 };
  const sorted = xs.slice().sort((a, b) => a - b);
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const p99 = percentile(sorted, 0.99);
  const jank = xs.filter((v) => v > 25).length;
  return {
    frames: xs.length,
    fpsAvg: round1(1000 / mean),
    fpsP1: round1(1000 / p99),
    worstMs: round1(sorted[sorted.length - 1]),
    jankPct: round1((100 * jank) / xs.length),
  };
}

/** Input-latency summary (ms): browser event timestamp → input processed. */
export function summarizeLatency(samples) {
  const xs = (samples || []).filter((v) => Number.isFinite(v) && v >= 0 && v < 500);
  if (!xs.length) return { n: 0, avgMs: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 };
  const sorted = xs.slice().sort((a, b) => a - b);
  const sum = xs.reduce((a, b) => a + b, 0);
  return {
    n: xs.length,
    avgMs: round1(sum / xs.length),
    p50Ms: round1(percentile(sorted, 0.5)),
    p95Ms: round1(percentile(sorted, 0.95)),
    maxMs: round1(sorted[sorted.length - 1]),
  };
}

/** Pointer hit rate for the two target-acquisition rounds (FLICK, STEAL). */
export function pointerHitRate(hits, misses) {
  const h = Math.max(0, Math.round(Number(hits) || 0));
  const m = Math.max(0, Math.round(Number(misses) || 0));
  const n = h + m;
  if (!n) return { n: 0, hits: 0, misses: 0, ratePct: null };
  return { n, hits: h, misses: m, ratePct: round1((100 * h) / n) };
}

/** One deterministic bot run + a replay rebuilt from its recorded input log. */
function soakOne(seed, profile, frameMs) {
  const eng = new ArenaEngine(seed);
  const bot = new LiveBot(seed, profile);
  let t = 0;
  let steps = 0;
  let guard = 0;
  while (!eng.completed && t < 90000 && guard++ < 12000) {
    t += frameMs;
    steps++;
    eng.step(t);
    bot.observe(eng);
    const inp = bot.due(t);
    if (inp) eng.input(t, { kind: inp.kind, x: inp.x, y: inp.y });
  }
  if (!eng.completed) throw new Error(`seed ${seed} did not complete`);
  const summary = eng.summary();
  const recorded = eng.inputs.map(encodeInput);

  // Replay the recorded input log through a fresh engine (same path as the
  // leaderboard replay / Ghost Duel). The final score must be identical.
  const replay = new ArenaEngine(seed);
  let idx = 0;
  let rt = 0;
  let rguard = 0;
  while (!replay.completed && rt < 90000 && rguard++ < 12000) {
    rt += frameMs;
    while (idx < recorded.length && recorded[idx][0] <= rt) {
      const inp = decodeInput(recorded[idx++]);
      replay.input(inp.t, inp);
    }
    replay.step(rt);
  }
  const replayScore = replay.completed ? replay.summary().score : -1;
  return {
    seed, steps, inputs: recorded.length, score: summary.score, replayScore,
    deterministic: replayScore === summary.score, tier: summary.tier.key,
  };
}

/** Deterministic per-run seed (distinct from the daily seed). */
export function soakSeed(base, i) {
  return ((base ^ Math.imul((i + 1) >>> 0, 0x9e3779b1)) >>> 0) || 1;
}

/**
 * Run the built-in soak test: `runs` consecutive full bot runs, each with a
 * fresh seed and each verified by replay. Returns a plain report object that
 * can be stored in localStorage and printed on screen.
 */
export function runSoak({
  runs = SOAK_DEFAULT_RUNS,
  seedBase = 0x5ca1ab1e,
  profiles = SOAK_PROFILES,
  frameMs = 16,
  onProgress = null,
} = {}) {
  const report = {
    v: 1,
    runs: Math.max(1, Math.round(Number(runs) || 0)),
    completed: 0,
    deterministic: 0,
    errors: 0,
    errorSamples: [],
    mismatch: [],
    steps: 0,
    inputs: 0,
    totalMs: 0,
    avgMsPerRun: 0,
    scoreMin: null,
    scoreMax: null,
    scoreAvg: 0,
    tiers: {},
    profiles: profiles.length,
    frameMs,
    seedBase,
    ts: Date.now(),
  };
  let scoreSum = 0;
  const t0 = clock();
  for (let i = 0; i < report.runs; i++) {
    const seed = soakSeed(seedBase, i);
    const profile = profiles[i % profiles.length];
    try {
      const r = soakOne(seed, profile, frameMs);
      report.completed++;
      report.steps += r.steps;
      report.inputs += r.inputs;
      if (r.deterministic) report.deterministic++;
      else if (report.mismatch.length < 5) report.mismatch.push({ seed, score: r.score, replay: r.replayScore });
      report.scoreMin = report.scoreMin === null ? r.score : Math.min(report.scoreMin, r.score);
      report.scoreMax = report.scoreMax === null ? r.score : Math.max(report.scoreMax, r.score);
      report.tiers[r.tier] = (report.tiers[r.tier] || 0) + 1;
      scoreSum += r.score;
    } catch (err) {
      report.errors++;
      if (report.errorSamples.length < 5) report.errorSamples.push({ seed, error: String((err && err.message) || err) });
    }
    if (onProgress && (i % 25 === 24 || i === report.runs - 1)) onProgress(i + 1, report);
  }
  report.totalMs = Math.round(clock() - t0);
  report.avgMsPerRun = round2(report.totalMs / report.runs);
  report.scoreAvg = report.completed ? Math.round(scoreSum / report.completed) : 0;
  report.pass = report.errors === 0 && report.completed === report.runs && report.deterministic === report.runs;
  return report;
}

/** One-line human summary of a soak report (used on screen and in logs). */
export function soakLine(report) {
  if (!report) return '';
  const s = report;
  return `SOAK ${s.pass ? 'PASS' : 'FAIL'} · ${s.completed}/${s.runs} RUNS COMPLETED · ${s.deterministic}/${s.runs} REPLAYS MATCH · ${s.errors} ERRORS · ${s.avgMsPerRun} ms/RUN · SCORE ${s.scoreMin ?? 0}–${s.scoreMax ?? 0} (AVG ${s.scoreAvg})`;
}
