// Cloud9 Reflex Arena — game tuning constants.
// All timings are in milliseconds; all spatial values are in the logical
// 1000 x 1000 arena space (see renderer.js).

export const APP_VERSION = '1.4.0';
export const APP_NAME = 'Cloud9 Reflex Arena';
export const APP_URL = 'https://pinuna.github.io/cloud9-reflex-arena/';

export const STORAGE_KEYS = {
  board: 'cra.leaderboard.v1',
  settings: 'cra.settings.v1',
  soak: 'cra.soak.v1',       // last built-in soak-test report (v1.3)
};

export const BOARD_LIMIT = 50;
export const BOARD_SHOW = 10;

// ---------------------------------------------------------------- FLICK (aim)
export const FLICK = {
  duration: 20000,     // round length
  firstSpawn: 420,
  respawnGap: 105,     // pause between resolving a target and the next spawn
  life: 1300,          // ms a target stays live
  minR: 46,
  maxR: 58,
  hitForgiveness: 8,   // logical units added to the hit test radius
  minDist: 250,        // minimum distance between consecutive targets (forces a flick)
  pad: 115,            // keep targets away from the arena edge
  boundaryPad: 280,    // never spawn a new target if less than this time remains
  clickPenalty: 30,    // points lost for clicking empty space
  basePoints: 30,
  speedBonus: 45,
  // Spawn safe zone: the top-right corner of the arena stays clear of targets
  // (the HUD score / SOUND · EXIT buttons sit right above it, and the streak
  // combo now lives in its own lane outside the playfield). A target is never
  // placed where its disc + countdown ring would intrude on this rectangle
  // [x..1000] x [0..y]; ringMargin adds extra breathing room around the disc.
  safeZone: {
    topRight: { x: 620, y: 300 },
    ringMargin: 26,
  },
};

/** Streak multiplier for FLICK. Exported for tests and share card copy. */
export function flickMultiplier(streak) {
  if (streak >= 20) return 2;
  if (streak >= 15) return 1.75;
  if (streak >= 10) return 1.5;
  if (streak >= 5) return 1.25;
  return 1;
}

// -------------------------------------------------------------- REACT (speed)
export const REACT = {
  trials: 5,
  minDelay: 1000,
  maxDelay: 2400,
  timeout: 2000,       // ms allowed after GO before the trial times out
  feedback: 720,       // pause after a hit
  earlyFeedback: 900,  // pause after a false start
  timeoutFeedback: 760,
  base: 1100,          // score = clamp(base - reactionMs, 0, 1000)
  maxPoints: 1000,
};

export function reactScore(ms) {
  if (!Number.isFinite(ms)) return 0;
  return Math.max(0, Math.min(REACT.maxPoints, Math.round(REACT.base - ms)));
}

// --------------------------------------------------------------- STEAL (timing)
export const STEAL = {
  reps: 6,
  drains: [2600, 2400, 2250, 2100, 1950, 1800], // ms for the core to drain 100 -> 0
  halves: [5.0, 4.5, 4.0, 3.5, 3.0, 2.5],       // half width of the golden window in HP%
  centerMin: 9,
  centerMax: 15,
  perfectP: 0.85,       // precision needed for a PERFECT bonus
  basePoints: 200,
  precisionPoints: 300,
  perfectBonus: 100,
  feedbackHit: 720,
  feedbackMiss: 620,
};

/**
 * Score a strike at position `hp` against a window centred at `center`
 * with half-width `half` (all in HP %).
 */
export function stealScore(hp, center, half) {
  const diff = hp - center;
  const p = 1 - Math.abs(diff) / half;
  if (p < 0) return { hit: false, p: 0, points: 0, perfect: false, diff };
  const perfect = p >= STEAL.perfectP;
  const points = Math.round(STEAL.basePoints + STEAL.precisionPoints * p) + (perfect ? STEAL.perfectBonus : 0);
  return { hit: true, p, points, perfect, diff };
}

// -------------------------------------------------------------------- ROUND FLOW
export const TRANSITION = 1700; // ms banner between rounds

// ----------------------------------------------------------------------- TIERS
// Thresholds calibrated with tests/simulate.html (see docs/METHODOLOGY.md).
export const TIERS = [
  { key: 'S+', name: "SKY'S THE LIMIT", min: 14000, color: '#ffd24a' },
  { key: 'S',  name: 'ELITE',           min: 10500, color: '#ffb03a' },
  { key: 'A',  name: 'PRO',             min: 8000,  color: '#35c8ff' },
  { key: 'B',  name: 'CONTENDER',       min: 6000,  color: '#7fd8ff' },
  { key: 'C',  name: 'STARTER',         min: 4000,  color: '#9fb4d0' },
  { key: 'D',  name: 'ROOKIE',          min: 0,     color: '#6f829c' },
];

export function tierFor(score) {
  for (const t of TIERS) if (score >= t.min) return t;
  return TIERS[TIERS.length - 1];
}

export const MODES = [
  {
    key: 'flick',
    num: '01',
    name: 'FLICK',
    tag: 'AIM',
    blurb: 'Click the targets as fast as you can. Quick hits and clean streaks stack a multiplier. 20 seconds.',
    hint: 'CLICK THE TARGETS — FAST HITS SCORE MORE',
    icon: 'target',
  },
  {
    key: 'react',
    num: '02',
    name: 'REACT',
    tag: 'SPEED',
    blurb: 'Wait for the flash, then click or press SPACE. False starts score zero. 5 trials.',
    hint: 'CLICK or SPACE the instant the arena flashes GO',
    icon: 'bolt',
  },
  {
    key: 'steal',
    num: '03',
    name: 'STEAL',
    tag: 'TIMING',
    blurb: 'Tap STRIKE (or click / press SPACE) while the core\'s HP gauge is inside the golden window. Later rounds drain faster and tighter. 6 reps.',
    hint: 'TAP STRIKE IN THE GOLD WINDOW',
    icon: 'core',
  },
];

export const DEFAULT_SETTINGS = {
  muted: false,
  reducedMotion: false,
  dailySeed: true,
  tvMode: false,      // 16:9 TV / booth-monitor layout (also enabled by ?tv=1)
  colorBlind: false,  // colour-blind safe palette + shape cues (v1.4, also ?cb=1)
};

// Attract auto-play: after this much idle time on the attract screen the AI
// bot starts a live demo run of today's course (any touch returns to the menu).
export const IDLE_DEMO_MS = 5000;
