// 2P Hotseat (v1.2) — two players, one screen, one course.
//
// Player 1 plays a clean run on the course. That recorded run becomes player
// 2's ghost: the same deterministic GhostRunner that powers the Daily Seed
// Ghost Duel replays player 1's input log in lockstep on the same seed, so
// player 2 races player 1's run live and the result screen declares the
// head-to-head verdict. Pure functions only — nothing here touches the DOM.

/** Compare the two hotseat runs and name a winner. */
export function duelVerdict(p1Score, p2Score) {
  const a = Math.round(Number(p1Score) || 0);
  const b = Math.round(Number(p2Score) || 0);
  const delta = Math.abs(a - b);
  const fmt = (n) => n.toLocaleString('en-US');
  if (a > b) return { winner: 'p1', delta, text: `PLAYER 1 WINS · +${fmt(delta)}` };
  if (b > a) return { winner: 'p2', delta, text: `PLAYER 2 WINS · +${fmt(delta)}` };
  return { winner: 'tie', delta: 0, text: 'DEAD HEAT — TIED' };
}

/**
 * Tag for a hotseat run. Player 1 may type a tag on the attract screen (an
 * empty tag falls back to "P1", not GUEST); player 2 is "P2" unless the
 * player edits it on the result screen afterwards.
 */
export function hotseatTag(role, typed, sanitize) {
  const clean = sanitize(typed);
  if (role === 'p2') return 'P2';
  if (role === 'p1') return clean === 'GUEST' ? 'P1' : clean;
  return clean;
}
