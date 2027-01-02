// Cloud9 Reflex Arena — application controller.
// Wires the deterministic engine, canvas renderer, synthesized audio,
// local leaderboard, instant replay, share card and booth display together.

import {
  APP_NAME, APP_VERSION, STORAGE_KEYS, BOARD_SHOW,
  FLICK, REACT, MODES, DEFAULT_SETTINGS, IDLE_DEMO_MS, tierFor,
} from './config.js';
import { randomSeed } from './rng.js';
import { ArenaEngine, encodeInput, decodeInput } from './engine.js';
import { ArenaRenderer } from './renderer.js';
import { Sfx } from './audio.js';
import {
  sanitizeTag, dayKey, loadBoard, addEntry, updateEntryTag, clearBoard,
  topEntries, rankInBoard, exportCsv, timeAgo, onBoardChange, emptyBoard,
} from './leaderboard.js';
import { drawShareCard, cardBlob } from './sharecard.js';
import { dailySeed, ghostForDay, isDailySeed, ghostVerdict, shareUrlFor, parseChallenge } from './daily.js';
import { GhostRunner } from './ghost.js';
import { LiveBot, DEMO_PROFILE } from './demo.js';
import { duelVerdict, hotseatTag } from './hotseat.js';
import {
  summarizeFrames, summarizeLatency, pointerHitRate, runSoak, soakLine, SOAK_DEFAULT_RUNS,
} from './telemetry.js';
import { verifyBoard, integrityLine } from './integrity.js';
import { boothStats, boothStatsLine } from './stats.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
function fmtDate(ts) {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} · ${hh}:${mm}`;
}

const els = {};
for (const id of [
  'screen-attract', 'screen-game', 'screen-result', 'screen-board', 'screen-display',
  'btn-sound', 'btn-fullscreen', 'btn-settings', 'tag-input', 'btn-start', 'mode-cards',
  'btn-board-a', 'attract-top3', 'attract-empty', 'btn-display-a',
  'challenge-banner', 'btn-initials', 'btn-daily', 'daily-state', 'daily-seed', 'daily-ghost',
  'btn-hotseat', 'hotseat-state', 'hotseat-info', 'btn-tv-a', 'set-tv', 'duel-ghost-k', 'res-hotseat',
  'res-next-text', 'res-hotseat-wait',
  'attract-demo', 'demo-course', 'demo-score', 'demo-canvas', 'demo-overlay',
  'hud-round-num', 'hud-round-name', 'hud-progress-bar', 'hud-score', 'btn-sound-g', 'btn-home-g',
  'arena-wrap', 'arena-canvas', 'arena-overlay', 'combo-chip', 'hud-hint', 'hud-stats', 'btn-strike',
  'duel-ghost', 'duel-ghost-tag', 'duel-ghost-score', 'duel-delta', 'duel-delta-text', 'duel-meter-fill',
  'res-date', 'res-newbest', 'res-tier', 'res-score', 'res-rank', 'res-tagpill', 'res-course', 'res-ghost',
  'res-flick-score', 'res-flick-sub', 'res-react-score', 'res-react-sub', 'res-steal-score', 'res-steal-sub',
  'res-tag-input', 'btn-tag-save', 'btn-again', 'btn-replay', 'btn-share', 'btn-board-r', 'btn-home-r',
  'btn-initials-r',
  'res-countdown', 'res-autobar',
  'btn-board-back', 'btn-display-b', 'btn-clear-board', 'board-list', 'board-empty', 'btn-play-b',
  'display-clock', 'display-day', 'display-list', 'display-empty', 'display-hero',
  'display-hero-tag', 'display-hero-score', 'display-hero-tier', 'display-hero-break',
  'btn-display-exit', 'display-toast',
  'modal-replay', 'replay-title', 'replay-canvas', 'replay-overlay', 'replay-restart', 'replay-pause', 'replay-skip', 'replay-seed',
  'modal-share', 'share-preview', 'share-download', 'share-native', 'share-canvas', 'share-link',
  'modal-settings', 'set-sound', 'set-motion', 'set-fullscreen', 'set-display', 'set-export', 'set-reset',
  'modal-initials', 'initials-slots', 'initials-grid', 'initials-del', 'initials-clear', 'initials-ok',
  'modal-confirm', 'confirm-title', 'confirm-text', 'confirm-ok', 'confirm-cancel',
  'toast',
  'res-telemetry', 'set-soak', 'soak-status',
  'set-cb', 'set-verify', 'integrity-status', 'booth-stats', 'board-integrity',
]) {
  els[id.replace(/-/g, '_')] = $(id);
}
const comboX = document.querySelector('#combo-chip .combo-x');
const comboLabel = document.querySelector('#combo-chip .combo-label');

const state = {
  screen: 'attract',
  settings: { ...DEFAULT_SETTINGS },
  board: emptyBoard(),
  boardTab: 'all',
  engine: null,
  renderer: null,
  sfx: new Sfx(),
  runTag: 'GUEST',
  run: null,
  t0: 0,
  raf: 0,
  resultCountdown: null,
  replay: null,
  display: null,
  shareBlob: null,
  shareUrl: null,
  shareFile: null,
  confirmAction: null,
  toastTimer: null,
  hudCache: {},
  overlayKey: '',
  ghost: null,          // { entry, runner } while a Ghost Duel run is live
  duelCache: { ghost: -1, delta: null },
  demo: null,           // attract auto-play state
  demoRenderer: null,
  idleTimer: null,
  initials: { target: 'attract', value: '' },
  // 2P Hotseat (v1.2): stage 'idle' → 'p1run' → 'p2turn' → 'done'
  hotseat: { on: false, stage: 'idle', p1: null, p2: null, seed: null, last: null },
  runRole: null,        // 'p1' | 'p2' | null — the role of the run in progress
  // Booth telemetry (v1.3): frame intervals, input latency and pointer hits
  // for the run in progress; `soak` keeps the last built-in soak-test report.
  telemetry: null,
  lastTelemetry: null,
  soak: null,
  soakBusy: false,
  // Verified board (v1.4): last replay re-verification report of the leaderboard
  integrity: null,
};

// ------------------------------------------------------------------- settings

function loadSettings() {
  let stored;
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || 'null');
  } catch (e) { stored = null; }
  const prefersReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  state.settings = {
    muted: !!(stored && stored.muted),
    reducedMotion: stored && typeof stored.reducedMotion === 'boolean' ? stored.reducedMotion : prefersReduced,
    dailySeed: stored && typeof stored.dailySeed === 'boolean' ? stored.dailySeed : true,
    tvMode: !!(stored && stored.tvMode),
    colorBlind: !!(stored && stored.colorBlind),
  };
  applySettings();
}

function saveSettings() {
  try { localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings)); } catch (e) { /* ignore */ }
}

function applySettings() {
  document.body.classList.toggle('reduced-motion', !!state.settings.reducedMotion);
  state.sfx.setMuted(!!state.settings.muted);
  if (state.renderer) state.renderer.reducedMotion = !!state.settings.reducedMotion;
  const muted = !!state.settings.muted;
  if (els.btn_sound) {
    els.btn_sound.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
    els.btn_sound.setAttribute('aria-pressed', String(muted));
  }
  if (els.btn_sound_g) els.btn_sound_g.textContent = muted ? 'MUTED' : 'SOUND';
  if (els.set_sound) {
    els.set_sound.textContent = muted ? 'OFF' : 'ON';
    els.set_sound.setAttribute('aria-pressed', String(!muted));
  }
  if (els.set_motion) {
    els.set_motion.textContent = state.settings.reducedMotion ? 'ON' : 'OFF';
    els.set_motion.setAttribute('aria-pressed', String(!!state.settings.reducedMotion));
  }
  // 16:9 TV / booth-monitor layout (v1.2)
  const tv = !!state.settings.tvMode;
  document.body.classList.toggle('tv-mode', tv);
  if (els.set_tv) {
    els.set_tv.textContent = tv ? 'ON' : 'OFF';
    els.set_tv.setAttribute('aria-pressed', String(tv));
  }
  if (els.btn_tv_a) {
    els.btn_tv_a.textContent = tv ? 'TV MODE: ON' : 'TV MODE: OFF';
    els.btn_tv_a.setAttribute('aria-pressed', String(tv));
  }
  // Colour-blind safe palette + shape cues (v1.4)
  const cb = !!state.settings.colorBlind;
  document.body.classList.toggle('cb-mode', cb);
  if (els.set_cb) {
    els.set_cb.textContent = cb ? 'ON' : 'OFF';
    els.set_cb.setAttribute('aria-pressed', String(cb));
  }
  if (state.renderer) state.renderer.setPalette(cb ? 'cb' : 'default');
  if (state.demoRenderer) state.demoRenderer.setPalette(cb ? 'cb' : 'default');
}

function toggleColorBlind() {
  state.settings.colorBlind = !state.settings.colorBlind;
  applySettings();
  saveSettings();
  state.sfx.ui();
  toast(state.settings.colorBlind ? 'COLOUR-BLIND SAFE PALETTE · ON' : 'COLOUR-BLIND SAFE PALETTE · OFF');
}

function toggleTvMode() {
  state.settings.tvMode = !state.settings.tvMode;
  applySettings();
  saveSettings();
  state.sfx.ui();
  if (state.renderer) requestAnimationFrame(() => state.renderer.resize());
  toast(state.settings.tvMode ? '16:9 TV MODE · ON' : '16:9 TV MODE · OFF');
}

function toggleSound() {
  state.sfx.unlock();
  state.settings.muted = !state.settings.muted;
  applySettings();
  saveSettings();
  if (!state.settings.muted) state.sfx.ui();
}

// --------------------------------------------------------------------- screens

function showScreen(name) {
  const prev = state.screen;
  if (prev === 'game' && name !== 'game') cancelAnimationFrame(state.raf);
  if (prev === 'display' && name !== 'display') stopDisplay();
  if (prev === 'result' && name !== 'result') stopResultCountdown();
  if (name !== 'attract') { stopDemo(); clearIdleDemo(); }
  if (state.replay) closeReplay();
  closeAllModals();
  state.screen = name;
  document.body.dataset.screen = name;
  for (const sec of document.querySelectorAll('.screen')) {
    sec.classList.toggle('active', sec.id === `screen-${name}`);
  }
  if (name === 'game') requestAnimationFrame(() => state.renderer && state.renderer.resize());
  if (name === 'board') renderBoard();
  if (name === 'display') startDisplay();
  if (name === 'attract') { renderAttract(); resetIdleDemo(); }
  if (name === 'attract' || name === 'board') document.title = `${APP_NAME} — Booth Mini-Game`;
  if (name === 'display') document.title = `Booth Display — ${APP_NAME}`;
}

function goAttract() {
  cancelAnimationFrame(state.raf);
  state.engine = null;
  state.run = null;
  state.overlayKey = '';
  els.arena_overlay.innerHTML = '';
  hideCombo();
  closeOverlay();
  // 2P Hotseat: leaving the P1 result cancels a pending hand-off; a finished
  // duel stays in the attract info line; an interrupted P2 run keeps the
  // hand-off so the next START replays player 2 on the same course.
  const hs = state.hotseat;
  if (hs.on) {
    if (hs.stage === 'p2turn' && state.runRole !== 'p2') { hs.stage = 'idle'; hs.p1 = null; hs.seed = null; }
    else if (hs.stage === 'done') hs.stage = 'idle';
  }
  state.runRole = null;
  showScreen('attract');
  if (els.tag_input) els.tag_input.value = '';
}

// -------------------------------------------------------------------- mode cards

const ICONS = {
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="#7fe0ff" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1" fill="#7fe0ff"/><path d="M12 1.6v3.2M12 19.2v3.2M1.6 12h3.2M19.2 12h3.2"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="#ffd24a" stroke-width="1.8" stroke-linejoin="round"><path d="M13.2 2.2 5.4 13.4h5.4l-1 8.4 7.8-11.4h-5.4z" fill="rgba(255,210,74,.18)"/></svg>',
  core: '<svg viewBox="0 0 24 24" fill="none" stroke="#c6a6ff" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.6"/><path d="M12 3.4A8.6 8.6 0 0 1 20.6 12" stroke="#ffd24a" stroke-width="2.4"/><circle cx="12" cy="12" r="4.2"/><path d="M12 8.6v6.8M8.6 12h6.8"/></svg>',
};

function buildModeCards() {
  els.mode_cards.innerHTML = MODES.map(m => `
    <article class="mode-card" data-mode="${m.key}">
      <div class="mode-ico" aria-hidden="true">${ICONS[m.icon] || ''}</div>
      <div class="mode-body">
        <div class="mode-head">
          <span class="mode-num">${m.num}</span>
          <span class="mode-name">${m.name}</span>
          <span class="mode-tag">${m.tag}</span>
        </div>
        <div class="mode-blurb">${m.blurb}</div>
      </div>
    </article>`).join('');
}

// ------------------------------------------------------------------- attract

function renderAttract() {
  const top = topEntries(state.board, 3);
  els.attract_empty.hidden = top.length > 0;
  els.attract_top3.innerHTML = top.map((e, i) => `
    <li class="mini-row${i === 0 ? ' top' : ''}">
      <span class="r">#${i + 1}</span>
      <span class="t">${escapeHtml(e.tag)}</span>
      <span class="g">${escapeHtml(tierFor(e.score).name)}</span>
      <span class="s">${fmt(e.score)}</span>
    </li>`).join('');
  renderDaily();
  renderHotseat();
}

// ------------------------------------------------------------ 2P hotseat (v1.2)

function toggleHotseat() {
  const hs = state.hotseat;
  hs.on = !hs.on;
  if (!hs.on) { hs.stage = 'idle'; hs.p1 = null; hs.p2 = null; hs.seed = null; }
  state.sfx.ui();
  renderHotseat();
}

function renderHotseat() {
  const hs = state.hotseat;
  if (!els.btn_hotseat) return;
  els.btn_hotseat.setAttribute('aria-pressed', String(hs.on));
  els.hotseat_state.textContent = hs.on ? 'ON' : 'OFF';
  if (!hs.on) { els.hotseat_info.hidden = true; els.hotseat_info.innerHTML = ''; return; }
  els.hotseat_info.hidden = false;
  if (hs.stage === 'p2turn' && hs.p1) {
    els.hotseat_info.innerHTML = `<span class="k">2P HOTSEAT</span> <b>${escapeHtml(hs.p1.tag)}</b> ${fmt(hs.p1.score)} LOCKED — PLAYER 2 IS UP`;
  } else if (hs.last) {
    const v = hs.last.verdict;
    els.hotseat_info.innerHTML = `<span class="k">LAST DUEL</span> ${escapeHtml(hotseatName('p1', hs.last.p1))} <b>${fmt(hs.last.p1.score)}</b> · ${escapeHtml(hotseatName('p2', hs.last.p2))} <b>${fmt(hs.last.p2.score)}</b> → <b class="hs-win">${v.text}</b>`;
  } else {
    els.hotseat_info.innerHTML = '<span class="k">2P HOTSEAT</span> P1 PLAYS FIRST — THEN P2 RACES P1\u2019S RUN ON THE SAME COURSE';
  }
}

function renderDaily() {
  if (!els.daily_seed) return;
  const day = dayKey();
  const seed = dailySeed(day);
  const ghost = ghostForDay(state.board, day);
  const on = state.settings.dailySeed !== false;
  els.daily_seed.textContent = `#${seed}`;
  els.daily_state.textContent = on ? 'ON' : 'OFF';
  els.btn_daily.setAttribute('aria-pressed', String(on));
  if (ghost) {
    els.daily_ghost.innerHTML = `GHOST <b>${escapeHtml(ghost.tag)}</b> · ${fmt(ghost.score)} TO BEAT`;
  } else {
    els.daily_ghost.textContent = 'NO GHOST YET — SET THE PACE';
  }
}

