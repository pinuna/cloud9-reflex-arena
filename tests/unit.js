// In-browser unit tests. Open /tests/unit.html (or run tests/e2e.py) — no
// build tools, no dependencies. Results are also exposed as
// window.__TEST_RESULTS__ for CI-style automation.

import { mulberry32, hashString } from '../js/rng.js';
import {
  FLICK, REACT, TIERS,
  flickMultiplier, reactScore, stealScore, tierFor, encodeInput, decodeInput,
  Engine, sanitizeTag, dayKey, loadBoard, addEntry, updateEntryTag, clearBoard,
  topEntries, rankInBoard, exportCsv,
  dailySeed, isDailySeed, ghostForDay, ghostVerdict, shareUrlFor, parseChallenge,
  GhostRunner, encodeQr, qrVersionFor, QR_MAX_BYTES, LiveBot, DEMO_PROFILE,
  duelVerdict, hotseatTag,
  SOAK_DEFAULT_RUNS, summarizeFrames, summarizeLatency, pointerHitRate, soakSeed, runSoak, soakLine,
  PALETTES, paletteFor, paletteLine, replayEntry, verifyBoard, integrityLine, boothStats, boothStatsLine,
} from './helpers.js';
import { SIM_PROFILES, runBot } from './bot.js';

const results = [];

function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, err: String((err && err.stack) || err) });
  }
  render();
}

