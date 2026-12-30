// Cloud9 Reflex Arena — application controller.
// Wires the deterministic engine, canvas renderer, synthesized audio,
// local leaderboard, instant replay, share card and booth display together.

import {
  APP_NAME, APP_VERSION, APP_URL, STORAGE_KEYS, BOARD_SHOW,
  FLICK, REACT, MODES, DEFAULT_SETTINGS, tierFor,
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
  'hud-round-num', 'hud-round-name', 'hud-progress-bar', 'hud-score', 'btn-sound-g', 'btn-home-g',
  'arena-wrap', 'arena-canvas', 'arena-overlay', 'combo-chip', 'hud-hint', 'hud-stats', 'btn-strike',
  'res-date', 'res-newbest', 'res-tier', 'res-score', 'res-rank', 'res-tagpill',
  'res-flick-score', 'res-flick-sub', 'res-react-score', 'res-react-sub', 'res-steal-score', 'res-steal-sub',
  'res-tag-input', 'btn-tag-save', 'btn-again', 'btn-replay', 'btn-share', 'btn-board-r', 'btn-home-r',
  'res-countdown', 'res-autobar',
  'btn-board-back', 'btn-display-b', 'btn-clear-board', 'board-list', 'board-empty', 'btn-play-b',
  'display-clock', 'display-day', 'display-list', 'display-empty', 'display-hero',
  'display-hero-tag', 'display-hero-score', 'display-hero-tier', 'display-hero-break',
  'btn-display-exit', 'display-toast',
  'modal-replay', 'replay-title', 'replay-canvas', 'replay-overlay', 'replay-restart', 'replay-pause', 'replay-skip', 'replay-seed',
  'modal-share', 'share-preview', 'share-download', 'share-native', 'share-canvas',
  'modal-settings', 'set-sound', 'set-motion', 'set-fullscreen', 'set-display', 'set-export', 'set-reset',
  'modal-confirm', 'confirm-title', 'confirm-text', 'confirm-ok', 'confirm-cancel',
  'toast',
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
  if (name === 'attract') renderAttract();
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
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ------------------------------------------------------------------- game loop

function startRun(opts = {}) {
  state.sfx.unlock();
  state.sfx.start();
  if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();

  const rawTag = els.tag_input ? els.tag_input.value : '';
  state.runTag = sanitizeTag(rawTag);

  let seed = opts.seed;
  if (!seed) {
    const params = new URLSearchParams(location.search);
    const q = params.get('seed');
    seed = q !== null && q !== '' ? (Number(q) >>> 0) || 1 : randomSeed();
  }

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

  showScreen('game');
  state.renderer.resize();
  state.t0 = performance.now();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(tick);
}

function tick(now) {
  if (state.screen !== 'game' || !state.engine) return;
  const t = Math.max(0, now - state.t0);
  const evs = state.engine.step(t);
  if (evs.length) handleGameEvents(evs);
  state.renderer.render(state.engine, t);
  updateLiveHud(t);
  if (state.engine.completed && t > state.engine.endT + 850) {
    finishRun();
    return;
  }
  state.raf = requestAnimationFrame(tick);
}

function onArenaPointer(e) {
  if (state.screen !== 'game' || !state.engine || state.engine.completed) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  const t = Math.max(0, performance.now() - state.t0);
  const pt = state.renderer.clientToLogical(e.clientX, e.clientY);
  const evs = state.engine.input(t, { kind: 'pointer', x: pt.x, y: pt.y });
  if (evs.length) handleGameEvents(evs);
  vibrate(8);
}

function gameKeyInput() {
  if (state.screen !== 'game' || !state.engine || state.engine.completed) return;
  const t = Math.max(0, performance.now() - state.t0);
  const evs = state.engine.input(t, { kind: 'key' });
  if (evs.length) handleGameEvents(evs);
  vibrate(8);
}

function vibrate(ms) {
  if (state.settings.reducedMotion) return;
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ }
}

function handleGameEvents(evs) {
  for (const ev of evs) {
    state.sfx.onEvent(ev);
    state.renderer.onEvent(ev);
    switch (ev.type) {
      case 'transition':
        showTransition(ev.next);
        break;
      case 'round_start':
        clearOverlay();
        updateRoundHud(ev.mode);
        break;
      case 'target_hit':
      case 'miss_click':
      case 'target_expire':
        updateCombo();
        break;
      case 'react_wait':
        setOverlay(`<div class="callout react-wait">
          <div class="k">TRIAL ${ev.trial + 1} / ${REACT.trials}</div>
          <div class="big">HOLD…</div>
          <div class="tip">Click or press SPACE the instant it flashes GO</div>
        </div>`);
        break;
      case 'react_go':
        setOverlay('<div class="callout react-go"><div class="big">GO!</div></div>');
        vibrate(20);
        break;
      case 'react_hit':
        setOverlay(`<div class="callout react-result">
          <div class="big ms${ev.ms <= 200 ? ' gold' : ''}">${ev.ms} ms</div>
          <div class="big pts">+${ev.points} PTS</div>
        </div>`);
        break;
      case 'react_early':
        setOverlay('<div class="callout react-result"><div class="big red">TOO EARLY</div><div class="tip">0 pts — wait for the flash</div></div>');
        break;
      case 'react_timeout':
        setOverlay('<div class="callout react-result"><div class="big red">TIMEOUT</div><div class="tip">0 pts</div></div>');
        break;
      case 'steal_arm':
        clearOverlay();
        break;
      default:
        break;
    }
  }
}