function toggleDailySeed() {
  state.settings.dailySeed = state.settings.dailySeed === false;
  saveSettings();
  state.sfx.ui();
  renderDaily();
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ------------------------------------------------------------------- game loop

// Seed order: explicit seed > ?seed= URL param (challenge / test links) >
// today's daily course (default) > random seed when the daily toggle is off.
function resolveRunSeed(explicit) {
  if (explicit) return (Number(explicit) >>> 0) || 1;
  const params = new URLSearchParams(location.search);
  const q = params.get('seed');
  if (q !== null && q !== '') return (Number(q) >>> 0) || 1;
  if (state.settings.dailySeed !== false) return dailySeed(dayKey());
  return randomSeed();
}

function startRun(opts = {}) {
  state.sfx.unlock();
  state.sfx.start();
  if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();

  // ---- 2P Hotseat roles (v1.2): P1 plays a clean run, P2 then races P1's run.
  const hs = state.hotseat;
  let role = null;
  if (opts.hotseatRole) role = opts.hotseatRole;
  else if (hs.on) {
    if (hs.stage === 'p2turn') role = 'p2';
    else { hs.stage = 'p1run'; role = 'p1'; }
  }
  state.runRole = role;

  const rawTag = els.tag_input ? els.tag_input.value : '';
  state.runTag = role ? hotseatTag(role, rawTag, sanitizeTag) : sanitizeTag(rawTag);

  let seed = resolveRunSeed(opts.seed);
  if (role === 'p2' && hs.p1) seed = hs.seed;   // same course as player 1

  stopResultCountdown();
  state.engine = new ArenaEngine(seed);
  state.overlayKey = '';
  els.arena_overlay.innerHTML = '';
  hideCombo();
  els.hud_score.textContent = '0';
  els.hud_stats.textContent = '';
  state.hudCache = {};
  state.renderer.reset();
  updateRoundHud('flick');

  // ---- Ghost Duel: today's #1 run races alongside us (daily course only).
  // In 2P Hotseat, player 1 runs clean and player 2's ghost is player 1's run.
  state.isDaily = isDailySeed(seed, dayKey());
  let ghostEntry = null;
  let ghostLabel = 'GHOST';
  if (role === 'p2' && hs.p1) { ghostEntry = hs.p1; ghostLabel = 'PLAYER 1'; }
  else if (!role) { ghostEntry = state.isDaily ? ghostForDay(state.board, dayKey()) : null; }
  state.ghost = ghostEntry ? { entry: ghostEntry, runner: new GhostRunner(ghostEntry), lastPosT: -1, label: ghostLabel } : null;
  state.duelCache = { ghost: -1, delta: null };
  els.screen_game.classList.toggle('has-ghost', !!state.ghost);
  els.screen_game.classList.toggle('hotseat-p2', role === 'p2');
  els.duel_ghost.hidden = !state.ghost;
  els.duel_delta.hidden = !state.ghost;
  if (state.ghost) {
    els.duel_ghost_k.textContent = ghostLabel;
    els.duel_ghost_tag.textContent = ghostEntry.tag;
    els.duel_ghost_score.textContent = '0';
    els.duel_delta.className = 'duel-chip delta tied';
    els.duel_delta_text.textContent = '±0';
    els.duel_meter_fill.style.width = '0';
  }

  showScreen('game');
  state.renderer.resize();
  state.telemetry = { frames: [], latencies: [], ptrHits: 0, ptrMiss: 0, lastFrame: 0 };
  state.t0 = performance.now();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(tick);
}

function advanceGhost(t) {
  const g = state.ghost;
  if (!g) return;
  const evs = g.runner.advance(t);
  if (evs.length) {
    for (const ev of evs) state.renderer.onGhostEvent(ev);
  }
  if (g.runner.pos && g.runner.pos.t !== g.lastPosT) {
    g.lastPosT = g.runner.pos.t;
    state.renderer.ghostPointer(g.runner.pos.x, g.runner.pos.y, t);
  }
}

function updateDuelHud() {
  const g = state.ghost;
  const eng = state.engine;
  if (!g || !eng) return;
  const gs = g.runner.score();
  if (state.duelCache.ghost !== gs) {
    state.duelCache.ghost = gs;
    els.duel_ghost_score.textContent = fmt(gs);
  }
  const delta = eng.totalScore() - gs;
  if (state.duelCache.delta === delta) return;
  state.duelCache.delta = delta;
  els.duel_delta.className = 'duel-chip delta ' + (delta > 0 ? 'ahead' : delta < 0 ? 'behind' : 'tied');
  els.duel_delta_text.textContent = delta > 0 ? `+${fmt(delta)}` : delta < 0 ? `-${fmt(-delta)}` : '±0';
  const pct = Math.round((Math.abs(delta) / (Math.abs(delta) + 600)) * 100);
  els.duel_meter_fill.style.width = `${pct}%`;
  els.duel_meter_fill.style.left = delta < 0 ? `${100 - pct}%` : '0';
}

function tick(now) {
  if (state.screen !== 'game' || !state.engine) return;
  const tm = state.telemetry;
  if (tm) {
    if (tm.lastFrame) { const d = now - tm.lastFrame; if (d > 0 && d < 1000) tm.frames.push(d); }
    tm.lastFrame = now;
  }
  const t = Math.max(0, now - state.t0);
  const evs = state.engine.step(t);
  if (evs.length) handleGameEvents(evs);
  if (state.ghost) advanceGhost(t);
  state.renderer.render(state.engine, t, { ghost: !!state.ghost });
  updateLiveHud(t);
  if (state.ghost) updateDuelHud();
  if (state.engine.completed && t > state.engine.endT + 850) {
    finishRun();
    return;
  }
  state.raf = requestAnimationFrame(tick);
}

// Event timestamp → when the engine has processed the input. `event.timeStamp`
// shares the performance.now() origin in modern browsers; anything implausible
// (epoch timestamps, paused tabs) falls back to "now".
function eventStamp(e) {
  const now = performance.now();
  const ts = e && Number(e.timeStamp);
  if (Number.isFinite(ts) && ts > 0 && ts <= now + 1 && now - ts < 500) return ts;
  return now;
}

function recordInputTelemetry(evT, evs) {
  const tm = state.telemetry;
  if (!tm) return;
  const ms = Math.max(0, performance.now() - evT);
  if (ms < 500) tm.latencies.push(ms);
  for (const ev of evs) {
    if (ev.type === 'target_hit' || ev.type === 'steal_hit') tm.ptrHits++;
    else if (ev.type === 'miss_click' || ev.type === 'steal_miss') tm.ptrMiss++;
  }
}

function onArenaPointer(e) {
  if (state.screen !== 'game' || !state.engine || state.engine.completed) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  const evT = eventStamp(e);
  const t = Math.max(0, performance.now() - state.t0);
  const pt = state.renderer.clientToLogical(e.clientX, e.clientY);
  const evs = state.engine.input(t, { kind: 'pointer', x: pt.x, y: pt.y });
  recordInputTelemetry(evT, evs);
  if (evs.length) handleGameEvents(evs);
  vibrate(8);
}

function gameKeyInput(e) {
  if (state.screen !== 'game' || !state.engine || state.engine.completed) return;
  const evT = eventStamp(e);
  const t = Math.max(0, performance.now() - state.t0);
  const evs = state.engine.input(t, { kind: 'key' });
  recordInputTelemetry(evT, evs);
  if (evs.length) handleGameEvents(evs);
  vibrate(8);
}

function vibrate(ms) {
  if (state.settings.reducedMotion) return;
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ }
}

