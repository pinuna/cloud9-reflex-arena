// Cloud9 Reflex Arena — booth operations stats (v1.4).
//
// A one-glance summary of today's board so staff can see how the booth is
// actually being used: runs, players, retries per player, average score,
// best run and the active-window throughput (runs per hour). Computed only
// from the local board — no network, no personal data (tags are the 3-letter
// arcade initials players type on screen).

import { dayKey } from './leaderboard.js';
import { tierFor } from './config.js';

const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;

export function boothStats(board, day = dayKey()) {
  const entries = (board && Array.isArray(board.entries) ? board.entries : [])
    .filter((e) => dayKey(e.ts) === day && e.tampered !== true);
  const runs = entries.length;
  const tags = new Set(entries.map((e) => e.tag || 'GUEST'));
  const players = tags.size;
  const scores = entries.map((e) => Number(e.score) || 0);
  const avg = runs ? Math.round(scores.reduce((a, b) => a + b, 0) / runs) : 0;
  const best = runs ? Math.max(...scores) : 0;
  const tiers = {};
  let top = null;
  for (const e of entries) {
    const key = tierFor(e.score).key;
    tiers[key] = (tiers[key] || 0) + 1;
    if (!top || e.score > top.score || (e.score === top.score && e.ts < top.ts)) top = e;
  }
  const ts = entries.map((e) => e.ts).filter(Number.isFinite).sort((a, b) => a - b);
  const spanMin = ts.length > 1 ? Math.max(0, (ts[ts.length - 1] - ts[0]) / 60000) : 0;
  // active-window throughput: at least a 15-minute window so one run does not read as "240/hr"
  const runsPerHour = runs ? round1(runs / Math.max(spanMin / 60, 0.25)) : 0;
  return {
    day,
    runs,
    players,
    retries: Math.max(0, runs - players),
    runsPerPlayer: players ? round2(runs / players) : 0,
    avg,
    best,
    tiers,
    top: top ? { tag: top.tag, score: top.score, tier: tierFor(top.score).key } : null,
    spanMin: round1(spanMin),
    runsPerHour,
  };
}

export function boothStatsLine(s) {
  if (!s || !s.runs) return 'TODAY · NO RUNS YET — THE BOARD IS OPEN';
  return `TODAY · ${s.runs} RUN${s.runs === 1 ? '' : 'S'} · ${s.players} PLAYER${s.players === 1 ? '' : 'S'} · AVG ${s.avg.toLocaleString('en-US')} · BEST ${s.best.toLocaleString('en-US')} (${s.top.tier}) · ${s.runsPerPlayer} RUNS/PLAYER · ~${s.runsPerHour}/HR`;
}