function ok(v, msg = 'expected truthy') { if (!v) throw new Error(msg); }
function eq(a, b, msg = '') {
  if (a !== b) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

function render() {
  const passed = results.filter(r => r.ok).length;
  const failed = results.length - passed;
  const sum = document.getElementById('summary');
  sum.className = failed ? 'fail' : 'pass';
  sum.textContent = `${failed ? 'FAIL' : 'PASS'} — ${passed}/${results.length} tests passed`;
  document.getElementById('list').innerHTML = results.map((r) => r.ok
    ? `<li class="pass">✓ ${r.name}</li>`
    : `<li class="fail">✗ ${r.name}\n    ${r.err.replace(/</g, '&lt;')}</li>`).join('');
  window.__TEST_RESULTS__ = {
    done: true, passed, failed, total: results.length,
    results: results.map(r => ({ name: r.name, ok: r.ok, err: r.err || null })),
  };
  document.title = `${failed ? 'FAIL' : 'PASS'} ${passed}/${results.length} — Reflex Arena tests`;
}

// ------------------------------------------------------------------ RNG tests

test('rng: same seed gives the same sequence', () => {
  const a = mulberry32(12345);
  const b = mulberry32(12345);
  for (let i = 0; i < 50; i++) eq(a(), b(), `index ${i}`);
});

test('rng: different seeds diverge', () => {
  const a = mulberry32(1);
  const b = mulberry32(2);
  ok(a() !== b(), 'sequences should differ');
});

test('rng: hashString is stable', () => {
  eq(hashString('cloud9'), hashString('cloud9'));
  ok(hashString('cloud9') !== hashString('reflex'));
});

// ------------------------------------------------------------ scoring helpers

test('flickMultiplier tiers', () => {
  eq(flickMultiplier(0), 1);
  eq(flickMultiplier(4), 1);
  eq(flickMultiplier(5), 1.25);
  eq(flickMultiplier(9), 1.25);
  eq(flickMultiplier(10), 1.5);
  eq(flickMultiplier(15), 1.75);
  eq(flickMultiplier(20), 2);
  eq(flickMultiplier(99), 2);
});

test('reactScore maps ms to points with clamping', () => {
  eq(reactScore(100), 1000);
  eq(reactScore(150), 950);
  eq(reactScore(200), 900);
  eq(reactScore(300), 800);
  eq(reactScore(1100), 0);
  eq(reactScore(1500), 0);
  eq(reactScore(null), 0);
  eq(reactScore(NaN), 0);
});

test('stealScore: dead centre is PERFECT 600; edge is 200; outside is a miss', () => {
  const c = stealScore(12, 12, 4);
  eq(c.hit, true); ok(c.perfect); eq(c.points, 600);
  const edge = stealScore(16, 12, 4); // p = 0 exactly → hit, no perfect
  eq(edge.hit, true); eq(edge.perfect, false); eq(edge.points, 200);
  const out = stealScore(16.5, 12, 4);
  eq(out.hit, false); eq(out.points, 0);
  const p85 = stealScore(12 + 4 * 0.15, 12, 4);
  ok(p85.perfect, 'p=0.85 should be perfect');
  eq(p85.points, Math.round(200 + 300 * 0.85) + 100);
});

test('tierFor thresholds are monotonic', () => {
  eq(tierFor(0).key, 'D');
  eq(tierFor(TIERS[TIERS.length - 1].min).key, TIERS[TIERS.length - 1].key);
  for (let i = 0; i < TIERS.length - 1; i++) {
    ok(TIERS[i].min > TIERS[i + 1].min);
    eq(tierFor(TIERS[i].min).key, TIERS[i].key);
  }
  eq(tierFor(999999).key, 'S+');
});

// ---------------------------------------------------------------- engine tests

function stageFlickHit(seed = 7, dt = 1) {
  const eng = new Engine(seed);
  eng.step(FLICK.firstSpawn);            // first target spawns exactly here
  const tg = eng.flick.active;
  ok(tg, 'target should be active after first spawn');
  const evs = eng.input(tg.spawnT + dt, { kind: 'pointer', x: tg.x, y: tg.y });
  return { eng, tg, evs };
}

test('engine: first FLICK target spawns at firstSpawn and a centre click hits', () => {
  const { eng, tg, evs } = stageFlickHit(7, 1);
  const hit = evs.find(e => e.type === 'target_hit');
  ok(hit, 'expected a target_hit event');
  eq(hit.points, 75, 'instant hit raw = 30 + round(45 * ~1)');
  eq(eng.flick.hits, 1);
  eq(eng.flick.streak, 1);
  ok(tg.x >= FLICK.pad && tg.x <= 1000 - FLICK.pad, 'target x within padding');
});

test('engine: clicking empty space is a miss click with penalty', () => {
  const eng = new Engine(7);
  eng.step(FLICK.firstSpawn);
  const tg = eng.flick.active;
  const evs = eng.input(tg.spawnT + 5, { kind: 'pointer', x: tg.x + 420, y: tg.y + 420 });
  ok(evs.some(e => e.type === 'miss_click'));
  eq(eng.flick.missClicks, 1);
  eq(eng.flick.hits, 0);
  eq(eng.flick.score, 0, 'score never goes below zero');
});

test('engine: FLICK streak applies the multiplier', () => {
  const eng = new Engine(11);
  let t = 0;
  let hits = 0;
  while (hits < 6 && t < FLICK.duration - 200) {
    eng.step(t);
    const tg = eng.flick.active;
    if (tg) {
      const evs = eng.input(tg.spawnT + 20, { kind: 'pointer', x: tg.x, y: tg.y });
      const hit = evs.find(e => e.type === 'target_hit');
      if (hit) {
        hits++;
        if (hits === 5) { eq(hit.mult, 1.25, '5th hit multiplier'); ok(hit.points >= 60); }
        t = Math.max(t, hit.t + 1);
      }
    }
    t += 10;
  }
  eq(eng.flick.hits, 6);
});

test('engine: FLICK round ends at 20 s and transitions to REACT', () => {
  const eng = new Engine(3);
  eng.step(FLICK.duration - 1);
  eq(eng.phase, 'flick');
  const evs = eng.step(FLICK.duration);
  ok(evs.some(e => e.type === 'round_end' && e.mode === 'flick'));
  ok(evs.some(e => e.type === 'transition' && e.next === 'react'));
  eq(eng.phase, 'transition');
});

// Collect every FLICK spawn of one run by hitting each target 120 ms after it
// appears (so the round keeps spawning at full speed).
function flickSpawns(seed) {
  const eng = new Engine(seed);
  const spawns = [];
  let t = 0;
  while (eng.phase === 'flick' && t <= FLICK.duration) {
    const evs = eng.step(t);
    for (const ev of evs) if (ev.type === 'target_spawn') spawns.push(ev);
    const tg = eng.flick.active;
    if (tg && t >= tg.spawnT + 120) eng.input(t, { kind: 'pointer', x: tg.x, y: tg.y });
    t += 10;
  }
  return spawns;
}

test('engine: FLICK targets never enter the top-right safe zone (combo/HUD corner)', () => {
  const corner = FLICK.safeZone.topRight;
  const margin = FLICK.safeZone.ringMargin;
  let total = 0, topLeft = 0, bottomLeft = 0, bottomRight = 0, rightBelowCorner = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const spawns = flickSpawns(seed);
    for (let i = 0; i < spawns.length; i++) {
      const s = spawns[i];
      total++;
      ok(s.x >= FLICK.pad && s.x <= 1000 - FLICK.pad, `x within pad (seed ${seed})`);
      ok(s.y >= FLICK.pad && s.y <= 1000 - FLICK.pad, `y within pad (seed ${seed})`);
      ok(!(s.x + s.r + margin > corner.x && s.y - s.r - margin < corner.y),
        `target (${s.x.toFixed(0)}, ${s.y.toFixed(0)}) r${s.r} intrudes into the safe zone (seed ${seed})`);
      if (i > 0) {
        const p = spawns[i - 1];
        ok(Math.hypot(s.x - p.x, s.y - p.y) >= FLICK.minDist - 0.01,
          `minDist respected (seed ${seed}, spawn ${i})`);
      }
      if (s.y < corner.y) { ok(s.x < corner.x, 'top band stays left of the safe zone'); topLeft++; }
      else if (s.x < corner.x) bottomLeft++;
      else { bottomRight++; if (s.y > 500) rightBelowCorner++; }
    }
  }
  ok(total > 2000, `sampled ${total} spawns across 300 seeds`);
  ok(topLeft > 30 && bottomLeft > 100 && bottomRight > 200 && rightBelowCorner > 100,
    `arena still covered: TL ${topLeft} / BL ${bottomLeft} / BR ${bottomRight} / right-below ${rightBelowCorner}`);
});