function setOverlay(html) {
  if (state.overlayKey === html) return;
  state.overlayKey = html;
  els.arena_overlay.innerHTML = html;
}

function clearOverlay() {
  if (state.overlayKey === '') return;
  state.overlayKey = '';
  els.arena_overlay.innerHTML = '';
}

function closeOverlay() {
  state.overlayKey = '';
  els.arena_overlay.innerHTML = '';
}

function showTransition(next) {
  const m = MODES.find(x => x.key === next);
  if (!m) return;
  updateRoundHud(next);
  hideCombo();
  setOverlay(`<div class="callout transition">
    <div class="num">ROUND ${m.num} / 03</div>
    <div class="big">${m.name}</div>
    <div class="k">${m.tag}</div>
    <div class="tip">${m.blurb}</div>
  </div>`);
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
  state.run = { entry, summary, rank: result.rank, isBest: result.isBest, ts };
  showResult();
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

  showScreen('result');
  startResultCountdown(25);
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
  if (state.screen === 'result' && state.run) startResultCountdown(25);
}

function saveResultTag() {
  if (!state.run) return;
  const tag = sanitizeTag(els.res_tag_input.value);
  state.run.entry.tag = tag;
  state.board = updateEntryTag(state.run.entry.id, tag);
  els.res_tagpill.textContent = tag;
  els.res_tag_input.value = tag === 'GUEST' ? '' : tag;
  toast(`TAG SAVED · ${tag}`);
  state.sfx.ui();
}

// -------------------------------------------------------------------- board

function renderBoard() {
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
  els.display_day.textContent = `· ${todayCount} RUN${todayCount === 1 ? '' : 'S'} TODAY`;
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
  const data = {
    tag: e.tag,
    score: e.score,
    tier: tierFor(e.score),
    flick: e.breakdown.flick,
    react: e.breakdown.react,
    steal: e.breakdown.steal,
    ts: e.ts,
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
      text: `I scored ${fmt(e.score)} (${tierFor(e.score).name}) in Cloud9 Reflex Arena — ${APP_URL}`,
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

// --------------------------------------------------------------------- events

function bindEvents() {
  // attract
  els.btn_start.addEventListener('click', () => startRun());
  els.btn_sound.addEventListener('click', toggleSound);
  els.btn_sound_g.addEventListener('click', toggleSound);
  els.btn_fullscreen.addEventListener('click', toggleFullscreen);
  els.btn_settings.addEventListener('click', () => { state.sfx.ui(); openModal('modal-settings'); });
  els.btn_board_a.addEventListener('click', () => { state.sfx.ui(); showScreen('board'); });
  els.btn_display_a.addEventListener('click', openDisplayWindow);
  els.btn_display_b.addEventListener('click', openDisplayWindow);

  // game
  els.arena_canvas.addEventListener('pointerdown', onArenaPointer);
  els.arena_canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  els.btn_home_g.addEventListener('click', () => goAttract());
  // STRIKE button (bottom thumb zone): respond on pointerdown for a precise
  // timing input, recorded exactly like a SPACE press so replays rebuild it.
  els.btn_strike.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (els.btn_strike.hidden) return;
    gameKeyInput();
  });
  els.btn_strike.addEventListener('click', (e) => {
    e.preventDefault();
    // Keyboard activation (Enter) arrives as a click with detail 0; pointer
    // presses were already handled on pointerdown above.
    if (e.detail === 0 && !els.btn_strike.hidden) gameKeyInput();
  });

  // result
  els.btn_again.addEventListener('click', () => startRun());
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
  els.set_display.addEventListener('click', () => { closeModal('modal-settings'); openDisplayWindow(); });
  els.set_export.addEventListener('click', doExportCsv);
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
        if (!e.repeat) gameKeyInput();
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
  state.renderer = new ArenaRenderer(els.arena_canvas);
  state.renderer.reducedMotion = !!state.settings.reducedMotion;
  buildModeCards();
  bindEvents();
  renderAttract();
  applySettings();

  const params = new URLSearchParams(location.search);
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
