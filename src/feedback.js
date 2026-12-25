// Small answers to what happens: dust under running feet, numbers that float up,
// a ring that fills while work goes on. It only draws; nothing here changes the game.
import { itemPicture } from './heldArt.js';

const INK = '#1e1815';
// 5 x 7 dots, one number per row, the leftmost dot is 16.
const FONT = {
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 6, 8, 16, 31], 3: [30, 1, 1, 14, 1, 1, 30],
  4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12], '+': [0, 4, 4, 31, 4, 4, 0], '-': [0, 0, 0, 31, 0, 0, 0],
};
const RISE = 26;
const LIFE = 1.15;
const PUFFS = { dust: '214,196,158', mud: '96,72,48', snow: '240,247,252' };

/** The dots of a ring, clockwise from the top: [x, y, share of the way round]. */
export function ringDots(outer, inner) {
  const dots = [];
  for (let y = -outer; y < outer; y++) {
    for (let x = -outer; x < outer; x++) {
      const d = Math.hypot(x + 0.5, y + 0.5);
      if (d < outer && d >= inner) dots.push([x, y, (Math.atan2(x + 0.5, -(y + 0.5)) / (Math.PI * 2) + 1) % 1]);
    }
  }
  return dots;
}
const RIM = ringDots(13, 7);
const FILL = ringDots(12, 8);

export class Feedback {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.popups = [];
    this.puffs = [];
  }

  clear() {
    this.popups = [];
    this.puffs = [];
  }

  /** A number, with the picture of an item beside it. Those at one spot queue up instead of overlapping. */
  popup(x, y, text, { item = null, color = '#f6e7c4' } = {}) {
    const near = this.popups.filter((p) => Math.abs(p.x - x) < 24 && Math.abs(p.y0 - y) < 40 && p.t < 0.6);
    const wait = near.length ? Math.max(...near.map((p) => 0.28 - p.t)) : 0;
    this.popups.push({ x, y0: y, text, item, color, t: -Math.max(0, wait) });
    if (this.popups.length > 24) this.popups.shift();
  }

  /** What feet throw up. kind: a row of PUFFS. */
  dust(x, y, away, n = 3, kind = 'dust') {
    const mud = kind === 'mud'; // clods: small, quick and heavy
    for (let i = 0; i < n; i++) {
      const life = 0.35 + this.rng() * 0.2;
      this.puffs.push({ x: x + (this.rng() - 0.5) * 8, y: y - this.rng() * 3, vx: away * (12 + this.rng() * 22), vy: mud ? -34 - this.rng() * 20 : -8 - this.rng() * 12, fall: mud ? 190 : 0, life, t: 0, kind, size: mud ? 1 + Math.floor(this.rng() * 2) : 2 + Math.floor(this.rng() * 3) });
      if (this.puffs.length > 90) this.puffs.shift();
    }
  }

  update(dt) {
    for (const p of this.popups) p.t += dt;
    for (const p of this.puffs) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.fall * dt;
      p.vx *= 1 - dt * 3;
    }
    this.popups = this.popups.filter((p) => p.t < LIFE);
    this.puffs = this.puffs.filter((p) => p.t < p.life);
  }

  drawPuffs(r) {
    for (const p of this.puffs) {
      const left = 1 - p.t / p.life;
      const s = p.size + (p.fall ? 0 : Math.round((1 - left) * 3));
      const [x, y] = [Math.round(p.x - s / 2), Math.round(p.y - s / 2)];
      const color = `rgba(${PUFFS[p.kind]},${(left * (p.fall ? 0.95 : p.kind === 'snow' ? 0.8 : 0.6)).toFixed(2)})`;
      r.rect(x, y + 1, s, s - 1, color);
      r.rect(x + 1, y, Math.max(1, s - 2), s + 1, color);
    }
  }

  drawPopups(r) {
    for (const p of this.popups) {
      if (p.t < 0) continue;
      const k = p.t / LIFE;
      const y = Math.round(p.y0 - RISE * (1 - (1 - k) ** 2));
      const alpha = k < 0.65 ? 1 : Math.round((1 - k) / 0.35 * 5) / 5;
      const icon = p.item && itemPicture(p.item, r.art);
      const s = icon && r.art[icon][0];
      const size = s ? Math.min(1, 16 / Math.max(s.w, s.h)) : 0;
      const [iw, ih] = s ? [Math.round(s.w * size), Math.round(s.h * size)] : [0, 0];
      const width = p.text.length * 6 + (s ? iw + 2 : 0);
      let x = Math.round(p.x - width / 2);
      r.ctx.globalAlpha = alpha;
      if (s) {
        r.scaled(s, x, y - (ih >> 1) + 3, iw, ih);
        x += iw + 2;
      }
      drawText(r, p.text, x, y, p.color);
      r.ctx.globalAlpha = 1;
    }
  }

  /** A ring at (x, y), `share` full. */
  drawRing(r, x, y, share, color = '#ffd75e') {
    [x, y] = [Math.round(x), Math.round(y)];
    for (const [dx, dy] of RIM) r.rect(x + dx, y + dy, 1, 1, INK);
    for (const [dx, dy, at] of FILL) r.rect(x + dx, y + dy, 1, 1, at < share ? color : '#4a3525');
  }
}

export function drawText(r, text, x, y, color) {
  for (const [ox, oy, c] of [[-1, 0, INK], [1, 0, INK], [0, -1, INK], [0, 1, INK], [0, 0, color]]) {
    [...text].forEach((ch, i) => (FONT[ch] ?? []).forEach((row, j) => {
      for (let b = 0; b < 5; b++) if (row & (16 >> b)) r.rect(x + i * 6 + b + ox, y + j + oy, 1, 1, c);
    }));
  }
}
