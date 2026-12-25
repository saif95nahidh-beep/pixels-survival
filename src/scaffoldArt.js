// The scaffolding around a building site: lashed poles in front of and behind what grows in it, and
// the staked-out ground below. Painted once for each of four sizes.
import { createPixelCanvas } from './palette.js';

const INK = '#1e1815';
const WOOD = ['#5b3a20', '#7d5230', '#a06c3e', '#c08a54'];
const ROPE = ['#8d7448', '#cdb27a'];
const SIZES = { s: [20, 26], m: [36, 44], l: [56, 62], xl: [76, 84] }; // px to each side, height of the poles

function line(x0, y0, x1, y1, put) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) put(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), i);
}

/** A round pole with a dark outline, lit from the left. */
function pole(c, x0, y0, x1, y1, w = 5) {
  const upright = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  c.fillStyle = INK;
  line(x0, y0, x1, y1, (x, y) => c.fillRect(x - 1, y - 1, w + 2, w + 2));
  line(x0, y0, x1, y1, (x, y, i) => {
    for (let k = 0; k < w; k++) {
      c.fillStyle = WOOD[Math.max(0, (k === 0 ? 2 : k === 1 ? 3 : k === w - 1 ? 0 : k === w - 2 ? 1 : 2) - (i % 9 === 4 ? 1 : 0))];
      if (upright) c.fillRect(x + k, y, 1, w);
      else c.fillRect(x, y + k, w, 1);
    }
  });
}

function lash(c, x, y) {
  c.fillStyle = INK;
  c.fillRect(x - 2, y - 2, 9, 9);
  for (let j = 0; j < 7; j++) {
    c.fillStyle = ROPE[j % 2];
    c.fillRect(x - 1, y - 1 + j, 7, 1);
  }
}

const frame = (w, h, foot, draw) => [{ img: createPixelCanvas(w, h, draw), sx: 0, sy: 0, w, h, foot }];

/** Adds scaffold_s ... scaffold_xl, each with _back and _ground. */
export function addScaffoldArt(art) {
  for (const [size, [rx, tall]] of Object.entries(SIZES)) {
    const ry = Math.round(rx * 0.5);
    const w = rx * 2 + 24;
    const h = tall + ry * 2 + 14;
    const cx = w >> 1;
    const base = h - ry - 6; // the middle of the ground plan
    const [left, right, back, front] = [[cx - rx, base], [cx + rx - 3, base], [cx - 1, base - ry], [cx - 1, base + ry]];
    const up = Math.round(tall * 0.78);
    const post = (c, [x, y], more = 0) => pole(c, x, y - tall - more, x, y, size === 's' ? 3 : 5);
    const beam = (c, a, b, lift) => pole(c, a[0], a[1] - lift, b[0], b[1] - lift, size === 's' ? 2 : 4);
    art[`scaffold_${size}_back`] = frame(w, h, ry + 6, (c) => {
      post(c, back, 6);
      beam(c, left, back, up);
      beam(c, back, right, up);
      if (tall > 40) beam(c, back, right, Math.round(tall * 0.3));
      lash(c, back[0], back[1] - up);
    });
    art[`scaffold_${size}`] = frame(w, h, ry + 6, (c) => {
      if (size !== 's') { // struts that lean against the corners
        pole(c, left[0] - 7, left[1] + 5, left[0], left[1] - Math.round(tall * 0.55), 3);
        pole(c, right[0] + 8, right[1] + 5, right[0] + 1, right[1] - Math.round(tall * 0.55), 3);
      }
      post(c, left);
      post(c, right);
      beam(c, left, front, up);
      beam(c, front, right, up);
      if (tall > 40) beam(c, left, front, Math.round(tall * 0.32));
      post(c, front);
      for (const p of [left, right, front]) lash(c, p[0], p[1] - up);
      if (tall > 40) lash(c, front[0], front[1] - Math.round(tall * 0.32));
    });
    // Trodden earth, staked out with a string.
    art[`scaffold_${size}_ground`] = frame(w, ry * 2 + 14, ry + 7, (c) => {
      const my = ry + 7;
      for (let y = -ry - 5; y <= ry + 5; y++) {
        const half = Math.round((rx + 10) * (1 - Math.abs(y) / (ry + 6)));
        for (let x = -half; x <= half; x++) {
          const speck = (x * 7 + y * 13 + x * y) % 11;
          const rim = Math.abs(x) >= half - 1;
          if (rim ? (y + ry) % 4 < 2 : speck !== 3) {
            c.fillStyle = rim ? '#d8b85c' : speck === 0 ? '#6b4a2c' : speck === 5 ? '#94703f' : '#7d5a35';
            c.globalAlpha = rim ? 1 : 0.92;
            c.fillRect(cx + x, my + y, 1, 1);
          }
        }
      }
      c.globalAlpha = 1;
    });
  }
}