// Shared callout markup for the live game and the attract auto-play demo.
// Returns null when the event does not change the arena overlay.
function calloutFor(ev) {
  switch (ev.type) {
    case 'transition': {
      const m = MODES.find(x => x.key === ev.next);
      if (!m) return null;
      return {
        round: ev.next,
        hideCombo: true,
        html: `<div class="callout transition">
    <div class="num">ROUND ${m.num} / 03</div>
    <div class="big">${m.name}</div>
    <div class="k">${m.tag}</div>
    <div class="tip">${m.blurb}</div>
  </div>`,
      };
    }
    case 'round_start':
      return { round: ev.mode, html: '' };
    case 'react_wait':
      return {
        html: `<div class="callout react-wait">
          <div class="k">TRIAL ${ev.trial + 1} / ${REACT.trials}</div>
          <div class="big">HOLD…</div>
          <div class="tip">Click or press SPACE the instant it flashes GO</div>
        </div>`,
      };
    case 'react_go':
      return { vibrate: 20, html: '<div class="callout react-go"><div class="big">GO!</div></div>' };
    case 'react_hit':
      return {
        html: `<div class="callout react-result">
          <div class="big ms${ev.ms <= 200 ? ' gold' : ''}">${ev.ms} ms</div>
          <div class="big pts">+${ev.points} PTS</div>
        </div>`,
      };
    case 'react_early':
      return { html: '<div class="callout react-result"><div class="big red">TOO EARLY</div><div class="tip">0 pts — wait for the flash</div></div>' };
    case 'react_timeout':
      return { html: '<div class="callout react-result"><div class="big red">TIMEOUT</div><div class="tip">0 pts</div></div>' };
    case 'steal_arm':
      return { html: '' };
    default:
      return null;
  }
}

function handleGameEvents(evs) {
  for (const ev of evs) {
    state.sfx.onEvent(ev);
    state.renderer.onEvent(ev);
    const c = calloutFor(ev);
    if (c) {
      if (c.round) updateRoundHud(c.round);
      if (c.hideCombo) hideCombo();
      if (c.vibrate) vibrate(c.vibrate);
      setOverlay(c.html);
    }
    if (ev.type === 'target_hit' || ev.type === 'miss_click' || ev.type === 'target_expire') updateCombo();
  }
}

function setOverlay(html) {
  if (state.overlayKey === html) return;
  state.overlayKey = html;
  els.arena_overlay.innerHTML = html;
}

function closeOverlay() {
  state.overlayKey = '';
  els.arena_overlay.innerHTML = '';
}

function updateRoundHud(modeKey) {
  const m = MODES.find(x => x.key === modeKey);
  if (!m) return;
  els.hud_round_num.textContent = m.num;
  els.hud_round_name.textContent = m.name;
  els.hud_hint.textContent = m.hint;
  // Drives the STEAL-only STRIKE button (bottom thumb zone) and the arena
  // size that makes room for it.
  els.screen_game.dataset.phase = modeKey;
  els.btn_strike.hidden = modeKey !== 'steal';
}

function updateCombo() {
  const eng = state.engine;
  if (!eng) return;
  const f = eng.flick;
  if (eng.phase === 'flick' && f.streak >= 2) {
    const mult = eng.flickMult();
    els.combo_chip.hidden = false;
    comboX.textContent = `x${mult === 2 ? '2.0' : mult}`;
    comboLabel.textContent = `STREAK ${f.streak}`;
    els.combo_chip.classList.toggle('hot', mult >= 1.5);
  } else {
    hideCombo();
  }
}

function hideCombo() {
  if (els.combo_chip) els.combo_chip.hidden = true;
}

function updateLiveHud(t) {
  const eng = state.engine;
  if (!eng) return;

  const score = eng.totalScore();
  if (state.hudCache.score !== score) {
    state.hudCache.score = score;
    els.hud_score.textContent = fmt(score);
  }

  // progress bar
  let p;
  if (eng.phase === 'flick') p = clamp(t / FLICK.duration, 0, 1) / 3;
  else if (eng.phase === 'transition') {
    const base = eng.transition.next === 'react' ? 1 / 3 : 2 / 3;
    const k = clamp((t - eng.transition.startT) / (eng.transition.endT - eng.transition.startT), 0, 1);
    p = base + k / 3;
  } else if (eng.phase === 'react') {
    const r = eng.react;
    p = (1 + clamp(r.trial + (r.status === 'feedback' ? 1 : 0.5), 0, r.trials) / r.trials) / 3;
  } else if (eng.phase === 'steal') {
    const s = eng.steal;
    p = (2 + clamp(s.rep + (s.status === 'feedback' ? 1 : 0.5), 0, s.reps) / s.reps) / 3;
  } else p = 1;
  const pw = `${Math.round(p * 1000) / 10}%`;
  if (state.hudCache.progress !== pw) {
    state.hudCache.progress = pw;
    els.hud_progress_bar.style.width = pw;
  }

  // live stats line
  let stats = '';
  if (eng.phase === 'flick') {
    const f = eng.flick;
    const acc = Math.round((f.hits / Math.max(1, f.hits + f.missClicks + f.expires)) * 100);
    stats = `HITS ${f.hits} · ACC ${acc}% · BEST STREAK ${f.bestStreak}`;
  } else if (eng.phase === 'react') {
    const r = eng.react;
    const hits = r.results.filter(x => x.ms !== null && x.points > 0);
    const avg = hits.length ? Math.round(hits.reduce((a, b) => a + b.ms, 0) / hits.length) : null;
    const last = r.results.length ? r.results[r.results.length - 1] : null;
    stats = `TRIAL ${Math.min(r.trials, r.trial + 1)} / ${r.trials}` + (avg !== null ? ` · AVG ${avg} ms` : '') + (last && last.ms !== null ? ` · LAST ${last.ms} ms` : '');
  } else if (eng.phase === 'steal') {
    const s = eng.steal;
    const perfects = s.results.filter(x => x.perfect).length;
    const hits = s.results.filter(x => x.points > 0).length;
    stats = `REP ${Math.min(s.reps, s.rep + 1)} / ${s.reps} · HITS ${hits} · PERFECT ${perfects}`;
  }
  if (state.hudCache.stats !== stats) {
    state.hudCache.stats = stats;
    els.hud_stats.textContent = stats;
  }
}