test('engine: REACT waiting input is TOO EARLY and scores zero', () => {
  const eng = new Engine(5);
  eng.step(FLICK.duration + 1700);  // react begins
  eq(eng.phase, 'react');
  eq(eng.react.status, 'wait');
  ok(eng.react.goT > eng.react.armT + 900, 'delay respects the configured minimum');
  const evs = eng.input(eng.react.armT + 300, { kind: 'key' });
  ok(evs.some(e => e.type === 'react_early'));
  eq(eng.react.results[0].label, 'EARLY');
  eq(eng.react.results[0].points, 0);
});

test('engine: REACT hit after GO scores by reaction time', () => {
  const eng = new Engine(5);
  eng.step(FLICK.duration + 1700);
  const goT = eng.react.goT;
  eng.step(goT);
  eq(eng.react.status, 'go');
  const evs = eng.input(goT + 250, { kind: 'key' });
  const hit = evs.find(e => e.type === 'react_hit');
  ok(hit, 'expected react_hit');
  eq(hit.ms, 250);
  eq(hit.points, 850);
});

test('engine: REACT timeout gives zero and moves to the next trial', () => {
  const eng = new Engine(5);
  eng.step(FLICK.duration + 1700);
  const goT = eng.react.goT;
  eng.step(goT + REACT.timeout + 1);
  eq(eng.react.results[0].label, 'TIMEOUT');
  eq(eng.react.results[0].points, 0);
  eng.step(goT + REACT.timeout + REACT.timeoutFeedback + 1);
  eq(eng.react.trial, 1, 'advanced to trial 2');
});

test('engine: STEAL expires without input and scores zero for the rep', () => {
  const eng = new Engine(9);
  let guard = 0;
  while (eng.phase !== 'steal' && guard++ < 2000) eng.step(eng.now + 50);
  eq(eng.phase, 'steal');
  const s = eng.steal;
  eq(s.status, 'active');
  const evs = eng.step(s.expireT + 1);
  ok(evs.some(e => e.type === 'steal_expire'));
  eq(eng.steal.results[0].label, 'MISSED');
  eq(eng.steal.results[0].points, 0);
});

test('engine: STEAL strike at the window centre is PERFECT +600', () => {
  const eng = new Engine(9);
  let guard = 0;
  while (eng.phase !== 'steal' && guard++ < 2000) eng.step(eng.now + 50);
  const s = eng.steal;
  const tCenter = s.armT + s.drainMs * (1 - s.center / 100);
  const evs = eng.input(tCenter, { kind: 'key' });
  const hit = evs.find(e => e.type === 'steal_hit');
  ok(hit, 'expected steal_hit');
  ok(hit.perfect, 'centre strike should be PERFECT');
  eq(hit.points, 600);
});

test('engine: a full idle run completes with zero score in a sane duration', () => {
  const eng = new Engine(42);
  let guard = 0;
  while (!eng.completed && guard++ < 5000) eng.step(eng.now + 100);
  ok(eng.completed, 'engine completes');
  ok(eng.endT > 35000 && eng.endT < 70000, `duration ${eng.endT} ms should be between 35s and 70s`);
  eq(eng.summary().score, 0);
  eq(eng.summary().tier.key, 'D');
});

// ----------------------------------------------------------------- bot replay

// Three tiers of scripted player from tests/bot.js: rookie, pro, elite.
const BOT_PROFILES = [SIM_PROFILES[0], SIM_PROFILES[3], SIM_PROFILES[4]];

