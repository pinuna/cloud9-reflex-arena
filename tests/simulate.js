// Calibration harness: scripted players with different skill levels play
// seeded runs through the real engine (no rendering). The score columns are
// what the tier thresholds in js/config.js are based on.

import { SIM_PROFILES, runBot } from './bot.js';
import { tierFor } from './helpers.js';

function stats(nums) {
  const sorted = nums.slice().sort((a, b) => a - b);
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  return {
    mean: Math.round(mean),
    min: Math.round(sorted[0]),
    p25: Math.round(sorted[Math.floor(sorted.length * 0.25)]),
    median: Math.round(sorted[Math.floor(sorted.length * 0.5)]),
    p75: Math.round(sorted[Math.floor(sorted.length * 0.75)]),
    max: Math.round(sorted[sorted.length - 1]),
  };
}

function compute() {
  const N = 24;
  const rows = [];
  for (const profile of SIM_PROFILES) {
    const runs = [];
    for (let i = 0; i < N; i++) runs.push(runBot(1000 + i * 7919, profile).summary);
    rows.push({
      profile: profile.name,
      total: stats(runs.map(r => r.score)),
      flick: stats(runs.map(r => r.flick.score)),
      react: stats(runs.map(r => r.react.score)),
      steal: stats(runs.map(r => r.steal.score)),
      flickHits: stats(runs.map(r => r.flick.hits)),
      reactAvgMs: stats(runs.map(r => r.react.avgMs || 0)),
      stealPerfects: stats(runs.map(r => r.steal.perfects)),
      tiers: runs.reduce((acc, r) => { const k = tierFor(r.score).key; acc[k] = (acc[k] || 0) + 1; return acc; }, {}),
    });
  }
  return { n: N, rows };
}

const result = compute();
window.__SIM_RESULTS__ = result;

const out = document.getElementById('out');
if (out) {
  out.innerHTML = `<table>
    <thead><tr><th>Profile</th><th>Total mean</th><th>min–max</th><th>FLICK</th><th>REACT</th><th>STEAL</th><th>FLICK hits</th><th>REACT avg ms</th><th>STEAL perfects</th><th>Tier spread</th></tr></thead>
    <tbody>${result.rows.map(r => `<tr>
      <td>${r.profile}</td>
      <td>${r.total.mean}</td>
      <td>${r.total.min}–${r.total.max}</td>
      <td>${r.flick.mean}</td>
      <td>${r.react.mean}</td>
      <td>${r.steal.mean}</td>
      <td>${r.flickHits.mean}</td>
      <td>${r.reactAvgMs.mean}</td>
      <td>${r.stealPerfects.mean}</td>
      <td>${Object.entries(r.tiers).map(([k, v]) => `${k}:${v}`).join(' ')}</td>
    </tr>`).join('')}</tbody></table>`;
}
