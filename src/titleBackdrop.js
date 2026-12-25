// A small painted land for the first moments of the title screen, while the real one still loads:
// grass, a winding river that runs, trees, two huts, smoke and a fire. Plain rectangles, no pictures.
import { noise as around } from './cloth.js';

const noise = (x, y) => around(x, y) + 0.5; // 0..1

export const SIZE = { w: 320, h: 180 };
const { w: W, h: H } = SIZE;
const GRASS = ['#4f6b2c', '#5a7832', '#668638', '#465f28'];
const WATER = ['#2f6f7c', '#3a8390', '#58a5ab', '#9fd4cf'];
const bank = (y) => W / 2 + Math.round(Math.sin(y / 27) * 9 + Math.sin(y / 11) * 3);
const TREES = Array.from({ length: 64 }, (_, i) => [Math.floor(noise(i, 3) * W), Math.floor(noise(i, 9) * H)])
  .filter(([x, y]) => Math.abs(x - bank(y)) > 42 && !(x > 36 && x < 122 && y > 44 && y < 140) && !(x > 214 && x < 290 && y > 44 && y < 120)).sort((a, b) => a[1] - b[1]);
const HUTS = [[62, 74], [246, 78]];
const FIRE = [92, 112];
let ground = null;

function rect(g, color, x, y, w, h) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function hut(g, x, y) {
  rect(g, '#1e1815', x - 17, y - 1, 34, 15);
  rect(g, '#7a5230', x - 16, y, 32, 13);
  for (let i = 0; i < 5; i++) rect(g, '#5b3a22', x - 14 + i * 7, y, 1, 13);
  rect(g, '#1e1815', x - 4, y + 3, 8, 10);
  rect(g, '#e8a23c', x - 3, y + 4, 6, 9);
  for (let i = 0; i < 13; i++) rect(g, '#1e1815', x - 21 + i, y - i - 1, 42 - i * 2, 3);
  for (let i = 0; i < 12; i++) rect(g, i % 3 ? '#b98a45' : '#94682f', x - 19 + i, y - i - 1, 38 - i * 2, 1);
}

/** What does not move, painted once. */
function still() {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = c.getContext('2d');
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) rect(g, GRASS[Math.floor(noise(x >> 1, y >> 1) * 1.6 + noise(x >> 4, y >> 4) * 2.4)], x, y, 2, 2);
  for (let y = 0; y < H; y++) {
    const x = bank(y);
    rect(g, '#1e1815', x - 28, y, 56, 1);
    rect(g, '#8a7148', x - 27, y, 54, 1);
    rect(g, WATER[0], x - 23, y, 46, 1);
    rect(g, WATER[1], x - 18, y, 36, 1);
  }
  for (const [x, y] of HUTS) hut(g, x, y);
  for (const [x, y] of TREES) {
    rect(g, '#1e1815', x - 8, y - 15, 17, 15);
    rect(g, '#1e1815', x - 2, y, 5, 5);
    rect(g, '#5b3a22', x - 1, y - 1, 3, 5);
    rect(g, '#2f4d22', x - 7, y - 14, 15, 13);
    rect(g, '#42682b', x - 6, y - 13, 10, 8);
    rect(g, '#5f8a38', x - 4, y - 12, 5, 3);
  }
  return c;
}

/** t: seconds; 0 all the time for people who asked for less motion. */
export function paintBackdrop(g, t) {
  g.drawImage(ground ??= still(), 0, 0);
  for (let i = 0; i < 40; i++) { // ripples run down the river
    const y = Math.floor((noise(i, 1) * H + t * (9 + noise(i, 2) * 7)) % H);
    rect(g, WATER[2 + (i & 1)], bank(y) - 16 + Math.floor(noise(i, 4) * 28), y, 3 + (i % 4), 1);
  }
  const [fx, fy] = FIRE;
  for (const [x, y, from] of [[fx, fy - 8, 0], [HUTS[0][0] + 8, HUTS[0][1] - 12, 5], [HUTS[1][0] - 6, HUTS[1][1] - 12, 9]]) for (let k = 0; k < 6; k++) {
    const up = (t * 0.22 + k / 6 + from * 0.13) % 1;
    g.globalAlpha = 0.34 * (1 - up);
    const s = 3 + Math.floor(up * 4);
    rect(g, '#d9d2c2', x + Math.round(Math.sin(up * 5 + k) * 3 + up * 9), Math.round(y - up * 34), s, s);
  }
  const f = Math.floor(t * 9) % 3;
  g.globalAlpha = 0.16;
  rect(g, '#ffb347', fx - 15 - f, fy - 9, 30 + f * 2, 18);
  rect(g, '#ffb347', fx - 10, fy - 13 - f, 20, 26 + f);
  g.globalAlpha = 1;
  rect(g, '#1e1815', fx - 6, fy, 12, 4);
  rect(g, '#7a4c2a', fx - 5, fy + 1, 10, 2);
  rect(g, '#e2571e', fx - 3, fy - 5 - f, 6, 6 + f);
  rect(g, '#ffb52e', fx - 2, fy - 3 - f, 4, 4 + f);
  rect(g, '#fff1a8', fx - 1, fy - 1, 2, 2);
}