// -------------------------------------------------------------------- finishing

let _idCounter = 0;
function makeId() {
  _idCounter++;
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}-${_idCounter}`;
}

function finishRun() {
  if (!state.engine) return;
  cancelAnimationFrame(state.raf);
  state.overlayKey = '';
  els.arena_overlay.innerHTML = '';

  const summary = state.engine.summary();
  const inputs = state.engine.inputs.map(encodeInput);
  const ts = Date.now();
  const entry = {
    id: makeId(),
    tag: state.runTag || 'GUEST',
    score: summary.score,
    tier: summary.tier.key,
    breakdown: {
      flick: {
        score: summary.flick.score, hits: summary.flick.hits, missClicks: summary.flick.missClicks,
        expires: summary.flick.expires, bestStreak: summary.flick.bestStreak,
        avgMs: summary.flick.avgMs, accuracy: Number(summary.flick.accuracy.toFixed(3)),
      },
      react: {
        score: summary.react.score, avgMs: summary.react.avgMs, bestMs: summary.react.bestMs,
        hits: summary.react.hits, early: summary.react.early, timeouts: summary.react.timeouts, trials: summary.react.trials,
      },
      steal: {
        score: summary.steal.score, perfects: summary.steal.perfects, goods: summary.steal.goods,
        misses: summary.steal.misses, hits: summary.steal.hits, reps: summary.steal.reps,
      },
    },
    seed: summary.seed,
    inputs,
    ts,
  };

  let result;
  try {
    result = addEntry(entry);
  } catch (e) {
    result = { rank: 1, board: state.board, isBest: true };
  }
  state.board = result.board;
  runBoardIntegrity();

  // Ghost Duel verdict: let today's ghost finish its own replay and compare
  // the two verified final scores.
  let ghostResult = null;
  if (state.ghost) {
    ghostResult = { id: state.ghost.entry.id, tag: state.ghost.entry.tag, score: state.ghost.runner.finish(), label: state.ghost.label || 'GHOST' };
  }

  // ---- 2P Hotseat bookkeeping (v1.2)
  let hotseat = null;
  const hs = state.hotseat;
  if (hs.on && state.runRole === 'p1') {
    hs.p1 = entry;
    hs.p2 = null;
    hs.seed = entry.seed;
    hs.stage = 'p2turn';
    hotseat = { role: 'p1', stage: 'p2turn', p1: entry };
  } else if (hs.on && state.runRole === 'p2' && hs.p1) {
    hs.p2 = entry;
    hs.stage = 'done';
    const verdict = duelVerdict(hs.p1.score, entry.score);
    hs.last = { p1: hs.p1, p2: entry, verdict };
    hotseat = { role: 'p2', stage: 'done', p1: hs.p1, p2: entry, verdict };
  }

  // Booth telemetry for this run (v1.3): frame pacing, input latency, tap hit rate.
  const tm = state.telemetry || { frames: [], latencies: [], ptrHits: 0, ptrMiss: 0 };
  const telemetry = {
    fps: summarizeFrames(tm.frames),
    latency: summarizeLatency(tm.latencies),
    tap: pointerHitRate(tm.ptrHits, tm.ptrMiss),
  };
  state.lastTelemetry = telemetry;

  state.run = { entry, summary, rank: result.rank, isBest: result.isBest, ts, ghost: ghostResult, isDaily: state.isDaily, hotseat, telemetry };
  showResult();
}

function startP2Run() {
  const hs = state.hotseat;
  if (!hs.on || !hs.p1 || hs.stage !== 'p2turn') return;
  state.sfx.ui();
  startRun({ seed: hs.seed, hotseatRole: 'p2' });
}

// The 2P Hotseat banner on the result screen: P1 locked -> hand-off button;
// after P2's run -> the final head-to-head verdict.
// "P1 ACE" when the player typed a tag, plain "P1" / "P2" for the default tags.
function hotseatName(role, entry) {
  const base = role === 'p1' ? 'P1' : 'P2';
  return entry.tag === base ? base : `${base} ${entry.tag}`;
}

function renderHotseatResult() {
  const el = els.res_hotseat;
  const h = state.run && state.run.hotseat;
  if (!h) { el.hidden = true; el.innerHTML = ''; el.className = 'hotseat-banner'; return; }
  el.hidden = false;
  if (h.role === 'p1') {
    el.className = 'hotseat-banner p1';
    el.innerHTML = `<div class="hs-k">2P HOTSEAT · PLAYER 1 LOCKED</div>
      <div class="hs-row"><span class="hs-p p1"><b>${escapeHtml(hotseatName('p1', h.p1))}</b></span><span class="hs-score">${fmt(h.p1.score)}</span></div>
      <div class="hs-tip">PASS THE DEVICE TO PLAYER 2 — SAME COURSE · P1'S RUN BECOMES THE GHOST TO BEAT</div>
      <button id="btn-p2-run" class="btn btn-primary hs-btn" type="button">PLAYER 2 ▸ SAME COURSE</button>`;
    const btn = $('btn-p2-run');
    if (btn) btn.addEventListener('click', startP2Run);
  } else {
    const v = h.verdict || duelVerdict(h.p1.score, h.p2.score);
    el.className = 'hotseat-banner done ' + v.winner;
    el.innerHTML = `<div class="hs-k">2P HOTSEAT · FINAL</div>
      <div class="hs-duel">
        <span class="hs-p p1${v.winner === 'p1' ? ' win' : ''}"><b>${escapeHtml(hotseatName('p1', h.p1))}</b> <em>${fmt(h.p1.score)}</em></span>
        <span class="hs-vs">VS</span>
        <span class="hs-p p2${v.winner === 'p2' ? ' win' : ''}"><b>${escapeHtml(hotseatName('p2', h.p2))}</b> <em>${fmt(h.p2.score)}</em></span>
      </div>
      <div class="hs-verdict">${v.text}</div>`;
  }
}

function showResult() {
  const { entry, rank, isBest, ts } = state.run;
  const tier = tierFor(entry.score);

  els.res_date.textContent = fmtDate(ts);
  els.res_newbest.hidden = !isBest;

  els.res_tier.textContent = tier.name;
  els.res_tier.style.background = tier.color;
  els.res_tier.style.boxShadow = `0 0 34px ${tier.color}66`;
  els.res_tier.style.color = '#04101f';

  animateScore(els.res_score, entry.score, 750);

  const todayRank = rankInBoard(state.board, entry.id, dayKey(ts));
  els.res_rank.textContent = rank
    ? `#${rank} ON THE BOARD` + (todayRank ? ` · #${todayRank} TODAY` : '')
    : '—';
  els.res_tagpill.textContent = entry.tag;

  const f = entry.breakdown.flick;
  const r = entry.breakdown.react;
  const s = entry.breakdown.steal;
  els.res_flick_score.textContent = fmt(f.score);
  els.res_flick_sub.textContent = `${f.hits} hits · ${Math.round((f.accuracy || 0) * 100)}% acc · ${f.avgMs ?? 0} ms avg · streak ${f.bestStreak}`;
  els.res_react_score.textContent = fmt(r.score);
  els.res_react_sub.textContent = `${r.avgMs ?? '—'} ms avg · best ${r.bestMs ?? '—'} ms · ${(r.early || 0) + (r.timeouts || 0)} missed`;
  els.res_steal_score.textContent = fmt(s.score);
  els.res_steal_sub.textContent = `${s.perfects} perfect · ${s.goods} good · ${s.misses} missed`;

  els.res_tag_input.value = entry.tag === 'GUEST' ? '' : entry.tag;
  els.res_course.hidden = !state.run.isDaily;

  // Booth telemetry line: measured on this very run (FPS, input latency, tap hit %).
  const tl = state.run.telemetry;
  if (els.res_telemetry) {
    const show = tl && tl.fps.frames >= 20;
    els.res_telemetry.hidden = !show;
    if (show) {
      const inputTxt = tl.latency.n ? `${tl.latency.p95Ms} ms p95` : '—';
      const tapTxt = tl.tap.ratePct === null ? '—' : `${tl.tap.ratePct}% (${tl.tap.hits}/${tl.tap.n})`;
      els.res_telemetry.textContent = `BOOTH TELEMETRY · ${tl.fps.fpsAvg} FPS AVG · ${tl.fps.fpsP1} FPS P1 · INPUT ${inputTxt} · TAP HIT ${tapTxt}`;
      els.res_telemetry.dataset.fps = String(tl.fps.fpsAvg);
      els.res_telemetry.dataset.tap = tl.tap.ratePct === null ? '' : String(tl.tap.ratePct);
    }
  }

  const gh = state.run.ghost;
  if (gh) {
    const gl = gh.label || 'GHOST';
    const v = ghostVerdict(entry.score, gh.score, gl);
    els.res_ghost.hidden = false;
    els.res_ghost.className = 'res-ghost ' + (v.ahead ? 'ahead' : v.tied ? 'tied' : 'behind');
    els.res_ghost.innerHTML = `<span class="k">VS ${gl}</span> <b>${escapeHtml(gh.tag)}</b> <span class="gs">${fmt(gh.score)}</span> <span aria-hidden="true">→</span> <span class="v">${v.text}</span>${v.ahead ? ' <span class="star" aria-hidden="true">★</span>' : ''}`;
  } else {
    els.res_ghost.hidden = true;
  }

  // ---- 2P Hotseat: hold the auto-reset while the device passes to player 2
  renderHotseatResult();
  const hsRun = state.run.hotseat;
  const hold = !!(hsRun && hsRun.stage === 'p2turn');
  els.res_next_text.hidden = hold;
  els.res_hotseat_wait.hidden = !hold;
  els.btn_again.textContent = hold ? 'PLAYER 2 ▸ SAME COURSE' : 'PLAY AGAIN';

  showScreen('result');
  if (hold) {
    stopResultCountdown();
    els.res_autobar.style.width = '0%';
  } else {
    startResultCountdown(25);
  }
  state.sfx.onEvent({ type: 'run_end' });
}