test('engine: a scripted bot completes a full run with a valid summary', () => {
  const { engine: eng, summary } = runBot(20261230, BOT_PROFILES[1]);
  ok(eng.completed);
  eq(summary.completed, true);
  eq(summary.score, summary.flick.score + summary.react.score + summary.steal.score);
  eq(summary.flick.hits + summary.flick.expires + summary.flick.missClicks > 0, true);
  ok(summary.react.hits >= 4, `react hits ${summary.react.hits}`);
  ok(summary.steal.hits >= 4, `steal hits ${summary.steal.hits}`);
  ok(summary.score > 3000, `score ${summary.score}`);
});

test('engine: replay from seed + recorded inputs reproduces the run exactly', () => {
  const run = runBot(777, BOT_PROFILES[1]);
  const replay = new Engine(run.summary.seed);
  for (const inp of run.inputs) replay.input(inp.t, inp);
  let t = replay.now;
  while (!replay.completed && t < 90000) { t += 50; replay.step(t); }
  ok(replay.completed, 'replay completes');
  const a = run.summary;
  const b = replay.summary();
  eq(b.score, a.score, 'total score');
  eq(JSON.stringify(b.flick), JSON.stringify(a.flick), 'flick breakdown');
  eq(JSON.stringify(b.react.results), JSON.stringify(a.react.results), 'react results');
  eq(JSON.stringify(b.steal.results), JSON.stringify(a.steal.results), 'steal results');
});

test('engine: two identical runs from the same seed are byte-for-byte equal', () => {
  const a = runBot(1234, BOT_PROFILES[2]);
  const b = runBot(1234, BOT_PROFILES[2]);
  eq(JSON.stringify(a.summary), JSON.stringify(b.summary));
  eq(JSON.stringify(a.inputs), JSON.stringify(b.inputs));
});

test('engine: higher-skill bot out-scores a lower-skill bot', () => {
  const rookie = runBot(555, BOT_PROFILES[0]).summary.score;
  const elite = runBot(555, BOT_PROFILES[2]).summary.score;
  ok(elite > rookie * 1.4, `elite ${elite} vs rookie ${rookie}`);
});

test('encodeInput / decodeInput round-trip', () => {
  const a = { t: 1234.567, kind: 'pointer', x: 456.78, y: 12.3 };
  const b = { t: 999.99, kind: 'key', x: null, y: null };
  eq(JSON.stringify(decodeInput(encodeInput(a))), JSON.stringify({ t: 1234.57, kind: 'pointer', x: 456.78, y: 12.3 }));
  eq(JSON.stringify(decodeInput(encodeInput(b))), JSON.stringify({ t: 999.99, kind: 'key', x: null, y: null }));
});

// ------------------------------------------------------------ leaderboard tests

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeEntry(id, score, ts, extra = {}) {
  return {
    id, tag: extra.tag || id.toUpperCase(), score, tier: tierFor(score).key, ts,
    seed: 1, inputs: [[0, 1, 0, 0]],
    breakdown: { flick: { score: 100, accuracy: 0.9 }, react: { score: 100, avgMs: 250 }, steal: { score: 100, perfects: 1 } },
  };
}

test('leaderboard: sanitizeTag cleans and defaults', () => {
  eq(sanitizeTag('  ace! '), 'ACE');
  eq(sanitizeTag(''), 'GUEST');
  eq(sanitizeTag('abcdefghijkl'), 'ABCDEFGH');
  eq(sanitizeTag(null), 'GUEST');
});

test('leaderboard: addEntry sorts by score, ranks, and keeps the top 50', () => {
  const st = memStorage();
  const now = Date.now();
  for (let i = 0; i < 55; i++) addEntry(makeEntry(`e${i}`, 1000 + i * 10, now + i), st);
  const board = loadBoard(st);
  eq(board.entries.length, 50);
  eq(board.entries[0].score, 1540);
  const res = addEntry(makeEntry('champ', 9000, now + 100), st);
  eq(res.rank, 1);
  eq(res.isBest, true);
  const res2 = addEntry(makeEntry('low', 1, now + 200), st);
  eq(res2.rank, null, 'entry below the top 50 is dropped');
  eq(loadBoard(st).entries.length, 50);
});

test('leaderboard: ties are broken by earlier timestamp', () => {
  const st = memStorage();
  addEntry(makeEntry('later', 5000, 2000), st);
  const r = addEntry(makeEntry('earlier', 5000, 1000), st);
  eq(r.rank, 1);
  eq(loadBoard(st).entries[0].id, 'earlier');
});

