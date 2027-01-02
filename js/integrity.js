// Cloud9 Reflex Arena — verified booth board (v1.4).
//
// Every run saved on the local leaderboard carries its seed and its recorded
// input log. When the board loads, each entry is re-simulated on a fresh
// deterministic ArenaEngine and its final score must match the stored score.
// A score that does not replay is flagged and kept out of the rankings, so a
// hand-edited localStorage score cannot sit at the top of the booth board.
//
// Pure functions only — no DOM, no storage — so tests/unit.html can exercise
// the same code the app runs at boot.

import { ArenaEngine, decodeInput } from './engine.js';

/**
 * Replay one stored entry through a fresh engine.
 * Returns { ok, reason, score, replayScore } — `ok` is true only when the
 * replayed final score equals the stored score.
 */
export function replayEntry(entry, { frameMs = 16 } = {}) {
  if (!entry || !Array.isArray(entry.inputs) || entry.inputs.length === 0) {
    return { ok: false, reason: 'no-log', score: entry ? entry.score : null, replayScore: null };
  }
  try {
    const seed = (Number(entry.seed) >>> 0) || 1;
    const eng = new ArenaEngine(seed);
    const inputs = entry.inputs;
    let idx = 0;
    let rt = 0;
    let guard = 0;
    while (!eng.completed && rt < 90000 && guard++ < 12000) {
      rt += frameMs;
      while (idx < inputs.length && inputs[idx][0] <= rt) {
        const inp = decodeInput(inputs[idx++]);
        eng.input(inp.t, inp);
      }
      eng.step(rt);
    }
    if (!eng.completed) return { ok: false, reason: 'incomplete', score: entry.score, replayScore: -1 };
    const replayScore = eng.summary().score;
    const ok = replayScore === entry.score;
    return { ok, reason: ok ? 'match' : 'mismatch', score: entry.score, replayScore, inputs: inputs.length };
  } catch (err) {
    return { ok: false, reason: 'error', error: String((err && err.message) || err), score: entry.score, replayScore: null };
  }
}

/**
 * Re-simulate every stored run on the board (newest board object, plain data).
 * Entries without an input log are counted as `noLog` (older slims) and are
 * neither verified nor flagged.
 */
export function verifyBoard(board, opts = {}) {
  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const t0 = clock();
  const entries = Array.isArray(board && board.entries) ? board.entries : [];
  const flagged = [];
  let checked = 0;
  let verified = 0;
  let noLog = 0;
  for (const e of entries) {
    if (!Array.isArray(e.inputs) || e.inputs.length === 0) { noLog++; continue; }
    checked++;
    const r = replayEntry(e, opts);
    if (r.ok) verified++;
    else flagged.push({ id: e.id, tag: e.tag, score: e.score, replayScore: r.replayScore, reason: r.reason });
  }
  const t1 = clock();
  return {
    v: 1,
    entries: entries.length,
    checked,
    verified,
    noLog,
    tampered: flagged.length,
    flagged,
    pass: flagged.length === 0,
    ms: Math.round((t1 - t0) * 100) / 100,
    ts: Date.now(),
  };
}

/** One-line operator summary for the board screen / settings panel. */
export function integrityLine(report) {
  if (!report) return '';
  if (report.tampered > 0) {
    return `BOARD CHECK · ${report.verified}/${report.checked} REPLAYS MATCH · ${report.tampered} TAMPERED HIDDEN`;
  }
  const tail = report.noLog ? ` · ${report.noLog} NO LOG` : '';
  return `BOARD VERIFIED · ${report.verified}/${report.checked} REPLAYS MATCH · 0 TAMPERED${tail}`;
}