function animateScore(el, to, dur) {
  if (state.settings.reducedMotion || dur <= 0) {
    el.textContent = fmt(to);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const k = clamp((now - start) / dur, 0, 1);
    const val = Math.round(to * (1 - Math.pow(1 - k, 3)));
    el.textContent = fmt(val);
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = '0';
  requestAnimationFrame(step);
}

function startResultCountdown(seconds) {
  stopResultCountdown();
  const total = seconds * 1000;
  const rc = { left: total, total, last: 0, raf: 0 };
  state.resultCountdown = rc;
  const step = (now) => {
    if (state.resultCountdown !== rc) return;
    if (!rc.last) rc.last = now;
    // Cap dt so a backgrounded tab never skips a result unseen, and hold the
    // timer while a modal (replay / share card / settings) is open.
    const dt = Math.min(400, Math.max(0, now - rc.last));
    rc.last = now;
    if (!document.querySelector('.modal.open') && !document.hidden) rc.left = Math.max(0, rc.left - dt);
    els.res_countdown.textContent = String(Math.ceil(rc.left / 1000));
    els.res_autobar.style.width = `${clamp((rc.left / rc.total) * 100, 0, 100)}%`;
    if (rc.left <= 0) {
      stopResultCountdown();
      goAttract();
      return;
    }
    rc.raf = requestAnimationFrame(step);
  };
  rc.raf = requestAnimationFrame(step);
}

function stopResultCountdown() {
  if (state.resultCountdown) cancelAnimationFrame(state.resultCountdown.raf);
  state.resultCountdown = null;
}

function resetResultCountdown() {
  if (state.screen !== 'result' || !state.run) return;
  const h = state.run.hotseat;
  if (h && h.stage === 'p2turn') return;   // 2P Hotseat hand-off: hold until PLAYER 2 starts
  startResultCountdown(25);
}

function saveResultTag() {
  if (!state.run) return;
  const tag = sanitizeTag(els.res_tag_input.value);
  state.run.entry.tag = tag;
  state.board = updateEntryTag(state.run.entry.id, tag);
  runBoardIntegrity();
  els.res_tagpill.textContent = tag;
  els.res_tag_input.value = tag === 'GUEST' ? '' : tag;
  toast(`TAG SAVED · ${tag}`);
  state.sfx.ui();
}

// -------------------------------------------------------------------- board

function renderBoard() {
  renderIntegrityUI();
  const day = state.boardTab === 'today' ? dayKey() : null;
  const list = topEntries(state.board, BOARD_SHOW, day);
  els.board_empty.hidden = list.length > 0;
  els.board_list.innerHTML = list.map((e, i) => {
    const tier = tierFor(e.score);
    const b = e.breakdown || {};
    const canReplay = Array.isArray(e.inputs) && e.inputs.length > 0;
    const me = state.run && state.run.entry.id === e.id;
    return `<li class="board-row${i === 0 ? ' rank-1' : ''}${me ? ' me' : ''}" data-id="${escapeHtml(e.id)}">
      <div class="rank">${i + 1}</div>
      <div class="tag">${escapeHtml(e.tag)}<small>${dayKey(e.ts)} · ${timeAgo(e.ts)}</small></div>
      <div class="meta"><span class="tier-dot" style="background:${tier.color}"></span>${escapeHtml(tier.name)} · FLICK <b>${fmt(b.flick?.score)}</b> · REACT <b>${fmt(b.react?.score)}</b> · STEAL <b>${fmt(b.steal?.score)}</b></div>
      <div class="score">${fmt(e.score)}</div>
      <button class="replay-btn" type="button" data-replay="${escapeHtml(e.id)}" title="Watch replay" aria-label="Watch replay of ${escapeHtml(e.tag)}" ${canReplay ? '' : 'disabled'}>▶</button>
    </li>`;
  }).join('');
}

function setBoardTab(tab) {
  state.boardTab = tab === 'today' ? 'today' : 'all';
  for (const b of document.querySelectorAll('.board-tabs .tab')) {
    const active = b.dataset.tab === state.boardTab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  }
  renderBoard();
}

// -------------------------------------------------------------------- display

function startDisplay() {
  stopDisplay();
  state.display = {
    seen: new Set(state.board.entries.map(e => e.id)),
    clock: setInterval(updateClock, 1000),
    toastTimer: null,
  };
  updateClock();
  renderDisplay(null);
}

function stopDisplay() {
  if (state.display) {
    clearInterval(state.display.clock);
    if (state.display.toastTimer) clearTimeout(state.display.toastTimer);
  }
  state.display = null;
  els.display_toast.classList.remove('show');
}

function updateClock() {
  if (!els.display_clock) return;
  const d = new Date();
  els.display_clock.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function renderDisplay(freshId) {
  const top = topEntries(state.board, 10);
  const todayCount = topEntries(state.board, 999, dayKey()).length;
  const rep = state.integrity;
  const verifiedNote = rep ? ` · ${rep.verified}/${rep.checked} VERIFIED` : '';
  els.display_day.textContent = `· ${todayCount} RUN${todayCount === 1 ? '' : 'S'} TODAY${verifiedNote}`;
  els.display_empty.hidden = top.length > 0;
  els.display_list.innerHTML = top.map((e, i) => {
    const tier = tierFor(e.score);
    return `<li class="d-row${i === 0 ? ' rank-1' : ''}${e.id === freshId ? ' fresh' : ''}" data-id="${escapeHtml(e.id)}">
      <div class="d-rank">${i + 1}</div>
      <div class="d-tag">${escapeHtml(e.tag)}<small>${dayKey(e.ts)} · ${timeAgo(e.ts)}</small></div>
      <div class="d-tier" style="color:${tier.color}">${escapeHtml(tier.name)}</div>
      <div class="d-score">${fmt(e.score)}</div>
    </li>`;
  }).join('');

  const hero = top[0];
  if (hero) {
    const tier = tierFor(hero.score);
    const b = hero.breakdown || {};
    els.display_hero_tag.textContent = hero.tag;
    els.display_hero_score.textContent = fmt(hero.score);
    els.display_hero_tier.textContent = tier.name;
    els.display_hero_tier.style.background = tier.color;
    els.display_hero_break.innerHTML = `
      <span>FLICK <b>${fmt(b.flick?.score)}</b> · ACC ${Math.round((b.flick?.accuracy || 0) * 100)}%</span>
      <span>REACT <b>${fmt(b.react?.score)}</b> · ${b.react?.avgMs ?? '—'} ms avg</span>
      <span>STEAL <b>${fmt(b.steal?.score)}</b> · ${b.steal?.perfects ?? 0} perfect</span>`;
  } else {
    els.display_hero_tag.textContent = '—';
    els.display_hero_score.textContent = '0';
    els.display_hero_tier.textContent = 'ROOKIE';
    els.display_hero_tier.style.background = '#6f829c';
    els.display_hero_break.innerHTML = '';
  }
}

function showDisplayToast(text) {
  els.display_toast.textContent = text;
  els.display_toast.classList.add('show');
  if (state.display) {
    if (state.display.toastTimer) clearTimeout(state.display.toastTimer);
    state.display.toastTimer = setTimeout(() => els.display_toast.classList.remove('show'), 3600);
  }
}

function handleDisplayUpdate() {
  if (!state.display) return;
  const prevSeen = state.display.seen;
  const fresh = state.board.entries.find(e => !prevSeen.has(e.id));
  state.display.seen = new Set(state.board.entries.map(e => e.id));
  renderDisplay(fresh ? fresh.id : null);
  if (fresh) showDisplayToast(`NEW ENTRY · ${fresh.tag} · ${fmt(fresh.score)}`);
}

function openDisplayWindow() {
  state.sfx.ui();
  let w;
  try { w = window.open('./?display=1', 'cra-display', 'popup=yes,width=1440,height=810'); } catch (e) { w = null; }
  if (w) {
    try { w.focus(); } catch (e) { /* ignore */ }
    toast('BOOTH DISPLAY OPENED IN A NEW WINDOW');
  } else {
    history.replaceState(null, '', '?display=1');
    showScreen('display');
  }
}

function exitDisplay() {
  if (window.opener) {
    try { window.close(); return; } catch (e) { /* fall through */ }
  }
  history.replaceState(null, '', location.pathname);
  showScreen('attract');
}

// --------------------------------------------------------------------- replay

function openReplay(entry) {
  if (!entry || !Array.isArray(entry.inputs) || entry.inputs.length === 0) {
    toast('THIS RUN HAS NO REPLAY DATA');
    return;
  }
  if (state.replay) closeReplay();
  closeAllModals();

  const renderer = new ArenaRenderer(els.replay_canvas);
  renderer.setPalette(state.settings.colorBlind ? 'cb' : 'default');
  renderer.reducedMotion = !!state.settings.reducedMotion;
  const engine = new ArenaEngine(entry.seed);
  const inputs = entry.inputs.map(decodeInput);

  const rp = {
    entry, engine, renderer, inputs, idx: 0, rt: 0, lastPerf: 0, raf: 0, paused: false, ended: false, verified: null,
  };
  state.replay = rp;

  els.replay_title.textContent = `${entry.tag} · ${fmt(entry.score)}`;
  els.replay_seed.textContent = String(entry.seed);
  els.replay_pause.textContent = 'PAUSE';
  els.replay_overlay.innerHTML = '';
  openModal('modal-replay');
  requestAnimationFrame(() => {
    renderer.resize();
    if (state.replay === rp) rp.raf = requestAnimationFrame(loop);
  });

  function loop(perf) {
    if (state.replay !== rp) return;
    if (!rp.lastPerf) rp.lastPerf = perf;
    const dt = Math.min(100, perf - rp.lastPerf);
    rp.lastPerf = perf;

    if (!rp.paused) {
      const target = rp.rt + dt;
      while (rp.idx < rp.inputs.length && rp.inputs[rp.idx].t <= target) {
        const inp = rp.inputs[rp.idx++];
        rp.rt = Math.max(rp.rt, inp.t);
        const evs = engine.input(inp.t, inp);
        if (inp.kind === 'pointer') renderer.replayPointer(inp.x, inp.y, inp.t);
        for (const ev of evs) renderer.onEvent(ev);
      }
      rp.rt = target;
      const evs = engine.step(rp.rt);
      for (const ev of evs) renderer.onEvent(ev);

      if (engine.completed && rp.rt > engine.endT + 650) {
        rp.ended = true;
        rp.paused = true;
        const finalScore = engine.summary().score;
        rp.verified = finalScore === entry.score;
        els.replay_pause.textContent = '↺ PLAY AGAIN';
        els.replay_overlay.innerHTML = `<div class="callout">
          <div class="k">${rp.verified ? 'REPLAY VERIFIED ✓' : 'REPLAY FINISHED'}</div>
          <div class="big${rp.verified ? '' : ' red'}">${fmt(finalScore)}</div>
          <div class="tip">${escapeHtml(tierFor(finalScore).name)} · ${escapeHtml(entry.tag)} · SEED ${entry.seed}</div>
        </div>`;
      }
    }
    renderer.render(engine, rp.rt, { replay: true });
    rp.raf = requestAnimationFrame(loop);
  }
}

function toggleReplayPause() {
  const rp = state.replay;
  if (!rp) return;
  if (rp.ended) { restartReplay(); return; }
  rp.paused = !rp.paused;
  rp.lastPerf = 0;
  els.replay_pause.textContent = rp.paused ? 'RESUME' : 'PAUSE';
  state.sfx.ui();
}

function restartReplay() {
  const rp = state.replay;
  if (!rp) return;
  rp.engine = new ArenaEngine(rp.entry.seed);
  rp.idx = 0;
  rp.rt = 0;
  rp.lastPerf = 0;
  rp.paused = false;
  rp.ended = false;
  rp.verified = null;
  rp.renderer.reset();
  els.replay_pause.textContent = 'PAUSE';
  els.replay_overlay.innerHTML = '';
}

function closeReplay() {
  const rp = state.replay;
  if (!rp) return;
  state.replay = null;
  cancelAnimationFrame(rp.raf);
  if (rp.renderer && rp.renderer._ro) rp.renderer._ro.disconnect();
  els.replay_overlay.innerHTML = '';
}
function skipReplay() {
  const rp = state.replay;
  if (!rp || rp.ended) return;
  // Fast-forward the virtual clock: the loop feeds every remaining recorded
  // input at its exact timestamp, then the engine resolves the run end.
  rp.paused = false;
  rp.rt = Math.max(rp.rt, 120000);
  rp.lastPerf = 0;
  els.replay_pause.textContent = 'PAUSE';
  state.sfx.ui();
}

// ---------------------------------------------------------------------- share

async function openShare() {
  if (!state.run) return;
  const e = state.run.entry;
  state.sfx.ui();
  const url = shareUrlFor(e);
  const data = {
    tag: e.tag,
    score: e.score,
    tier: tierFor(e.score),
    flick: e.breakdown.flick,
    react: e.breakdown.react,
    steal: e.breakdown.steal,
    ts: e.ts,
    seed: e.seed,
    url,
    daily: isDailySeed(e.seed, dayKey(e.ts)),
  };
  try {
    await Promise.all([
      document.fonts.load('800 100px "Barlow Condensed"'),
      document.fonts.load('600 24px "Barlow Condensed"'),
      document.fonts.load('600 24px "JetBrains Mono"'),
      document.fonts.load('700 26px "JetBrains Mono"'),
    ]);
  } catch (err) { /* fonts fall back gracefully */ }

  await drawShareCard(els.share_canvas, data);
  const blob = await cardBlob(els.share_canvas);
  if (state.shareUrl) URL.revokeObjectURL(state.shareUrl);
  state.shareBlob = blob;
  state.shareUrl = URL.createObjectURL(blob);
  state.shareFile = new File([blob], `cloud9-reflex-arena-${e.tag}-${e.score}.png`, { type: 'image/png' });
  els.share_preview.src = state.shareUrl;
  els.share_link.textContent = url;
  const canNative = typeof navigator.canShare === 'function' && navigator.canShare({ files: [state.shareFile] });
  els.share_native.hidden = !canNative;
  openModal('modal-share');
}

function downloadShare() {
  if (!state.shareUrl || !state.run) return;
  const e = state.run.entry;
  const a = document.createElement('a');
  a.href = state.shareUrl;
  a.download = `cloud9-reflex-arena-${e.tag}-${e.score}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast('SHARE CARD DOWNLOADED');
}

async function nativeShare() {
  if (!state.shareFile || !state.run) return;
  const e = state.run.entry;
  try {
    await navigator.share({
      files: [state.shareFile],
      title: 'Cloud9 Reflex Arena',
      text: `I scored ${fmt(e.score)} (${tierFor(e.score).name}) in Cloud9 Reflex Arena — beat it: ${shareUrlFor(e)}`,
    });
  } catch (err) { /* user cancelled */ }
}

// -------------------------------------------------------------------- modals

function openModal(id) {
  const m = $(id);
  if (!m) return;
  m.classList.add('open');
  document.body.classList.add('modal-open');
}

function closeModal(id) {
  const m = $(id);
  if (!m) return;
  m.classList.remove('open');
  if (!document.querySelector('.modal.open')) document.body.classList.remove('modal-open');
  if (id === 'modal-replay') closeReplay();
}

function closeAllModals() {
  for (const m of document.querySelectorAll('.modal.open')) m.classList.remove('open');
  document.body.classList.remove('modal-open');
}

function openConfirm({ title, text, okLabel = 'CONFIRM', onOk }) {
  els.confirm_title.textContent = title;
  els.confirm_text.textContent = text;
  els.confirm_ok.textContent = okLabel;
  state.confirmAction = onOk;
  openModal('modal-confirm');
}

function doExportCsv() {
  const csv = exportCsv(state.board);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cloud9-reflex-arena-results-${dayKey()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('CSV EXPORTED');
}

// ------------------------------------------------- booth soak test (v1.3)

function loadSoak() {
  try {
    const r = JSON.parse(localStorage.getItem(STORAGE_KEYS.soak) || 'null');
    if (r && typeof r.runs === 'number' && typeof r.pass === 'boolean') state.soak = r;
  } catch (e) { state.soak = null; }
}

function saveSoak(report) {
  try { localStorage.setItem(STORAGE_KEYS.soak, JSON.stringify(report)); } catch (e) { /* ignore */ }
}

function renderSoak() {
  const r = state.soak;
  if (!els.soak_status) return;
  if (!r) { els.soak_status.hidden = true; els.soak_status.textContent = ''; return; }
  els.soak_status.hidden = false;
  els.soak_status.dataset.pass = String(!!r.pass);
  els.soak_status.textContent = soakLine(r);
}

// ------------------------------------------- verified board + booth stats (v1.4)

// Re-simulate every saved run and flag any score whose replay does not match.
// Flagged entries get `tampered = true` in memory only (never written back to
// storage) and are excluded from rankings, ghosts, the display and CSV export.
function applyIntegrityFlags(report) {
  const flagged = new Set((report.flagged || []).map(f => f.id));
  for (const e of state.board.entries) {
    if (flagged.has(e.id)) e.tampered = true;
    else if (e.tampered) delete e.tampered;
  }
}

function runBoardIntegrity() {
  const rep = verifyBoard(state.board);
  state.integrity = rep;
  applyIntegrityFlags(rep);
  renderIntegrityUI();
  return rep;
}

function renderIntegrityUI() {
  const rep = state.integrity;
  if (els.board_integrity) {
    els.board_integrity.hidden = !rep;
    if (rep) {
      els.board_integrity.textContent = integrityLine(rep);
      els.board_integrity.dataset.pass = String(!!rep.pass);
    }
  }
  if (els.integrity_status) {
    els.integrity_status.hidden = !rep;
    if (rep) {
      els.integrity_status.dataset.pass = String(!!rep.pass);
      els.integrity_status.textContent = `${integrityLine(rep)} · ${rep.checked} RUNS RE-SIMULATED IN ${rep.ms} ms`;
    }
  }
  if (els.booth_stats) {
    els.booth_stats.hidden = false;
    els.booth_stats.textContent = boothStatsLine(boothStats(state.board, dayKey()));
  }
}

// Staff button: runs N consecutive full bot runs through the real engine and
// verifies every replay. 500 runs take well under a second on a laptop, so it
// runs inline after one paint with a "RUNNING…" state shown first.
async function runBoothSoak(runs = SOAK_DEFAULT_RUNS) {
  if (state.soakBusy) return null;
  state.soakBusy = true;
  if (els.set_soak) { els.set_soak.disabled = true; els.set_soak.textContent = 'RUNNING…'; }
  if (els.soak_status) { els.soak_status.hidden = false; els.soak_status.dataset.pass = 'running'; els.soak_status.textContent = `RUNNING ${runs} CONSECUTIVE BOT RUNS THROUGH THE REAL ENGINE…`; }
  await new Promise((resolve) => setTimeout(resolve, 30));
  let report = null;
  try {
    report = runSoak({ runs });
    state.soak = report;
    saveSoak(report);
  } catch (err) {
    if (els.soak_status) els.soak_status.textContent = 'SOAK ERROR: ' + String((err && err.message) || err);
  }
  state.soakBusy = false;
  if (els.set_soak) { els.set_soak.disabled = false; els.set_soak.textContent = 'RUN SOAK TEST'; }
  renderSoak();
  if (report) state.sfx.ui();
  return report;
}

function toggleFullscreen() {
  const doc = document;
  if (!doc.fullscreenElement) {
    const el = doc.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => toast('FULLSCREEN NOT AVAILABLE'));
  } else if (doc.exitFullscreen) {
    doc.exitFullscreen().catch(() => {});
  }
}

function toast(msg, ms = 2200) {
  if (!els.toast) return;
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
}

// ------------------------------------------------------------------- initials

function buildInitialsGrid() {
  if (!els.initials_grid) return;
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  els.initials_grid.innerHTML = letters.map(ch =>
    `<button type="button" data-letter="${ch}" aria-label="Letter ${ch}">${ch}</button>`).join('');
}

function openInitials(target) {
  state.initials.target = target;
  const cur = target === 'result' ? (state.run ? state.run.entry.tag : '') : (els.tag_input ? els.tag_input.value : '');
  const clean = sanitizeTag(cur);
  state.initials.value = clean === 'GUEST' ? '' : clean.slice(0, 3);
  renderInitials();
  openModal('modal-initials');
}

function renderInitials() {
  const v = state.initials.value;
  const slots = els.initials_slots.querySelectorAll('.init-slot');
  slots.forEach((slot, i) => {
    slot.textContent = v[i] || '·';
    slot.classList.toggle('filled', !!v[i]);
    slot.classList.toggle('active', i === v.length);
  });
  els.initials_ok.disabled = v.length === 0;
}

function initialsPress(letter) {
  if (state.initials.value.length >= 3) return;
  state.initials.value += letter;
  state.sfx.ui();
  renderInitials();
}

function initialsDel() {
  state.initials.value = state.initials.value.slice(0, -1);
  state.sfx.ui();
  renderInitials();
}

function applyInitials() {
  const tag = state.initials.value;
  if (!tag) return;
  if (state.initials.target === 'result') {
    if (!state.run) return;
    els.res_tag_input.value = tag;
    saveResultTag();
  } else {
    els.tag_input.value = tag;
    state.sfx.ui();
  }
  closeModal('modal-initials');
}

// -------------------------------------------------------------- attract demo

function clearIdleDemo() {
  if (state.idleTimer) clearTimeout(state.idleTimer);
  state.idleTimer = null;
}

function resetIdleDemo() {
  clearIdleDemo();
  if (state.screen !== 'attract' || state.demo) return;
  state.idleTimer = setTimeout(maybeStartDemo, IDLE_DEMO_MS);
}

function maybeStartDemo() {
  state.idleTimer = null;
  if (state.screen !== 'attract' || state.demo) return;
  if (document.querySelector('.modal.open') || document.hidden) { resetIdleDemo(); return; }
  startDemo();
}

function startDemo() {
  if (state.demo) return;
  if (!state.demoRenderer) state.demoRenderer = new ArenaRenderer(els.demo_canvas);
  const renderer = state.demoRenderer;
  renderer.setPalette(state.settings.colorBlind ? 'cb' : 'default');
  renderer.reset();
  const daily = state.settings.dailySeed !== false;
  const seed = daily ? dailySeed(dayKey()) : randomSeed();
  els.demo_course.textContent = daily ? "TODAY'S COURSE" : 'OPEN COURSE';
  els.demo_score.textContent = '0';
  els.demo_overlay.innerHTML = '';
  els.attract_demo.hidden = false;
  state.demo = {
    engine: new ArenaEngine(seed),
    bot: new LiveBot(seed, DEMO_PROFILE),
    renderer, seed, t0: performance.now(), raf: 0, overlayKey: '', score: 0,
  };
  requestAnimationFrame(() => {
    renderer.resize();
    if (state.demo) state.demo.raf = requestAnimationFrame(demoLoop);
  });
}

function restartDemoRun() {
  const d = state.demo;
  if (!d) return;
  d.seed = state.settings.dailySeed !== false ? dailySeed(dayKey()) : randomSeed();
  d.engine = new ArenaEngine(d.seed);
  d.bot = new LiveBot(d.seed, DEMO_PROFILE);
  d.renderer.reset();
  d.t0 = performance.now();
  d.overlayKey = '';
  d.score = 0;
  els.demo_overlay.innerHTML = '';
  els.demo_score.textContent = '0';
  d.raf = requestAnimationFrame(demoLoop);
}

function setDemoOverlay(html) {
  const d = state.demo;
  if (!d || d.overlayKey === html) return;
  d.overlayKey = html;
  els.demo_overlay.innerHTML = html;
}

function handleDemoEvents(evs) {
  const d = state.demo;
  if (!d) return;
  for (const ev of evs) {
    d.renderer.onEvent(ev);
    const c = calloutFor(ev);
    if (c) setDemoOverlay(c.html);
  }
}

function demoLoop(now) {
  const d = state.demo;
  if (!d) return;
  const t = Math.max(0, now - d.t0);
  const evs = d.engine.step(t);
  if (evs.length) handleDemoEvents(evs);
  d.bot.observe(d.engine);
  const inp = d.bot.due(t);
  if (inp) {
    const more = d.engine.input(t, { kind: inp.kind, x: inp.x, y: inp.y });
    if (more.length) handleDemoEvents(more);
  }
  d.renderer.render(d.engine, t, { ghost: false });
  const score = d.engine.totalScore();
  if (score !== d.score) {
    d.score = score;
    els.demo_score.textContent = fmt(score);
  }
  if (d.engine.completed && t > d.engine.endT + 1700) {
    restartDemoRun();
    return;
  }
  d.raf = requestAnimationFrame(demoLoop);
}

function stopDemo() {
  const d = state.demo;
  if (!d) return;
  state.demo = null;
  cancelAnimationFrame(d.raf);
  els.attract_demo.hidden = true;
  els.demo_overlay.innerHTML = '';
  d.renderer.reset();
}

// --------------------------------------------------------------------- events

function bindEvents() {
  // attract
  els.btn_start.addEventListener('click', () => startRun());
  els.btn_sound.addEventListener('click', toggleSound);
  els.btn_sound_g.addEventListener('click', toggleSound);
  els.btn_fullscreen.addEventListener('click', toggleFullscreen);
  els.btn_settings.addEventListener('click', () => { state.sfx.ui(); renderIntegrityUI(); openModal('modal-settings'); });
  els.btn_board_a.addEventListener('click', () => { state.sfx.ui(); showScreen('board'); });
  els.btn_display_a.addEventListener('click', openDisplayWindow);
  els.btn_display_b.addEventListener('click', openDisplayWindow);
  els.btn_daily.addEventListener('click', toggleDailySeed);
  els.btn_hotseat.addEventListener('click', toggleHotseat);
  els.btn_tv_a.addEventListener('click', toggleTvMode);
  els.btn_initials.addEventListener('click', () => { state.sfx.ui(); openInitials('attract'); });
  els.btn_initials_r.addEventListener('click', () => { state.sfx.ui(); openInitials('result'); });
  els.initials_grid.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-letter]');
    if (b) initialsPress(b.getAttribute('data-letter'));
  });
  els.initials_del.addEventListener('click', initialsDel);
  els.initials_clear.addEventListener('click', () => { state.initials.value = ''; state.sfx.ui(); renderInitials(); });
  els.initials_ok.addEventListener('click', applyInitials);

  // idle auto-play demo: any activity on the attract screen resets the timer
  const activity = () => {
    if (state.demo) stopDemo();
    if (state.screen === 'attract') resetIdleDemo();
  };
  for (const evt of ['pointerdown', 'keydown', 'input', 'focusin']) {
    document.addEventListener(evt, activity, true);
  }

  // game
  els.arena_canvas.addEventListener('pointerdown', onArenaPointer);
  els.arena_canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  els.btn_home_g.addEventListener('click', () => goAttract());
  // STRIKE button (bottom thumb zone): respond on pointerdown for a precise
  // timing input, recorded exactly like a SPACE press so replays rebuild it.
  els.btn_strike.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (els.btn_strike.hidden) return;
    gameKeyInput(e);
  });
  els.btn_strike.addEventListener('click', (e) => {
    e.preventDefault();
    // Keyboard activation (Enter) arrives as a click with detail 0; pointer
    // presses were already handled on pointerdown above.
    if (e.detail === 0 && !els.btn_strike.hidden) gameKeyInput(e);
  });

  // result
  els.btn_again.addEventListener('click', () => {
    if (state.hotseat.on && state.hotseat.stage === 'p2turn') startP2Run();
    else startRun();
  });
  els.btn_replay.addEventListener('click', () => {
    if (!state.run) return;
    state.sfx.ui();
    openReplay(state.run.entry);
  });
  els.btn_share.addEventListener('click', openShare);
  els.btn_board_r.addEventListener('click', () => { state.sfx.ui(); showScreen('board'); });
  els.btn_home_r.addEventListener('click', () => { state.sfx.ui(); goAttract(); });
  els.btn_tag_save.addEventListener('click', saveResultTag);
  els.res_tag_input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveResultTag(); } });

  // board
  els.btn_board_back.addEventListener('click', () => { state.sfx.ui(); goAttract(); });
  els.btn_play_b.addEventListener('click', () => startRun());
  els.btn_clear_board.addEventListener('click', () => {
    state.sfx.ui();
    openConfirm({
      title: 'Reset leaderboard?',
      text: `This erases all ${state.board.entries.length} saved scores and replays on this device. It cannot be undone.`,
      okLabel: 'RESET',
      onOk: () => {
        state.board = clearBoard();
        state.run = null;
        runBoardIntegrity();
        renderBoard();
        renderAttract();
        toast('LEADERBOARD RESET');
      },
    });
  });
  for (const tabBtn of document.querySelectorAll('.board-tabs .tab')) {
    tabBtn.addEventListener('click', () => { state.sfx.ui(); setBoardTab(tabBtn.dataset.tab); });
  }
  els.board_list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-replay]');
    if (!btn) return;
    const id = btn.getAttribute('data-replay');
    const entry = state.board.entries.find(x => x.id === id);
    if (entry) openReplay(entry);
  });

  // display
  els.btn_display_exit.addEventListener('click', exitDisplay);

  // replay modal
  els.replay_pause.addEventListener('click', toggleReplayPause);
  els.replay_restart.addEventListener('click', restartReplay);
  els.replay_skip.addEventListener('click', skipReplay);

  // share modal
  els.share_download.addEventListener('click', downloadShare);
  els.share_native.addEventListener('click', nativeShare);

  // settings modal
  els.set_sound.addEventListener('click', toggleSound);
  els.set_motion.addEventListener('click', () => {
    state.settings.reducedMotion = !state.settings.reducedMotion;
    applySettings();
    saveSettings();
  });
  els.set_fullscreen.addEventListener('click', toggleFullscreen);
  els.set_tv.addEventListener('click', toggleTvMode);
  if (els.set_cb) els.set_cb.addEventListener('click', toggleColorBlind);
  if (els.set_verify) els.set_verify.addEventListener('click', () => {
    const rep = runBoardIntegrity();
    state.sfx.ui();
    toast(rep.pass ? `BOARD VERIFIED · ${rep.verified}/${rep.checked}` : `BOARD CHECK · ${rep.tampered} TAMPERED HIDDEN`);
  });
  els.set_display.addEventListener('click', () => { closeModal('modal-settings'); openDisplayWindow(); });
  els.set_export.addEventListener('click', doExportCsv);
  if (els.set_soak) els.set_soak.addEventListener('click', () => runBoothSoak());
  els.set_reset.addEventListener('click', () => {
    closeModal('modal-settings');
    els.btn_clear_board.click();
  });

  // confirm modal
  els.confirm_cancel.addEventListener('click', () => { state.confirmAction = null; closeModal('modal-confirm'); });
  els.confirm_ok.addEventListener('click', () => {
    const fn = state.confirmAction;
    state.confirmAction = null;
    closeModal('modal-confirm');
    if (typeof fn === 'function') fn();
  });

  // generic modal close buttons & backdrop click
  for (const btn of document.querySelectorAll('[data-close]')) {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close')));
  }
  for (const modal of document.querySelectorAll('.modal')) {
    modal.addEventListener('pointerdown', (e) => {
      if (e.target === modal) closeModal(modal.id);
    });
  }

  // result countdown: any interaction gives the player more time on the result screen
  els.screen_result.addEventListener('pointerdown', () => resetResultCountdown());
  els.screen_result.addEventListener('keydown', () => resetResultCountdown());

  // keyboard
  window.addEventListener('keydown', (e) => {
    const tgt = e.target;
    const tagName = (tgt && tgt.tagName) || '';
    const typing = tagName === 'INPUT' || tagName === 'TEXTAREA' || (tgt && tgt.isContentEditable);

    // On-screen initials picker accepts the keyboard too
    if (document.getElementById('modal-initials').classList.contains('open') && !typing) {
      if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); initialsPress(e.key.toUpperCase()); return; }
      if (e.key === 'Backspace') { e.preventDefault(); initialsDel(); return; }
      if (e.key === 'Enter') { e.preventDefault(); applyInitials(); return; }
    }

    if (e.key === 'Escape') {
      const open = document.querySelector('.modal.open');
      if (open) { closeModal(open.id); return; }
      if (state.screen === 'display') { exitDisplay(); return; }
      if (state.screen === 'board') { goAttract(); return; }
      if (state.screen === 'game') { goAttract(); return; }
      return;
    }
    if (typing) {
      if (e.key === 'Enter') {
        if (tgt.id === 'tag-input') { e.preventDefault(); tgt.blur(); startRun(); }
      }
      return;
    }
    if (e.key === 'm' || e.key === 'M') { toggleSound(); return; }
    if (e.key === 'f' || e.key === 'F') { toggleFullscreen(); return; }

    if (state.screen === 'game') {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) gameKeyInput(e);
      }
      return;
    }
    if (state.screen === 'attract' && e.key === 'Enter') {
      e.preventDefault();
      startRun();
    } else if (state.screen === 'result' && e.key === 'Enter' && !document.querySelector('.modal.open')) {
      e.preventDefault();
      startRun();
    } else if (state.screen === 'board' && e.key === 'Enter' && !document.querySelector('.modal.open')) {
      e.preventDefault();
      startRun();
    }
  });

  // keep board in sync across tabs (booth display on a second monitor)
  onBoardChange(() => {
    state.board = loadBoard();
    runBoardIntegrity();
    if (state.screen === 'attract') renderAttract();
    else if (state.screen === 'board') renderBoard();
    else if (state.screen === 'display') handleDisplayUpdate();
  });

}

// ---------------------------------------------------------------------- boot

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const okProtocol = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!okProtocol) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

function boot() {
  loadSettings();
  state.board = loadBoard();
  loadSoak();
  state.renderer = new ArenaRenderer(els.arena_canvas);
  state.renderer.reducedMotion = !!state.settings.reducedMotion;
  buildModeCards();
  buildInitialsGrid();
  bindEvents();
  renderAttract();
  applySettings();
  renderSoak();
  runBoardIntegrity();

  const params = new URLSearchParams(location.search);
  // 16:9 TV layout can be requested by link as well as by the settings toggle.
  if (params.get('tv') === '1' || params.get('tv') === 'true') {
    state.settings.tvMode = true;
    saveSettings();
    applySettings();
  }
  if (params.get('cb') === '1' || params.get('cb') === 'true') {
    state.settings.colorBlind = true;
    saveSettings();
    applySettings();
  }
  const isDisplay = params.get('display') === '1' || params.get('display') === 'true';
  if (isDisplay) {
    showScreen('display');
  } else {
    showScreen('attract');
    const qtag = params.get('tag');
    if (qtag) {
      const t = sanitizeTag(qtag);
      els.tag_input.value = t === 'GUEST' ? '' : t;
    }
    const challenge = parseChallenge(location.search);
    if (challenge && challenge.score !== null) {
      els.challenge_banner.hidden = false;
      const who = challenge.tag ? `<b>${escapeHtml(challenge.tag)}</b> SCORED` : 'SOMEONE SCORED';
      els.challenge_banner.innerHTML = `<span class="k">CHALLENGE LINK</span> ${who} <b>${fmt(challenge.score)}</b> ON THIS COURSE — BEAT IT ▸`;
    }
  }

  registerServiceWorker();

  // Small debug / automation surface used by tests/e2e.py and tools/simulate.py.
  window.__CRA__ = {
    version: APP_VERSION,
    getScreen: () => state.screen,
    getEngine: () => state.engine,
    getRenderer: () => state.renderer,
    getRun: () => state.run,
    getBoard: () => state.board,
    getReplay: () => state.replay,
    getSettings: () => state.settings,
    getDaily: () => ({ seed: dailySeed(dayKey()), ghost: ghostForDay(state.board, dayKey()), dailyMode: state.settings.dailySeed !== false }),
    getGhost: () => (state.ghost ? { tag: state.ghost.entry.tag, score: state.ghost.runner.score(), entryScore: state.ghost.entry.score, label: state.ghost.label || 'GHOST' } : null),
    getHotseat: () => ({
      on: state.hotseat.on,
      stage: state.hotseat.stage,
      role: state.runRole,
      seed: state.hotseat.seed,
      p1: state.hotseat.p1 ? { tag: state.hotseat.p1.tag, score: state.hotseat.p1.score, seed: state.hotseat.p1.seed } : null,
      p2: state.hotseat.p2 ? { tag: state.hotseat.p2.tag, score: state.hotseat.p2.score, seed: state.hotseat.p2.seed } : null,
      last: state.hotseat.last ? { verdict: state.hotseat.last.verdict.text, winner: state.hotseat.last.verdict.winner, delta: state.hotseat.last.verdict.delta } : null,
    }),
    getTelemetry: () => ({ last: state.lastTelemetry, soak: state.soak }),
    getIntegrity: () => state.integrity,
    verifyBoard: () => runBoardIntegrity(),
    getBoothStats: () => boothStats(state.board, dayKey()),
    getPalette: () => (state.renderer ? state.renderer.palette.key : null),
    toggleColorBlind,
    runSoak: (opts) => runSoak(opts),
    runBoothSoak: (n) => runBoothSoak(n || SOAK_DEFAULT_RUNS),
    getDemo: () => (state.demo ? { running: true, t: performance.now() - state.demo.t0, phase: state.demo.engine.phase, score: state.demo.score, seed: state.demo.seed } : { running: false }),
    openInitials,
    shareUrlFor,
    startRun,
    goAttract,
    showScreen,
    enterDisplay: () => { history.replaceState(null, '', '?display=1'); showScreen('display'); },
    openReplay,
    openShare,
    renderBoard,
    logicalToClient: (x, y) => state.renderer.logicalToClient(x, y),
    setTag: (t) => { els.tag_input.value = t; },
    flushSave: () => state.board,
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
