// Daily Seed + Ghost Duel helpers (v1.1).
//
// Every calendar day maps to one deterministic 32-bit course seed, so every
// visitor at the booth plays the same target order today. The best run on
// that course becomes "today's ghost": a deterministic replay the live
// player races against, using the same engine that powers replays.

import { APP_URL } from './config.js';
import { hashString } from './rng.js';
import { dayKey, topEntries } from './leaderboard.js';

/** The shared course seed for a local calendar day, e.g. dailySeed('2026-12-30'). */
export function dailySeed(day = dayKey()) {
  return (hashString(`CRA-DAILY-${day}`) >>> 0) || 1;
}

export function isDailySeed(seed, day = dayKey()) {
  return ((Number(seed) >>> 0) || 0) === dailySeed(day);
}

/**
 * Today's ghost: the highest-scoring run recorded today on the daily course
 * that carries replay inputs. Returns null when nobody has played the course.
 */
export function ghostForDay(board, day = dayKey()) {
  const seed = dailySeed(day);
  const list = topEntries(board, 50, day).filter(e =>
    ((Number(e.seed) >>> 0) || 0) === seed && Array.isArray(e.inputs) && e.inputs.length > 0);
  return list[0] || null;
}

/**
 * Compare a finished run with the ghost's final score. `label` names the
 * rival: the Daily Seed ghost (default) or, in 2P Hotseat, PLAYER 1.
 */
export function ghostVerdict(score, ghostScore, label = 'GHOST') {
  const delta = Math.round(Number(score) || 0) - Math.round(Number(ghostScore) || 0);
  const rival = label === 'GHOST' ? 'THE GHOST' : label;
  if (delta > 0) return { delta, ahead: true, tied: false, text: `${label} BEATEN · +${delta.toLocaleString('en-US')}` };
  if (delta < 0) return { delta, ahead: false, tied: false, text: `${(-delta).toLocaleString('en-US')} BEHIND ${rival}` };
  return { delta, ahead: false, tied: true, text: `TIED ${rival}` };
}

/** Take-home link encoded in the share-card QR: seed + tag + score in the URL. */
export function shareUrlFor(entry) {
  const u = new URL(APP_URL);
  u.searchParams.set('seed', String(entry.seed));
  if (entry.tag && entry.tag !== 'GUEST') u.searchParams.set('tag', entry.tag);
  if (Number.isFinite(Number(entry.score))) u.searchParams.set('score', String(Math.round(Number(entry.score))));
  return u.toString();
}

/** Parse a challenge link (?seed=…&tag=…&score=…) back into a challenge card. */
export function parseChallenge(search) {
  let p;
  try { p = new URLSearchParams(search); } catch (e) { return null; }
  const seed = p.get('seed');
  if (seed === null || seed === '') return null;
  const scoreRaw = p.get('score');
  const score = scoreRaw !== null && scoreRaw !== '' && Number.isFinite(Number(scoreRaw)) ? Math.round(Number(scoreRaw)) : null;
  const tag = (p.get('tag') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || null;
  return { seed: (Number(seed) >>> 0) || 1, tag, score };
}
