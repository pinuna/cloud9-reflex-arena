// Local-first booth leaderboard.
//
// Everything lives in localStorage so the game keeps working with no Wi-Fi
// at an event booth. Other tabs (for example the dedicated booth display on
// a second monitor) pick up changes instantly via BroadcastChannel and the
// localStorage `storage` event — still with zero network.

import { STORAGE_KEYS, BOARD_LIMIT, tierFor } from './config.js';

const CHANNEL_NAME = 'cra-booth';

export function sanitizeTag(raw) {
  const s = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  return s || 'GUEST';
}

/** Local calendar day key, e.g. 2026-12-30. */
export function dayKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function emptyBoard() {
  return { version: 1, entries: [] };
}

export function normalizeBoard(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.entries)) return emptyBoard();
  const entries = raw.entries.filter(e => e && typeof e === 'object' && Number.isFinite(Number(e.score)));
  return { version: 1, entries };
}

export function loadBoard(storage) {
  const st = storage || defaultStorage();
  if (!st) return emptyBoard();
  try {
    const raw = st.getItem(STORAGE_KEYS.board);
    if (!raw) return emptyBoard();
    return normalizeBoard(JSON.parse(raw));
  } catch (e) {
    return emptyBoard();
  }
}

function defaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    return null;
  }
}

function sortEntries(entries) {
  entries.sort((a, b) => (b.score - a.score) || (a.ts - b.ts));
  return entries;
}

export function saveBoard(board, storage) {
  const st = storage || defaultStorage();
  if (st) {
    try {
      st.setItem(STORAGE_KEYS.board, JSON.stringify(board));
    } catch (e) {
      // storage full or blocked — try dropping replays from the tail and retry once
      try {
        const slim = { version: 1, entries: board.entries.map((e, i) => (i < 20 ? e : { ...e, inputs: [] })) };
        st.setItem(STORAGE_KEYS.board, JSON.stringify(slim));
      } catch (e2) { /* give up silently; the game still plays */ }
    }
  }
  broadcastBoard();
  return board;
}

/**
 * Insert a run into the board.
 * @param {object} entry
 * @param {Storage} [storage]
 * @returns {{rank:number|null, board:object, isBest:boolean}}
 */
export function addEntry(entry, storage = undefined) {
  const board = loadBoard(storage);
  const prevBest = board.entries.length ? board.entries[0].score : 0;
  board.entries.push(entry);
  sortEntries(board.entries);
  if (board.entries.length > BOARD_LIMIT) board.entries.length = BOARD_LIMIT;
  const idx = board.entries.findIndex(e => e.id === entry.id);
  saveBoard(board, storage);
  return {
    rank: idx >= 0 ? idx + 1 : null,
    board,
    isBest: idx === 0 && entry.score > prevBest,
  };
}

export function updateEntryTag(id, tag, storage) {
  const board = loadBoard(storage);
  const e = board.entries.find(x => x.id === id);
  if (!e) return board;
  e.tag = sanitizeTag(tag);
  saveBoard(board, storage);
  return board;
}

export function clearBoard(storage) {
  const board = emptyBoard();
  saveBoard(board, storage);
  return board;
}

export function topEntries(board, n = 10, day = null) {
  // Entries flagged by the v1.4 board integrity check (a score that does not
  // replay from its input log) never appear in rankings, ghosts or exports.
  const list = (board?.entries || []).filter(e => e.tampered !== true && (day ? dayKey(e.ts) === day : true));
  return sortEntries(list.slice()).slice(0, n);
}

export function rankInBoard(board, id, day = null) {
  const list = sortEntries((board?.entries || []).filter(e => e.tampered !== true && (day ? dayKey(e.ts) === day : true)).slice());
  const i = list.findIndex(e => e.id === id);
  return i >= 0 ? i + 1 : null;
}

export function exportCsv(board) {
  const rows = [['rank', 'tag', 'score', 'tier', 'flick', 'react', 'steal', 'react_avg_ms', 'steal_perfects', 'flick_accuracy', 'date', 'seed']];
  topEntries(board, 999).forEach((e, i) => {
    rows.push([
      i + 1,
      e.tag,
      e.score,
      tierFor(e.score).name,
      e.breakdown?.flick?.score ?? '',
      e.breakdown?.react?.score ?? '',
      e.breakdown?.steal?.score ?? '',
      e.breakdown?.react?.avgMs ?? '',
      e.breakdown?.steal?.perfects ?? '',
      e.breakdown?.flick?.accuracy != null ? Math.round(e.breakdown.flick.accuracy * 100) + '%' : '',
      dayKey(e.ts),
      e.seed,
    ]);
  });
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return rows.map(r => r.map(esc).join(',')).join('\n') + '\n';
}

/** A short "2m ago / 3h ago / Dec 30" label for leaderboard rows. */
export function timeAgo(ts, now = Date.now()) {
  const d = Math.max(0, now - ts);
  const m = Math.floor(d / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const dd = new Date(ts);
  return `${dd.getMonth() + 1}/${dd.getDate()}`;
}

let _channel = null;
function getChannel() {
  if (_channel === null) {
    _channel = false;
    if (typeof BroadcastChannel !== 'undefined') {
      try { _channel = new BroadcastChannel(CHANNEL_NAME); } catch (e) { _channel = false; }
    }
  }
  return _channel || null;
}

export function broadcastBoard() {
  const ch = getChannel();
  if (ch) {
    try { ch.postMessage({ type: 'board-updated', at: Date.now() }); } catch (e) { /* ignore */ }
  }
}

/**
 * Subscribe to leaderboard changes coming from other tabs/windows.
 * Returns an unsubscribe function.
 */
export function onBoardChange(callback) {
  const handler = () => callback();
  const ch = getChannel();
  if (ch) ch.addEventListener('message', handler);
  const storageHandler = (e) => {
    if (!e || e.key === STORAGE_KEYS.board || e.key === null) callback();
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', storageHandler);
  return () => {
    if (ch) ch.removeEventListener('message', handler);
    if (typeof window !== 'undefined') window.removeEventListener('storage', storageHandler);
  };
}