test('leaderboard: today filter and rankInBoard', () => {
  const st = memStorage();
  const now = Date.now();
  addEntry(makeEntry('old', 8000, now - 3 * 86400000), st);
  addEntry(makeEntry('today1', 4000, now), st);
  const board = loadBoard(st);
  eq(topEntries(board, 10, dayKey(now)).length, 1);
  eq(topEntries(board, 10, dayKey(now))[0].id, 'today1');
  eq(rankInBoard(board, 'today1', dayKey(now)), 1);
  eq(rankInBoard(board, 'old', dayKey(now)), null);
});

test('leaderboard: updateEntryTag persists a sanitized tag', () => {
  const st = memStorage();
  addEntry(makeEntry('ace', 3000, 1000, { tag: 'ACE' }), st);
  updateEntryTag('ace', 'n0va!', st);
  eq(loadBoard(st).entries[0].tag, 'N0VA');
});

test('leaderboard: CSV export has a header and one row per entry', () => {
  const st = memStorage();
  addEntry(makeEntry('a', 5000, 1000, { tag: 'ACE' }), st);
  addEntry(makeEntry('b', 7000, 2000, { tag: 'BOLT' }), st);
  const csv = exportCsv(loadBoard(st)).trim().split('\n');
  eq(csv.length, 3);
  ok(csv[0].startsWith('rank,tag,score,tier'));
  ok(csv[1].startsWith('1,BOLT,7000'));
  ok(csv[2].startsWith('2,ACE,5000'));
});

test('leaderboard: clearBoard empties everything', () => {
  const st = memStorage();
  addEntry(makeEntry('a', 5000, 1000), st);
  clearBoard(st);
  eq(loadBoard(st).entries.length, 0);
});

// ------------------------------------------------------- v1.1 daily + ghost

test('daily: dailySeed is stable per day, differs across days, never zero', () => {
  const a = dailySeed('2026-12-30');
  eq(a, dailySeed('2026-12-30'));
  ok(a !== 0, 'seed must be non-zero');
  ok(a >= 0 && a <= 0xffffffff, 'seed fits 32 bits');
  ok(a !== dailySeed('2026-12-31'), 'next day is a different course');
  ok(isDailySeed(a, '2026-12-30'));
  ok(!isDailySeed(a, '2026-12-31'));
});

test('daily: ghostForDay picks today\'s top run on the daily course only', () => {
  const st = memStorage();
  const day = '2026-12-30';
  const seed = dailySeed(day);
  const today = new Date(2026, 11, 30, 12, 0, 0).getTime();
  const yest = new Date(2026, 11, 29, 12, 0, 0).getTime();
  addEntry({ ...makeEntry('dailyLow', 7000, today), seed }, st);
  addEntry({ ...makeEntry('dailyTop', 11000, today + 10), seed }, st);
  addEntry({ ...makeEntry('otherSeed', 13000, today + 20), seed: 424242 }, st);
  addEntry({ ...makeEntry('yesterday', 12000, yest), seed }, st);
  const board = loadBoard(st);
  const ghost = ghostForDay(board, day);
  ok(ghost, 'expected a ghost');
  eq(ghost.id, 'dailyTop');
  eq(ghostForDay(loadBoard(memStorage()), day), null, 'empty board has no ghost');
});

test('daily: ghostVerdict reports ahead, behind and tie', () => {
  const a = ghostVerdict(12000, 11500);
  eq(a.ahead, true); eq(a.delta, 500); ok(a.text.includes('+500'));
  const b = ghostVerdict(9000, 11500);
  eq(b.ahead, false); eq(b.delta, -2500); ok(b.text.includes('2,500'));
  const c = ghostVerdict(11500, 11500);
  eq(c.tied, true);
});

test('hotseat: duelVerdict names the winner, the margin and a tie', () => {
  const a = duelVerdict(9000, 8400);
  eq(a.winner, 'p1'); eq(a.delta, 600); ok(a.text.includes('PLAYER 1 WINS') && a.text.includes('+600'), a.text);
  const b = duelVerdict(8400, 9000);
  eq(b.winner, 'p2'); eq(b.delta, 600); ok(b.text.includes('PLAYER 2 WINS') && b.text.includes('+600'), b.text);
  const c = duelVerdict(7000, 7000);
  eq(c.winner, 'tie'); eq(c.delta, 0);
});

test('hotseat: tags default to P1/P2 and keep player 1\'s typed tag', () => {
  eq(hotseatTag('p1', '', sanitizeTag), 'P1');
  eq(hotseatTag('p1', 'ace', sanitizeTag), 'ACE');
  eq(hotseatTag('p2', 'ACE', sanitizeTag), 'P2');
  eq(hotseatTag(null, 'ace', sanitizeTag), 'ACE');
});

