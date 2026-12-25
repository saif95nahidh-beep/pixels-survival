// Everything that moves on the water. Drawn on the ground, before shadows and whatever stands there:
//   foam      each chunk has a mask of its shores, made once with the ground. The masks in view are
//             joined into one small canvas, and two tiles of lace slide over it, ten steps a second
//   current   light streaks that run along lines traced down the river
//   glints, rings round stones, reeds and posts, and things that float
import { hash2 } from './noise.js';
import { createPixelCanvas } from './palette.js';
import { foamTiles } from './terrainArt.js';

const LIGHT = [0.2, 0.36, 0.52, 0.7].map((a) => `rgba(205,236,230,${a})`);
const DEEP = 'rgba(16,48,64,0.3)';
const STEPS = 10; // a second: foam moves in whole px at the pace of pixel art
const FLOATS = [ // little pictures: rows of [x, y, width, colour]
  [[0, 1, 5, '#4f7a2c'], [1, 0, 3, '#7ea84a'], [4, 1, 2, '#3a5a22']],
  [[0, 0, 4, '#b98a3c'], [1, 1, 4, '#8a5f28']],
  [[0, 1, 9, '#6b4a2c'], [1, 0, 6, '#9a7044'], [8, 0, 2, '#6b4a2c']],
];
const inside = (p, view) => p.x > view.x0 && p.x < view.x1 && p.y > view.y0 && p.y < view.y1;


/** The foam in view, kept between frames. All its canvases are in world px, so they stay small on any screen. */
export class Foam {
  constructor() {
    this.mask = createPixelCanvas(1, 1);
    this.lace = createPixelCanvas(1, 1);
    this.key = '';
    this.step = -1;
  }

  draw(r, chunks, view, time) {
    const wet = chunks.filter((c) => c.foam);
    if (!wet.length) return;
    this.tiles ??= foamTiles();
    // Only the part of the view that has water: a lake in one corner costs little.
    const size = wet[0].foam.width;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const c of wet) {
      const b = { x0: c.cx * size + c.foam.box[0], y0: c.cy * size + c.foam.box[1], x1: c.cx * size + c.foam.box[2], y1: c.cy * size + c.foam.box[3] };
      x0 = Math.min(x0, b.x0);
      y0 = Math.min(y0, b.y0);
      x1 = Math.max(x1, b.x1);
      y1 = Math.max(y1, b.y1);
    }
    // In steps of 64 px, so that a walk does not make it anew on every frame.
    const down = (v) => Math.floor(v / 64) * 64;
    x0 = Math.max(x0, down(view.x0));
    y0 = Math.max(y0, down(view.y0));
    const [w, h] = [Math.min(x1, down(view.x1) + 64) - x0, Math.min(y1, down(view.y1) + 64) - y0];
    if (w < 2 || h < 2) return;
    const key = `${x0},${y0},${w},${h},${wet.map((c) => `${c.cx}:${c.cy}`)}`;
    const step = Math.floor(time * STEPS);
    if (key !== this.key || step !== this.step) {
      if (key !== this.key) {
        for (const c of [this.mask, this.lace]) if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
        const m = this.mask.getContext('2d');
        m.clearRect(0, 0, w, h);
        for (const c of wet) m.drawImage(c.foam, c.cx * c.foam.width - x0, c.cy * c.foam.height - y0);
      }
      this.key = key;
      this.step = step;
      const c = this.lace.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.globalCompositeOperation = 'copy';
      c.drawImage(this.mask, 0, 0);
      c.globalCompositeOperation = 'destination-in';
      this.lay(c, this.tiles[0], x0 - step, y0 - Math.floor(step / 3), w, h);
      this.lay(c, this.tiles[1], x0 + Math.floor(step / 2), y0 + Math.floor(step / 2), w, h);
      c.globalCompositeOperation = 'source-over';
    }
    r.image(this.lace, 0, 0, w, h, x0, y0);
  }

  /** Fills the canvas with a tile, once: a pattern counts as one picture for 'destination-in'. */
  lay(c, tile, x, y, w, h) {
    const T = tile.width;
    const [dx, dy] = [((x % T) + T) % T, ((y % T) + T) % T];
    tile.pattern ??= c.createPattern(tile, 'repeat');
    c.setTransform(1, 0, 0, 1, -dx, -dy);
    c.fillStyle = tile.pattern;
    c.fillRect(dx, dy, w, h);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
}

