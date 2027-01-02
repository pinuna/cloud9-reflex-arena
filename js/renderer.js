// Canvas 2D renderer for Cloud9 Reflex Arena.
//
// Everything is drawn in a logical 1000 x 1000 square and scaled to the
// canvas, so the same renderer serves desktop, mobile and the replay
// player. Visual effects (particles, floats, shockwaves) are a pure
// function of engine time, which keeps replays frame-accurate.

import { FLICK, REACT } from './config.js';
import { PALETTES, paletteFor } from './a11y.js';
import { mulberry32 } from './rng.js';

const TAU = Math.PI * 2;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

function easeOutBack(k) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp(k, 0, 1) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}
function easeOutCubic(k) {
  const x = clamp(k, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const CLOUDS = [
  { x: 80, y: 190, s: 1.25, speed: 0.010, alpha: 0.07 },
  { x: 560, y: 120, s: 0.9, speed: 0.016, alpha: 0.05 },
  { x: 900, y: 300, s: 1.5, speed: 0.007, alpha: 0.055 },
  { x: 320, y: 820, s: 1.7, speed: 0.012, alpha: 0.04 },
  { x: 760, y: 880, s: 1.1, speed: 0.02, alpha: 0.045 },
];

// STEAL layout (logical 1000 x 1000 arena units). The HP gauge / STRIKE WINDOW
// bar sits in the TOP band of the arena so it stays in clear view while the
// thumb presses the STRIKE button in the screen's bottom thumb zone (outside
// the canvas). The core orb sits in the centre and score floaters below it.
const STEAL_GAUGE = { x: 90, y: 160, w: 820, h: 54 };
const STEAL_CORE = { x: 500, y: 560, r: 128 };
const STEAL_FLOAT_Y = 860;

export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = 600;          // CSS pixels (square)
    this.dpr = 1;
    this.reducedMotion = false;
    this.palette = PALETTES.default;   // colour-blind safe palette (v1.4)
    this.particles = [];
    this.floaters = [];
    this.rings = [];
    this.flashes = [];
    this.shakes = [];
    this.cursor = null;       // {x, y, born, fixed}
    this.ghostCursor = null;  // {x, y, born} — today's ghost pointer (Ghost Duel)
    this.ghostTrail = [];     // recent ghost pointer positions for the trail
    this._stars = [];
    const rnd = mulberry32(20261230);
    for (let i = 0; i < 70; i++) {
      this._stars.push({ x: rnd() * 1000, y: rnd() * 600, r: 0.6 + rnd() * 1.6, p: rnd() * TAU, sp: 0.4 + rnd() * 1.2 });
    }
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(canvas);
    }
  }

  setPalette(key) {
    this.palette = paletteFor(key);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const css = Math.max(80, Math.min(rect.width || this.canvas.clientWidth || 600, rect.height || 2000));
    this.size = css;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.max(80, Math.round(css * this.dpr));
    if (this.canvas.width !== px || this.canvas.height !== px) {
      this.canvas.width = px;
      this.canvas.height = px;
    }
  }

  reset() {
    this.particles.length = 0;
    this.floaters.length = 0;
    this.rings.length = 0;
    this.flashes.length = 0;
    this.shakes.length = 0;
    this.cursor = null;
    this.ghostCursor = null;
    this.ghostTrail.length = 0;
    this.resize();
  }

  /** Convert a client (viewport) coordinate to logical arena coordinates. */
  clientToLogical(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 1000,
      y: ((clientY - rect.top) / rect.height) * 1000,
    };
  }

  logicalToClient(x, y) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: rect.left + (x / 1000) * rect.width, y: rect.top + (y / 1000) * rect.height };
  }

  // ------------------------------------------------------------------- effects

  _ring(x, y, r0, r1, life, color, width = 4, born = 0) {
    this.rings.push({ x, y, r0, r1, life, color, width, born });
  }

  _burst(x, y, n, speed, life, colors, size = 5, born = 0) {
    if (this.reducedMotion) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = speed * (0.35 + Math.random() * 0.75);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        g: 420,
        size: size * (0.5 + Math.random() * 0.9),
        life: life * (0.6 + Math.random() * 0.6),
        color: colors[Math.floor(Math.random() * colors.length)],
        born,
      });
    }
  }

  _float(x, y, text, color, size = 44, life = 820, born = 0, dy = -70) {
    this.floaters.push({ x, y, text, color, size, life, born, dy });
  }

  _shake(amp, dur = 220, born = 0) {
    if (this.reducedMotion) amp *= 0.35;
    this.shakes.push({ amp, dur, born });
  }

  /** Feed an engine event into the visual effects layer. */
  onEvent(ev) {
    const t = ev.t;
    const p = this.palette;
    switch (ev.type) {
      case 'target_hit': {
        const gold = ev.mult >= 1.5;
        this._burst(ev.x, ev.y, 14 + Math.min(12, ev.streak), 260, 460, gold ? [p.gold, '#ffffff', p.okBright] : [p.okBright, '#ffffff', p.ok], 5, t);
        this._ring(ev.x, ev.y, ev.r * 0.7, ev.r * 2.6, 320, gold ? p.gold : p.okBright, 4, t);
        this._float(ev.x, ev.y - ev.r - 12, `+${ev.points}`, gold ? p.gold : '#ffffff', 42 + Math.min(16, ev.streak), 780, t);
        if (ev.mult > 1) this._float(ev.x, ev.y - ev.r - 56, `x${ev.mult}`, p.okBright, 26, 780, t, -46);
        if (ev.streak >= 5 && ev.streak % 5 === 0) this._shake(4 + Math.min(6, ev.streak / 4), 180, t);
        break;
      }
      case 'target_expire':
        this._ring(ev.x, ev.y, ev.r * 0.9, ev.r * 1.5, 260, p.expireRing, 3, t);
        this._float(ev.x, ev.y - ev.r - 8, 'MISS', p.miss, 26, 560, t, -34);
        break;
      case 'miss_click':
        this._ring(ev.x, ev.y, 12, 70, 260, p.danger, 4, t);
        this._float(ev.x, ev.y - 20, `-${ev.penalty}`, p.danger, 30, 560, t, -40);
        this._shake(5, 140, t);
        break;
      case 'react_hit': {
        const fast = ev.ms <= 200;
        this._burst(500, 470, fast ? 28 : 16, 320, 520, fast ? [p.gold, '#ffffff', p.okBright] : [p.okBright, '#ffffff'], 5, t);
        this._ring(500, 470, 60, 380, 380, fast ? p.gold : p.okBright, 6, t);
        this._float(500, 720, `${ev.ms} ms`, fast ? p.gold : '#ffffff', 54, 800, t, -40);
        this._float(500, 790, `+${ev.points}`, p.okBright, 40, 800, t, -30);
        break;
      }
      case 'react_early':
      case 'react_timeout':
        this._ring(500, 470, 40, 300, 320, p.danger, 6, t);
        this._shake(7, 200, t);
        break;
      case 'steal_hit':
        this._burst(STEAL_CORE.x, STEAL_CORE.y, ev.perfect ? 30 : 18, 340, 560, ev.perfect ? [p.gold, p.goldLight, '#ffffff'] : [p.okBright, '#ffffff'], 6, t);
        this._ring(STEAL_CORE.x, STEAL_CORE.y, 90, 300, 380, ev.perfect ? p.gold : p.okBright, 5, t);
        this._float(STEAL_CORE.x, STEAL_FLOAT_Y, `${ev.label} +${ev.points}`, ev.perfect ? p.gold : p.okBright, ev.perfect ? 46 : 40, 760, t, -30);
        if (ev.perfect) this._shake(7, 200, t);
        break;
      case 'steal_miss':
      case 'steal_expire':
        this._ring(STEAL_CORE.x, STEAL_CORE.y, 60, 260, 300, p.danger, 5, t);
        this._float(STEAL_CORE.x, STEAL_FLOAT_Y, ev.label || 'MISSED', p.danger, 38, 700, t, -26);
        this._shake(6, 170, t);
        break;
      case 'run_end':
        this._burst(500, 420, 70, 520, 900, [p.okBright, p.gold, '#ffffff', p.ok], 6, t);
        break;
      default:
        break;
    }
  }

  /** Called as the replay consumes inputs — moves the ghost cursor. */
  replayPointer(x, y, t) {
    this.cursor = { x, y, born: t };
    this._ring(x, y, 8, 54, 260, 'rgba(255,255,255,0.85)', 3, t);
  }

  /** Live Ghost Duel: move the violet ghost pointer (trail keeps its path). */
  ghostPointer(x, y, t) {
    this.ghostCursor = { x, y, born: t };
    this.ghostTrail.push({ x, y, t });
    if (this.ghostTrail.length > 10) this.ghostTrail.shift();
  }

  /** Live Ghost Duel: faint violet marks for the ghost's own hits. */
  onGhostEvent(ev) {
    const t = ev.t;
    const p = this.palette;
    if (ev.type === 'target_hit') {
      this._ring(ev.x, ev.y, ev.r * 0.8, ev.r * 1.7, 280, p.ghostSoft, 3, t);
    } else if (ev.type === 'steal_hit') {
      this._ring(STEAL_CORE.x, STEAL_CORE.y, 96, 230, 300, p.ghostSoft, 4, t);
    } else if (ev.type === 'react_hit') {
      this._ring(500, 470, 70, 250, 300, p.ghostSoft, 4, t);
    }
  }

  // ------------------------------------------------------------------- drawing

  render(engine, t, opts = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.canvas.clientWidth && Math.abs(this.canvas.clientWidth - this.size) > 1) this.resize();
    const s = this.canvas.width / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(s, 0, 0, s, 0, 0);

    // screen shake
    let sx = 0, sy = 0;
    for (const sh of this.shakes) {
      const age = t - sh.born;
      if (age >= 0 && age <= sh.dur) {
        const k = 1 - age / sh.dur;
        sx += Math.sin(t * 0.09 + 1.3) * sh.amp * k;
        sy += Math.cos(t * 0.11 + 0.4) * sh.amp * k;
      }
    }
    ctx.save();
    ctx.translate(sx, sy);

    this._drawBackground(ctx, t);

    switch (engine.phase) {
      case 'flick':
        this._drawFlick(ctx, engine, t);
        break;
      case 'transition':
        this._drawTransition(ctx, engine, t);
        break;
      case 'react':
        this._drawReact(ctx, engine, t);
        break;
      case 'steal':
      case 'done':
        this._drawSteal(ctx, engine, t);
        break;
      default:
        break;
    }

    this._drawFx(ctx, t);
    if (opts.replay && this.cursor) this._drawCursor(ctx, t);
    if (opts.ghost) this._drawGhostCursor(ctx, t);
    ctx.restore();
  }

  _drawBackground(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, 1000);
    g.addColorStop(0, '#0a1d3d');
    g.addColorStop(0.5, '#061226');
    g.addColorStop(1, '#030913');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1000, 1000);

    const rg = ctx.createRadialGradient(500, 360, 30, 500, 420, 760);
    rg.addColorStop(0, 'rgba(30,140,255,0.20)');
    rg.addColorStop(0.55, 'rgba(20,90,200,0.07)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1000, 1000);

    // twinkling stars
    for (const st of this._stars) {
      ctx.globalAlpha = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(t * 0.001 * st.sp + st.p));
      ctx.fillStyle = '#bfe6ff';
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // drifting cloud silhouettes
    for (const c of CLOUDS) {
      const x = ((c.x + t * c.speed) % 1500 + 1500) % 1500 - 250;
      this._cloud(ctx, x, c.y, c.s, c.alpha);
    }

    // horizon glow + faint perspective grid
    const hg = ctx.createLinearGradient(0, 800, 0, 1000);
    hg.addColorStop(0, 'rgba(53,200,255,0)');
    hg.addColorStop(1, 'rgba(53,200,255,0.10)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, 800, 1000, 200);
    ctx.strokeStyle = 'rgba(90,190,255,0.08)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 10; i++) {
      const x = 500 + (i - 5) * 80;
      ctx.beginPath();
      ctx.moveTo(500 + (i - 5) * 40, 830);
      ctx.lineTo(x * 1.35 - 175, 1000);
      ctx.stroke();
    }
    for (let y = 850; y <= 1000; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1000, y);
      ctx.stroke();
    }

    // vignette
    const vg = ctx.createRadialGradient(500, 500, 320, 500, 500, 760);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, 1000, 1000);
  }

  _cloud(ctx, x, y, s, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#9fd8ff';
    ctx.beginPath();
    ctx.arc(x, y, 90 * s, 0, TAU);
    ctx.arc(x + 90 * s, y - 30 * s, 110 * s, 0, TAU);
    ctx.arc(x + 200 * s, y + 5 * s, 85 * s, 0, TAU);
    ctx.arc(x + 110 * s, y + 40 * s, 95 * s, 0, TAU);
    ctx.arc(x - 70 * s, y + 30 * s, 65 * s, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // --------------------------------------------------------------------- FLICK

  _drawFlick(ctx, engine, t) {
    const p = this.palette;
    const tg = engine.flick.active;
    if (!tg) {
      // spawn-gap: faint crosshair hint at the last position
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = p.okBright;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(500, 500, 26, 0, TAU);
      ctx.moveTo(500 - 44, 500); ctx.lineTo(500 + 44, 500);
      ctx.moveTo(500, 500 - 44); ctx.lineTo(500, 500 + 44);
      ctx.stroke();
      ctx.restore();
      return;
    }
    const age = Math.max(0, t - tg.spawnT);
    const remain = clamp(1 - age / FLICK.life, 0, 1);
    const pop = easeOutBack(clamp(age / 150, 0, 1));
    const r = tg.r * (0.6 + 0.4 * pop);
    const x = tg.x, y = tg.y;

    ctx.save();

    // soft halo
    const halo = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.6);
    halo.addColorStop(0, p.okHalo0);
    halo.addColorStop(1, p.okHalo1);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.6, 0, TAU);
    ctx.fill();

    // countdown ring
    const low = remain <= 0.35;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = low ? p.dangerSoft : p.okSoft;
    ctx.beginPath();
    ctx.arc(x, y, r + 16, -Math.PI / 2, -Math.PI / 2 + TAU * remain);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // non-colour cue for "about to expire": a dashed outer ring (shown in the
    // colour-blind palette; colour alone never separates states there)
    if (low && p.cues) {
      ctx.save();
      ctx.setLineDash([5, 7]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = p.danger;
      ctx.beginPath();
      ctx.arc(x, y, r + 24, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // disc
    const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.36, r * 0.08, x, y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, p.discLight);
    grad.addColorStop(0.78, p.discMid);
    grad.addColorStop(1, p.okDeep);
    ctx.shadowColor = p.okGlow;
    ctx.shadowBlur = 28;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;

    // rings
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.58, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.17, 0, TAU);
    ctx.fill();
    // colour-blind cue: a diamond inside the target marks it as a live target
    if (p.cues) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      const k = r * 0.34;
      ctx.strokeRect(-k, -k, 2 * k, 2 * k);
      ctx.restore();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ REACT

  _drawReact(ctx, engine, t) {
    const p = this.palette;
    const r = engine.react;
    const cx = 500, cy = 470;

    if (r.status === 'wait') {
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const rad = 70 + i * 52 + 10 * Math.sin(t / 260 + i * 1.1);
        ctx.strokeStyle = `rgba(${p.okRgb},${0.22 - i * 0.055})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, TAU);
        ctx.stroke();
      }
      const glow = ctx.createRadialGradient(cx, cy, 5, cx, cy, 130);
      glow.addColorStop(0, `rgba(${p.okRgb},0.16)`);
      glow.addColorStop(1, `rgba(${p.okRgb},0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 130, 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (r.status === 'go') {
      const age = Math.max(0, t - r.goT);
      const flash = clamp(1 - age / 180, 0, 1);
      ctx.save();
      // bright expanding rings
      for (let i = 0; i < 2; i++) {
        const rad = 90 + (age * (0.9 + i * 0.35));
        const a = clamp(1 - age / (420 + i * 200), 0, 1) * 0.75;
        if (a > 0) {
          ctx.strokeStyle = `rgba(${p.okBrightRgb},${a})`;
          ctx.lineWidth = 10 - i * 4;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, TAU);
          ctx.stroke();
        }
      }
      const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 520);
      glow.addColorStop(0, `rgba(255,255,255,${0.15 + flash * 0.45})`);
      glow.addColorStop(0.45, `rgba(${p.okRgb},${0.10 + flash * 0.3})`);
      glow.addColorStop(1, `rgba(${p.okRgb},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 1000, 1000);
      if (flash > 0) {
        ctx.fillStyle = `rgba(${p.okBrightRgb},${flash * 0.55})`;
        ctx.fillRect(0, 0, 1000, 1000);
      }
      ctx.restore();
      return;
    }

    if (r.status === 'feedback' && r.feedback) {
      const age = Math.max(0, t - (r.feedbackEnd - (r.feedback.label === 'HIT' ? REACT.feedback : 800)));
      const good = r.feedback.label === 'HIT';
      ctx.save();
      const rad = 120 + easeOutCubic(clamp(age / 420, 0, 1)) * 260;
      ctx.strokeStyle = good ? `rgba(${p.okRgb},${clamp(1 - age / 420, 0, 1) * 0.6})` : `rgba(${p.dangerRgb},${clamp(1 - age / 420, 0, 1) * 0.6})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, TAU);
      ctx.stroke();
      if (!good) {
        const g = ctx.createRadialGradient(500, 500, 100, 500, 500, 700);
        g.addColorStop(0, `rgba(${p.dangerRgb},0.10)`);
        g.addColorStop(1, `rgba(${p.dangerRgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1000, 1000);
      }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ STEAL

  _drawSteal(ctx, engine, t) {
    const p = this.palette;
    const s = engine.steal;
    let hp = 100;
    if (s.status === 'active') hp = engine.stealHp(t);
    else if (s.status === 'feedback' && s.feedback) hp = clamp(s.feedback.hp ?? 0, 0, 100);
    else if (s.status === 'done') hp = 0;

    const inWindow = Math.abs(hp - s.center) <= s.half && s.status === 'active';
    const cx = STEAL_CORE.x, cy = STEAL_CORE.y, R = STEAL_CORE.r;

    ctx.save();

    // ---- core orb (centre of the arena, below the top gauge)
    const halo = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 2.7);
    halo.addColorStop(0, inWindow ? `rgba(${p.goldRgb},0.26)` : `rgba(${p.okRgb},0.20)`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 2.7, 0, TAU);
    ctx.fill();

    // outer HP ring
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.arc(cx, cy, R + 28, 0, TAU);
    ctx.stroke();
    ctx.lineCap = 'round';
    ctx.strokeStyle = inWindow ? p.gold : (hp < s.center - s.half ? p.dangerHp : p.ok);
    if (inWindow) { ctx.shadowColor = p.goldGlow; ctx.shadowBlur = 22; }
    ctx.beginPath();
    ctx.arc(cx, cy, R + 28, -Math.PI / 2, -Math.PI / 2 + TAU * (hp / 100));
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineCap = 'butt';

    // orb body
    const body = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    if (inWindow) {
      body.addColorStop(0, p.goldLight);
      body.addColorStop(0.45, p.goldMid);
      body.addColorStop(1, p.goldDeep);
    } else {
      body.addColorStop(0, p.discLight);
      body.addColorStop(0.45, p.discMid);
      body.addColorStop(1, p.okDeep);
    }
    ctx.shadowColor = inWindow ? p.goldGlow : `rgba(${p.okRgb},0.65)`;
    ctx.shadowBlur = 24;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;

    // inner ring + HP number
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.78, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 104px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.fillText(`${Math.ceil(hp)}`, cx, cy - 6);
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('CORE HP', cx, cy + 62);

    // ---- gauge bar: TOP band of the arena, in the clear sight line above the
    // bottom thumb zone (the STRIKE button lives below the canvas).
    const bx = STEAL_GAUGE.x, bw = STEAL_GAUGE.w, by = STEAL_GAUGE.y, bh = STEAL_GAUGE.h;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    roundRectPath(ctx, bx, by, bw, bh, 12);
    ctx.fill();

    // filled portion = remaining HP (drains right -> left)
    const edgeX = bx + ((100 - hp) / 100) * bw;
    const fillGrad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    fillGrad.addColorStop(0, p.bar0);
    fillGrad.addColorStop(1, p.bar1);
    ctx.save();
    roundRectPath(ctx, bx, by, bw, bh, 12);
    ctx.clip();
    ctx.fillStyle = fillGrad;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(bx, by, Math.max(0, edgeX - bx), bh);
    ctx.restore();

    // golden window
    const wx1 = bx + ((100 - (s.center + s.half)) / 100) * bw;
    const wx2 = bx + ((100 - (s.center - s.half)) / 100) * bw;
    ctx.save();
    ctx.shadowColor = p.goldGlow;
    ctx.shadowBlur = inWindow ? 26 : 14;
    ctx.fillStyle = inWindow ? p.goldSoft : p.goldDim;
    roundRectPath(ctx, wx1, by - 8, wx2 - wx1, bh + 16, 8);
    ctx.fill();
    ctx.restore();
    // non-colour cue: diagonal hatch inside the window while it is live
    if (inWindow) {
      ctx.save();
      roundRectPath(ctx, wx1, by - 8, wx2 - wx1, bh + 16, 8);
      ctx.clip();
      ctx.strokeStyle = 'rgba(0,0,0,0.38)';
      ctx.lineWidth = 5;
      for (let hx = wx1 - (bh + 16); hx < wx2 + (bh + 16); hx += 16) {
        ctx.beginPath();
        ctx.moveTo(hx, by + bh + 8);
        ctx.lineTo(hx + bh + 16, by - 8);
        ctx.stroke();
      }
      ctx.restore();
    }
    const wcx = (wx1 + wx2) / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(wcx, by - 14);
    ctx.lineTo(wcx, by + bh + 14);
    ctx.stroke();
    ctx.setLineDash([]);

    // window label
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = inWindow ? p.goldText : p.goldSoft;
    ctx.fillText('STRIKE WINDOW', wcx, by - 26);

    // text state cue (always on — the gauge state is never colour-only):
    // WAIT (core still draining) -> NOW! (inside the window) -> TOO LATE
    const stateText = s.status === 'active'
      ? (inWindow ? 'NOW!' : (hp > s.center + s.half ? 'WAIT' : 'TOO LATE'))
      : '';
    if (stateText) {
      ctx.textAlign = 'left';
      ctx.font = '800 26px "Barlow Condensed", "Arial Narrow", sans-serif';
      ctx.fillStyle = inWindow ? p.goldText : (hp > s.center + s.half ? p.okBright : p.danger);
      ctx.fillText(stateText, bx + 6, by - 26);
    }

    // HP edge marker
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = p.okBright;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(edgeX, by - 4);
    ctx.lineTo(edgeX - 10, by - 22);
    ctx.lineTo(edgeX + 10, by - 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(edgeX - 2, by - 2, 4, bh + 4);
    ctx.shadowBlur = 0;

    // tick marks 0 / 50 / 100
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(160,190,225,0.75)';
    ctx.textAlign = 'center';
    ctx.fillText('100', bx, by + bh + 26);
    ctx.fillText('50', bx + bw / 2, by + bh + 26);
    ctx.fillText('0', bx + bw, by + bh + 26);

    ctx.restore();
  }

  // ------------------------------------------------------------- transition

  _drawTransition(ctx, engine, t) {
    const tr = engine.transition;
    if (!tr) return;
    const k = clamp((t - tr.startT) / (tr.endT - tr.startT), 0, 1);
    ctx.save();
    // sweeping bands
    for (let i = 0; i < 4; i++) {
      const x = -400 + ((k * 1.6 + i * 0.23) % 1) * 1600;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(53,200,255,0.06)' : 'rgba(255,210,74,0.05)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 220, 0);
      ctx.lineTo(x - 180, 1000);
      ctx.lineTo(x - 400, 1000);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // --------------------------------------------------------------------- FX

  _drawFx(ctx, t) {
    // rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      const age = t - r.born;
      if (age < 0 || age > r.life) { this.rings.splice(i, 1); continue; }
      const k = easeOutCubic(age / r.life);
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - k * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, lerp(r.r0, r.r1, k), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      const age = (t - p.born) / 1000;
      if (age < 0 || age * 1000 > p.life) { this.particles.splice(i, 1); continue; }
      const alpha = 1 - (age * 1000) / p.life;
      const x = p.x + p.vx * age;
      const y = p.y + p.vy * age + 0.5 * p.g * age * age;
      const scale = 0.6 + 0.4 * alpha;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, p.size * scale, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // floating score text
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      const age = t - f.born;
      if (age < 0 || age > f.life) { this.floaters.splice(i, 1); continue; }
      const k = age / f.life;
      const pop = age < 110 ? easeOutBack(age / 110) : 1;
      const alpha = k < 0.7 ? 1 : clamp(1 - (k - 0.7) / 0.3, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(f.x, f.y + f.dy * easeOutCubic(k));
      ctx.scale(pop, pop);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${f.size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(3,9,20,0.85)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }

  _drawCursor(ctx, t) {
    const c = this.cursor;
    const age = t - c.born;
    const pulse = age < 200 ? 1 + (1 - age / 200) * 0.8 : 1;
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 16 * pulse, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  _drawGhostCursor(ctx, t) {
    const trail = this.ghostTrail;
    if (trail.length > 1) {
      ctx.save();
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1];
        const b = trail[i];
        if (b.t - a.t > 900) continue;
        const k = clamp(1 - (t - b.t) / 900, 0, 1);
        if (k <= 0) continue;
        ctx.strokeStyle = `rgba(${this.palette.ghostRgb},${0.55 * k})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }
    const c = this.ghostCursor;
    if (!c) return;
    const age = Math.max(0, t - c.born);
    const pulse = age < 260 ? 1 + (1 - age / 260) * 0.6 : 1;
    ctx.save();
    ctx.strokeStyle = this.palette.ghost;
    ctx.fillStyle = `rgba(${this.palette.ghostRgb},0.95)`;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 17 * pulse, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