test('daily: ghostVerdict can name a PLAYER 1 rival (hotseat)', () => {
  const v = ghostVerdict(9000, 8400, 'PLAYER 1');
  ok(v.text.includes('PLAYER 1 BEATEN') && v.text.includes('+600'), v.text);
  const w = ghostVerdict(8000, 8400, 'PLAYER 1');
  ok(w.text.includes('BEHIND PLAYER 1'), w.text);
  const t = ghostVerdict(8400, 8400, 'PLAYER 1');
  ok(t.tied && t.text.includes('PLAYER 1'), t.text);
});

test('daily: shareUrlFor encodes seed/tag/score and parseChallenge round-trips', () => {
  const url = shareUrlFor({ seed: 2819473, tag: 'ACE', score: 12500 });
  ok(url.startsWith('https://pinuna.github.io/cloud9-reflex-arena/?seed=2819473'), url);
  ok(url.includes('tag=ACE') && url.includes('score=12500'));
  const q = url.slice(url.indexOf('?'));
  const ch = parseChallenge(q);
  eq(ch.seed, 2819473); eq(ch.tag, 'ACE'); eq(ch.score, 12500);
  const guest = shareUrlFor({ seed: 5, tag: 'GUEST', score: 100 });
  ok(!guest.includes('tag='), 'GUEST tag is omitted from the link');
  const seedOnly = parseChallenge('?seed=42');
  eq(seedOnly.seed, 42);
  eq(seedOnly.score, null);
  eq(parseChallenge('?display=1'), null);
});

test('ghost: GhostRunner replays a recorded bot run to the same score', () => {
  const run = runBot(20261230, BOT_PROFILES[1]);
  const entry = { id: 'g', tag: 'BOT', seed: run.summary.seed, score: run.summary.score, inputs: run.inputs.map(encodeInput) };
  const gr = new GhostRunner(entry);
  eq(gr.score(), 0);
  gr.advance(20000);
  eq(gr.score(), run.summary.flick.score, 'score at the end of FLICK');
  ok(gr.pos, 'ghost pointer has moved during FLICK');
  const final = gr.finish();
  eq(final, run.summary.score, 'finish equals the recorded score');
  ok(gr.done);
  eq(gr.score(), final);
});

test('ghost: two GhostRunners on the same entry advance identically', () => {
  const run = runBot(555, BOT_PROFILES[2]);
  const entry = { id: 'g2', tag: 'BOT', seed: run.summary.seed, score: run.summary.score, inputs: run.inputs.map(encodeInput) };
  const a = new GhostRunner(entry);
  const b = new GhostRunner(entry);
  for (let t = 0; t <= 60000; t += 250) { a.advance(t); b.advance(t); eq(a.score(), b.score(), `t=${t}`); }
  eq(a.finish(), b.finish());
});

test('demo: LiveBot plays a whole run through the live engine', () => {
  const seed = dailySeed('2026-12-30');
  const eng = new Engine(seed);
  const bot = new LiveBot(seed, DEMO_PROFILE);
  let t = 0;
  while (!eng.completed && t < 90000) {
    t += 16;
    eng.step(t);
    bot.observe(eng);
    const inp = bot.due(t);
    if (inp) eng.input(t, { kind: inp.kind, x: inp.x, y: inp.y });
  }
  ok(eng.completed, 'bot run completes');
  const s = eng.summary();
  ok(s.score > 6000, `demo bot score ${s.score}`);
  ok(s.flick.hits >= 10 && s.react.hits >= 4 && s.steal.hits >= 4,
    `hits flick ${s.flick.hits} react ${s.react.hits} steal ${s.steal.hits}`);
});

// ------------------------------------------------------------- v1.1 QR code

test('qr: encodeQr builds a square matrix with three finder patterns', () => {
  const q = encodeQr('https://pinuna.github.io/cloud9-reflex-arena/?seed=2819473&tag=ACE&score=12500');
  eq(q.size, q.version * 4 + 17);
  eq(q.modules.length, q.size);
  ok(q.modules.every(row => row.length === q.size));
  const finder = (r0, c0) => {
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
      const edge = r === 0 || r === 6 || c === 0 || c === 6;
      const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      if (q.modules[r0 + r][c0 + c] !== (edge || core)) return false;
    }
    return true;
  };
  ok(finder(0, 0) && finder(0, q.size - 7) && finder(q.size - 7, 0), 'finder patterns');
  eq(q.modules[q.size - 8][8], true, 'dark module');

  const again = encodeQr('https://pinuna.github.io/cloud9-reflex-arena/?seed=2819473&tag=ACE&score=12500');
  eq(JSON.stringify(again.modules), JSON.stringify(q.modules), 'deterministic');
});

