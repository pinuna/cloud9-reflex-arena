// Re-exports for the browser test pages (tests/unit.html, tests/simulate.html).
export { mulberry32, hashString, randomSeed } from '../js/rng.js';
export {
  FLICK, REACT, STEAL, TIERS, TRANSITION,
  flickMultiplier, reactScore, stealScore, tierFor,
} from '../js/config.js';
export { ArenaEngine, ArenaEngine as Engine, encodeInput, decodeInput } from '../js/engine.js';
export {
  sanitizeTag, dayKey, loadBoard, saveBoard, addEntry, updateEntryTag, clearBoard,
  topEntries, rankInBoard, exportCsv, timeAgo, onBoardChange, emptyBoard,
} from '../js/leaderboard.js';
export { dailySeed, isDailySeed, ghostForDay, ghostVerdict, shareUrlFor, parseChallenge } from '../js/daily.js';
export { GhostRunner } from '../js/ghost.js';
export { duelVerdict, hotseatTag } from '../js/hotseat.js';
export { encodeQr, qrVersionFor, QR_MAX_BYTES } from '../js/qr.js';
export { LiveBot, DEMO_PROFILE } from '../js/demo.js';
export {
  SOAK_DEFAULT_RUNS, SOAK_PROFILES, percentile, summarizeFrames, summarizeLatency,
  pointerHitRate, soakSeed, runSoak, soakLine,
} from '../js/telemetry.js';
export { PALETTES, paletteFor, paletteLine } from '../js/a11y.js';
export { replayEntry, verifyBoard, integrityLine } from '../js/integrity.js';
export { boothStats, boothStatsLine } from '../js/stats.js';
