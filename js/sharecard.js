// Share card generator: draws a 1080 x 1350 PNG of a run entirely on a
// canvas (no external images) so players can post their score.

import { APP_URL } from './config.js';

export const CARD_W = 1080;
export const CARD_H = 1350;

const esc = (s) => String(s ?? '');

function rr(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function cloud(ctx, x, y, s, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 46 * s, 0, Math.PI * 2);
  ctx.arc(x + 46 * s, y - 16 * s, 56 * s, 0, Math.PI * 2);
  ctx.arc(x + 104 * s, y + 2 * s, 42 * s, 0, Math.PI * 2);
  ctx.arc(x + 56 * s, y + 20 * s, 48 * s, 0, Math.PI * 2);
  ctx.arc(x - 36 * s, y + 16 * s, 32 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function fmtDate(ts) {
  const d = new Date(ts);
  const mm = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${mm[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** Draw the share card for `data` onto `canvas`. */
export async function drawShareCard(canvas, data) {
  const W = CARD_W, H = CARD_H;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const tag = esc(data.tag || 'GUEST').toUpperCase();
  const score = Number(data.score) || 0;
  const tierName = esc(data.tier?.name || 'ROOKIE');
  const tierColor = data.tier?.color || '#35c8ff';
  const f = data.flick || {};
  const r = data.react || {};
  const s = data.steal || {};
  const ts = data.ts || Date.now();

  // background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0b2148');
  bg.addColorStop(0.5, '#061226');
  bg.addColorStop(1, '#030913');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.5, H * 0.34, 40, W * 0.5, H * 0.34, 720);
  glow.addColorStop(0, 'rgba(35,150,255,0.34)');
  glow.addColorStop(0.55, 'rgba(20,90,200,0.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // clouds
  cloud(ctx, 60, 180, 2.0, '#9fd8ff', 0.07);
  cloud(ctx, 760, 90, 1.4, '#9fd8ff', 0.05);
  cloud(ctx, 520, 1180, 2.4, '#9fd8ff', 0.05);
  cloud(ctx, -60, 1080, 1.6, '#9fd8ff', 0.05);

  // frame corners
  ctx.strokeStyle = 'rgba(53,200,255,0.65)';
  ctx.lineWidth = 4;
  const m = 36, L = 64;
  const corners = [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]];
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + dx * L, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * L);
    ctx.stroke();
  }

  // header
  cloud(ctx, 96, 124, 0.62, '#7fe0ff', 1);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = '800 46px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.fillText('CLOUD9 REFLEX ARENA', 196, 120);
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(160,195,235,0.9)';
  ctx.fillText('BOOTH RUN CARD', 196, 152);

  ctx.textAlign = 'right';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(160,195,235,0.9)';
  ctx.fillText(fmtDate(ts), W - 84, 120);

  // player tag pill
  ctx.textAlign = 'left';
  const pillW = Math.max(220, 44 + tag.length * 24 + 60);
  ctx.fillStyle = 'rgba(53,200,255,0.14)';
  rr(ctx, 84, 200, pillW, 58, 29);
  ctx.fill();
  ctx.strokeStyle = 'rgba(53,200,255,0.55)';
  ctx.lineWidth = 2;
  rr(ctx, 84, 200, pillW, 58, 29);
  ctx.stroke();
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7fe0ff';
  ctx.fillText('PLAYER', 112, 237);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(tag, 112 + 122, 238);

  // score
  ctx.textAlign = 'center';
  ctx.font = '800 76px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.fillStyle = 'rgba(200,225,255,0.8)';
  ctx.fillText('TOTAL SCORE', W / 2, 330);

  ctx.save();
  ctx.shadowColor = 'rgba(53,200,255,0.55)';
  ctx.shadowBlur = 40;
  ctx.font = '800 290px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(score.toLocaleString('en-US'), W / 2, 570);
  ctx.restore();
  ctx.font = '700 34px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(160,195,235,0.85)';
  ctx.fillText('P O I N T S', W / 2, 620);

  // tier banner
  const tierW = Math.min(860, 180 + tierName.length * 44);
  ctx.save();
  ctx.shadowColor = tierColor;
  ctx.shadowBlur = 34;
  ctx.fillStyle = tierColor;
  rr(ctx, (W - tierW) / 2, 668, tierW, 108, 18);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#04101f';
  ctx.font = '800 74px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.fillText(tierName, W / 2, 748);

  // breakdown rows
  const rows = [
    {
      key: 'FLICK', color: '#7fe0ff',
      pts: f.score || 0,
      sub: `${f.hits ?? 0} hits  ·  ${Math.round((f.accuracy || 0) * 100)}% acc  ·  ${f.avgMs ?? 0} ms avg`,
    },
    {
      key: 'REACT', color: '#ffd24a',
      pts: r.score || 0,
      sub: `${r.avgMs ?? '—'} ms avg  ·  best ${r.bestMs ?? '—'} ms`,
    },
    {
      key: 'STEAL', color: '#c6a6ff',
      pts: s.score || 0,
      sub: `${s.perfects ?? 0} perfect  ·  ${s.goods ?? 0} good  ·  ${s.misses ?? 0} missed`,
    },
  ];
  let y = 838;
  for (const row of rows) {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    rr(ctx, 84, y, W - 168, 118, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,170,230,0.22)';
    ctx.lineWidth = 2;
    rr(ctx, 84, y, W - 168, 118, 20);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = row.color;
    ctx.fillRect(84, y + 22, 8, 74);
    ctx.font = '800 54px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.fillText(row.key, 122, y + 60);
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(170,200,235,0.85)';
    ctx.fillText(row.sub, 124, y + 94);

    ctx.textAlign = 'right';
    ctx.font = '800 62px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${row.pts}`, W - 114, y + 74);
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(160,195,235,0.8)';
    ctx.fillText('PTS', W - 114, y + 100);
    y += 136;
  }

  // footer
  ctx.textAlign = 'center';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7fe0ff';
  ctx.fillText(APP_URL.replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, 1238);
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(150,180,215,0.75)';
  ctx.fillText('AIM  ·  REACT  ·  STEAL     CLOUD9 x JETBRAINS HACKATHON 2026', W / 2, 1282);

  return canvas;
}

/** Convert the card canvas to a PNG Blob. */
export function cardBlob(canvas) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png');
    } catch (e) {
      reject(e);
    }
  });
}