test('qr: version grows with the payload and oversized text throws', () => {
  eq(qrVersionFor(1), 1);
  eq(qrVersionFor(14), 1);
  eq(qrVersionFor(15), 2);
  eq(qrVersionFor(42), 3);
  eq(qrVersionFor(62), 4);
  eq(qrVersionFor(84), 5);
  eq(qrVersionFor(QR_MAX_BYTES), 10);
  let threw = false;
  try { encodeQr('x'.repeat(QR_MAX_BYTES + 1)); } catch (e) { threw = true; }
  ok(threw, 'too long text should throw');
  eq(encodeQr('HELLO!').version, 1);
});

// ------------------------------------------------------- v1.3 booth telemetry

test('telemetry: frame summary computes avg fps, worst-1% fps, jank share', () => {
  const intervals = Array(60).fill(16.667);            // steady 60 fps
  intervals.push(40, 55);                               // two slow frames (jank)
  const f = summarizeFrames(intervals);
  eq(f.frames, 62);
  ok(f.fpsAvg > 55 && f.fpsAvg < 62, `avg ${f.fpsAvg}`);
  ok(f.fpsP1 <= 30, `p1 ${f.fpsP1}`);                  // slowest 1% ≈ 50 ms → ~20 fps
  eq(f.worstMs, 55);
  ok(f.jankPct > 0 && f.jankPct < 5, `jank ${f.jankPct}%`);
  // long pauses (> 1 s, background tab) are ignored
  eq(summarizeFrames([16, 16, 5000]).frames, 2);
  eq(summarizeFrames([]).frames, 0);
});

test('telemetry: latency summary reports p50/p95/max over plausible samples', () => {
  const s = summarizeLatency([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 900]);
  eq(s.n, 10);                                          // 900 ms is discarded
  eq(s.p50Ms, 5.5);
  ok(s.p95Ms >= 9 && s.p95Ms <= 10, `p95 ${s.p95Ms}`);
  eq(s.maxMs, 10);
  eq(summarizeLatency([]).n, 0);
});

test('telemetry: pointer hit rate handles hits, misses and empty samples', () => {
  const a = pointerHitRate(17, 3);
  eq(a.n, 20); eq(a.hits, 17); eq(a.misses, 3); eq(a.ratePct, 85);
  eq(pointerHitRate(0, 0).ratePct, null);
  eq(pointerHitRate(4, 0).ratePct, 100);
});

test('telemetry: soak seeds are deterministic and distinct', () => {
  eq(soakSeed(0x5ca1ab1e, 0), soakSeed(0x5ca1ab1e, 0));
  ok(soakSeed(0x5ca1ab1e, 0) !== soakSeed(0x5ca1ab1e, 1));
  ok(soakSeed(0x5ca1ab1e, 7) > 0);
});

test('telemetry: built-in soak completes 12 mixed-skill runs with replay-verified scores', () => {
  const rep = runSoak({ runs: 12, onProgress: null });
  eq(rep.runs, 12);
  eq(rep.completed, 12, 'completed');
  eq(rep.errors, 0, 'errors');
  eq(rep.deterministic, 12, 'replay determinism');
  eq(rep.pass, true);
  ok(rep.scoreMin > 3000 && rep.scoreMax <= 16000, `scores ${rep.scoreMin}–${rep.scoreMax}`);
  ok(Object.keys(rep.tiers).length >= 2, `tier spread ${JSON.stringify(rep.tiers)}`);
  ok(rep.avgMsPerRun > 0 && rep.totalMs >= 0);
  ok(soakLine(rep).startsWith('SOAK PASS'), soakLine(rep));
  eq(SOAK_DEFAULT_RUNS, 500);
});

// -------------------------------------------------------- v1.4 a11y palette

test('a11y: colour-blind palette swaps colours and turns on shape cues', () => {
  const d = paletteFor('default');
  const cb = paletteFor('cb');
  eq(d.cues, false);
  eq(cb.cues, true);
  ok(cb.gold !== d.gold && cb.danger !== d.danger && cb.ok !== d.ok, 'distinct colour triad');
  eq(paletteFor('nope').key, 'default', 'unknown key falls back');
  ok(paletteLine('cb').includes('SHAPE CUES'), paletteLine('cb'));
  ok(Object.keys(PALETTES).length === 2);
});

// ----------------------------------------------------- v1.4 verified board