/** The current, glints and floating bits. chunks: what the renderer keeps of each, from paintGround(). */
export function drawWater(r, chunks, view, time, amount = 1) {
  for (const c of chunks) {
    c.streams.forEach((s, n) => {
      if (n % 3 >= 3 * amount) return;
      const { path } = s;
      const [mx, my] = path[path.length >> 1];
      if (mx < view.x0 - 40 || mx > view.x1 + 40 || my < view.y0 - 40 || my > view.y1 + 40) return;
      // A streak grows out of nothing, slides down the line and runs out at its end.
      const long = 6 + (path.length >> 2); // short, or it would look like rain
      const t = (time * 0.24 * s.speed + s.phase) % 1;
      const head = Math.floor(t * (path.length + long));
      for (let k = Math.max(0, head - long); k < Math.min(path.length, head); k++) {
        const [x, y] = path[k];
        const [nx, ny] = path[Math.min(path.length - 1, k + 1)];
        const mid = 1 - Math.abs((head - k) / long - 0.4) * 1.6;
        if (mid <= 0) continue;
        const steep = Math.abs(ny - y) > Math.abs(nx - x);
        r.rect(x, y, steep ? 1 : 2, steep ? 2 : 1, LIGHT[mid > 0.7 ? 2 : mid > 0.35 ? 1 : 0]);
        if (mid > 0.6) r.rect(x + (steep ? 1 : 0), y + (steep ? 0 : 1), steep ? 1 : 2, steep ? 2 : 1, DEEP);
      }
    });
    for (const p of c.ripples) {
      if (!inside(p, view)) continue;
      const own = hash2(41, p.x, p.y);
      // The sun catches a crest for a moment.
      const glint = Math.sin(time * (1.1 + own) + p.phase * 3);
      if (glint > 0.82) {
        r.rect(p.x - 1, p.y, 4, 1, LIGHT[2]);
        if (glint > 0.94) {
          r.rect(p.x, p.y, 2, 1, 'rgba(255,255,246,0.9)');
          r.rect(p.x + 1, p.y - 1, 1, 3, LIGHT[1]);
        }
      } else if (own > 0.55) {
        const turn = time * 0.42 + p.phase;
        const t = turn - Math.floor(turn);
        const len = Math.round(p.len * Math.sin(t * Math.PI));
        if (len > 2) r.rect(Math.round(p.x - len / 2 + t * 10), p.y, len, 1, LIGHT[0]);
      }
      if (own < 0.03) {
        const x = Math.round(p.x + Math.sin(time * 0.21 + p.phase) * 9);
        const y = p.y + 5 + Math.round(Math.sin(time * 1.4 + p.phase));
        for (const [dx, dy, w, color] of FLOATS[Math.floor(own * 1e4) % FLOATS.length]) r.rect(x + dx, y + dy, w, 1, color);
        r.rect(x - 1, y + 2, 7, 1, LIGHT[0]);
      }
    }
  }
}

/** Rings that leave a reed, a stone or a post now and then, on their own. */
export function drawIdleRing(r, x, y, size, time) {
  const own = hash2(43, x | 0, y | 0);
  const t = (time * (0.3 + own * 0.12) + own * 7) % 1.6;
  if (t < 1) ellipse(r, x, y, size * (0.7 + t * 1.1), t);
}

function ellipse(r, x, y, rx, p) {
  const n = Math.max(10, Math.round(rx * 1.6));
  const color = LIGHT[p < 0.3 ? 2 : p < 0.7 ? 1 : 0];
  for (let k = 0; k < n; k++) {
    if (p > 0.45 && (k * 5) % 7 < 3) continue; // breaks up as it spreads
    const a = (k / n) * Math.PI * 2;
    r.rect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * rx * 0.42), 2, 1, color);
  }
}

/** Foam round a stone in the river: brighter where the current meets it, on the left. */
export function drawStoneFoam(r, x, y, w, h, time) {
  const [rx, ry] = [w / 2 + 2, h / 2 + 1];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const p = Math.sin(time * 2.1 + k * 1.3 + x) + (Math.cos(a) < -0.3 ? 0.7 : 0);
    if (p < 0.1) continue;
    const out = p > 1 ? 1 : 0;
    r.rect(Math.round(x + Math.cos(a) * (rx + out)) - 1, Math.round(y + Math.sin(a) * (ry + out)), 3, 1, LIGHT[p > 0.9 ? 3 : 1]);
  }
}

/** Rings that widen and fade. */
export function drawRings(r, rings) {
  for (const { x, y, t, size } of rings) {
    const p = t / 1.1;
    const rx = (5 + p * 19) * size;
    const n = Math.max(8, Math.round(rx * 1.5));
    const color = LIGHT[p < 0.3 ? 3 : p < 0.65 ? 2 : 0];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      if (p > 0.5 && k % 3 === 0) continue; // breaks up as it spreads
      r.rect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * rx * 0.42), 2, 1, color);
    }
  }
}