test('integrity: a stored run replays from its input log to the same score', () => {
  const run = runBot(20261230, BOT_PROFILES[1]);
  const entry = { id: 'v1', tag: 'BOT', seed: run.summary.seed, score: run.summary.score, inputs: run.inputs.map(encodeInput), ts: Date.now() };
  const one = replayEntry(entry);
  eq(one.ok, true, JSON.stringify(one));
  eq(one.replayScore, run.summary.score, 'replayed score');
  const rep = verifyBoard({ version: 1, entries: [entry] });
  eq(rep.checked, 1);
  eq(rep.verified, 1);
  eq(rep.tampered, 0);
  eq(rep.pass, true);
  ok(integrityLine(rep).startsWith('BOARD VERIFIED · 1/1'), integrityLine(rep));
});

test('integrity: a hand-edited score fails the replay check and is flagged', () => {
  const run = runBot(777, BOT_PROFILES[2]);
  const honest = { id: 'h1', tag: 'ACE', seed: run.summary.seed, score: run.summary.score, inputs: run.inputs.map(encodeInput), ts: Date.now() };
  const fake = { ...honest, id: 'h2', tag: 'HACK', score: honest.score + 5000 };
  const rep = verifyBoard({ version: 1, entries: [honest, fake] });
  eq(rep.checked, 2);
  eq(rep.verified, 1, 'only the honest run matches');
  eq(rep.tampered, 1);
  eq(rep.flagged[0].id, 'h2');
  eq(rep.flagged[0].replayScore, run.summary.score, 'reported replay score');
  eq(rep.pass, false);
  ok(integrityLine(rep).includes('1 TAMPERED HIDDEN'), integrityLine(rep));
});

test('integrity: entries without an input log are counted as no-log, not flagged', () => {
  const rep = verifyBoard({ version: 1, entries: [{ id: 'x', tag: 'OLD', seed: 1, score: 9000, inputs: [], ts: 1 }] });
  eq(rep.checked, 0);
  eq(rep.noLog, 1);
  eq(rep.tampered, 0);
  eq(rep.pass, true);
  ok(integrityLine(rep).includes('1 NO LOG'), integrityLine(rep));
});

test('leaderboard: tampered entries are excluded from rankings and CSV export', () => {
  const day = '2027-01-02';
  const ts = new Date(2027, 0, 2, 12, 0, 0).getTime();
  const board = { version: 1, entries: [
    { id: 'a', tag: 'ACE', score: 9000, ts, seed: 3, breakdown: {} },
    { id: 'b', tag: 'HACK', score: 15000, ts, seed: 4, tampered: true, breakdown: {} },
  ] };
  const top = topEntries(board, 10, day);
  eq(top.length, 1, 'tampered entry hidden');
  eq(top[0].id, 'a');
  eq(rankInBoard(board, 'b', day), null);
  const csv = exportCsv(board);
  ok(!csv.includes('HACK') && csv.includes('ACE'), 'csv excludes tampered');
});

// ------------------------------------------------------- v1.4 booth stats

test('stats: boothStats counts today runs, players, retries and throughput', () => {
  const d = (h, m) => new Date(2027, 0, 2, h, m, 0).getTime();
  const y = new Date(2027, 0, 1, 14, 0, 0).getTime();
  const board = { version: 1, entries: [
    { id: '1', tag: 'ACE', score: 10000, ts: d(10, 0) },
    { id: '2', tag: 'ACE', score: 12000, ts: d(10, 20) },
    { id: '3', tag: 'BOB', score: 5000, ts: d(10, 30) },
    { id: '4', tag: 'OLD', score: 8000, ts: y },
    { id: '5', tag: 'HACK', score: 20000, ts: d(10, 10), tampered: true },
  ] };
  const s = boothStats(board, '2027-01-02');
  eq(s.runs, 3, 'runs today (tampered + other day excluded)');
  eq(s.players, 2, 'unique tags');
  eq(s.retries, 1);
  eq(s.runsPerPlayer, 1.5);
  eq(s.avg, 9000);
  eq(s.best, 12000);
  eq(s.top.tag, 'ACE');
  eq(s.top.tier, 'S');
  eq(s.spanMin, 30);
  eq(s.runsPerHour, 6);
  eq(s.tiers.S, 1);
  eq(s.tiers.A, 1);
  eq(s.tiers.C, 1);
  ok(boothStatsLine(s).startsWith('TODAY · 3 RUNS · 2 PLAYERS'), boothStatsLine(s));
  ok(boothStatsLine(boothStats({ version: 1, entries: [] }, '2027-01-02')).includes('NO RUNS YET'));
});

// ------------------------------------------------------------------- done

render();
