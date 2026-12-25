// Art added after the first atlas: animals, cave mouths, stumps, ores and the later
// states of a campfire. Drawn once at start-up and packed into its own offscreen canvas.
import { hash2 } from './noise.js';
import { OUTLINE, TONES, createPixelCanvas, rgb } from './palette.js';
import { packRows } from './sprites.js';

const list = (...colors) => colors.map(rgb);
const TONE = {
  rabbit: list('#5a4038', '#9c7852', '#d8b585'),
  deer: list('#5a2f28', '#a0633a', '#d8a062'),
  wolf: list('#343a49', '#69717f', '#a9aeb3'),
  cream: list('#a08c78', '#d6c3a0', '#f4e8c8'),
  gold: list('#6b4f2e', '#b98f3e', '#f3d97a'),
  flint: list('#5a6474', '#98a4b2', '#dde4ea'),
  ash: list('#4a474c', '#85807e', '#bdb6ab'),
  char: list('#2e2224', '#4f3830', '#7a5440'),
  dark: list('#1f1a1c', '#241e20', '#2a2325'),
};
const BLACKEST = OUTLINE;

const shade = (ramp, v) => ramp[v < 0.38 ? 0 : v < 0.68 ? 1 : 2];

/** Pixels with a size. Shapes are lit from the upper left. */
class Grid {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  has(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[(y * this.w + x) * 4 + 3] > 0;
  }

  dot(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.data.set([c[0], c[1], c[2], 255], (y * this.w + x) * 4);
    return this;
  }

  /** A shaded ellipse; bias makes all of it lighter or darker. */
  oval(cx, cy, rx, ry, ramp, bias = 0, seed = 1) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy > 1) continue;
        this.dot(x, y, shade(ramp, 0.55 - dx * 0.16 - dy * 0.42 + bias + (hash2(seed, x >> 1, y) - 0.5) * 0.16));
      }
    }
    return this;
  }

  /** A tapering limb. */
  limb(x0, y0, x1, y1, w0, w1, ramp, bias = 0) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) || 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const r = (w0 + (w1 - w0) * t) / 2;
      for (let d = -r; d <= r; d += 0.5) this.dot(x0 + (x1 - x0) * t + d, y0 + (y1 - y0) * t, shade(ramp, 0.56 - (d / (r + 0.1)) * 0.24 + bias));
    }
    return this;
  }

  outline(c = OUTLINE) {
    const edge = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!this.has(x, y) && (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1))) edge.push([x, y]);
      }
    }
    for (const [x, y] of edge) this.dot(x, y, c);
    return this;
  }
}

// --- Animals, all facing right ------------------------------------------------

function rabbit(frame) {
  const g = new Grid(30, 26);
  const R = TONE.rabbit;
  const hop = frame === 1;
  const y = hop ? -3 : 0;
  g.oval(5, 17 + y, 3, 3, TONE.cream, 0.1); // tail
  if (hop) g.limb(9, 17, 3, 22, 4, 2, R, -0.1).limb(18, 16, 24, 21, 3, 2, R);
  else g.limb(9, 21, 15, 23, 4, 3, R).limb(19, 18, 20, 23, 3, 2, R, 0.1);
  g.oval(12, 16 + y, 8, hop ? 5 : 7, R);
  g.limb(20, 8 + y, 16, 1 + y, 3, 2, R, -0.15).limb(22, 8 + y, 20, 0 + y, 3, 2, R, 0.05);
  g.oval(21, 11 + y, 5, 4, R, 0.08).oval(17, 18 + y, 4, 3, TONE.cream);
  g.outline();
  return g.dot(23, 10 + y, OUTLINE).dot(26, 12 + y, rgb('#8a4a48'));
}

/** Four legs; swing moves the near and far pair apart. */
function legs(g, xs, top, foot, swing, w, ramp) {
  const [back, front] = xs;
  for (const [x, s, bias] of [[back + 3, -swing, -0.3], [front + 3, swing, -0.3], [back, swing, 0], [front, -swing, 0]]) {
    g.limb(x, top, x + s * 0.4, (top + foot) / 2, w + 1, w, ramp, bias).limb(x + s * 0.4, (top + foot) / 2, x + s, foot, w, w - 1, ramp, bias - 0.1);
  }
}

function deer(frame) {
  const g = new Grid(66, 66);
  const D = TONE.deer;
  legs(g, [15, 38], 38, 61, [0, 6, -6][frame], 4, D);
  g.oval(10, 31, 3, 5, TONE.cream, 0.05);
  g.oval(27, 34, 18, 10, D);
  for (const [x, y] of [[18, 29], [24, 27], [30, 30], [22, 33], [36, 28], [15, 33]]) g.dot(x, y, TONE.cream[2]).dot(x + 1, y, TONE.cream[1]);
  g.oval(29, 41, 12, 3, TONE.cream, -0.05);
  g.limb(41, 31, 49, 17, 10, 6, D);
  for (const [bias, x] of [[-0.2, 46], [0.05, 50]]) { // antlers
    g.limb(x, 12, x - 3, 3, 2, 1, TONES.twig, bias).limb(x - 2, 6, x + 4, 2, 1, 1, TONES.twig, bias);
  }
  g.limb(46, 14, 40, 11, 4, 2, D, -0.1);
  g.oval(51, 16, 6, 5, D, 0.05).limb(53, 17, 60, 19, 6, 4, D, 0.05);
  g.outline();
  return g.dot(53, 15, OUTLINE).dot(61, 18, OUTLINE).dot(60, 18, OUTLINE);
}

function wolf(frame) {
  const g = new Grid(68, 44);
  const W = TONE.wolf;
  legs(g, [17, 41], 25, 40, [0, 6, -6][frame], 4, W);
  g.limb(13, 20, 2, 28, 7, 2, W, -0.15); // tail
  g.oval(28, 21, 17, 8, W).oval(41, 19, 9, 10, W, 0.02).oval(30, 27, 13, 2, TONE.cream, -0.2);
  for (let x = 14; x < 46; x += 3) g.limb(x, 14 + (hash2(4, x, 1) > 0.5 ? 1 : 0), x - 2, 12, 2, 1, W, -0.3); // rough back
  g.limb(47, 10, 45, 3, 5, 1, W, -0.3).limb(52, 10, 52, 3, 5, 1, W, -0.1);
  g.oval(50, 13, 8, 6, W, 0.04).limb(54, 15, 63, 17, 6, 4, W, 0.1).limb(52, 19, 60, 19, 3, 2, TONE.cream);
  g.outline();
  return g.dot(64, 15, OUTLINE).dot(63, 15, OUTLINE).dot(54, 11, rgb('#ffd75e')).dot(55, 11, rgb('#ffd75e')).dot(55, 12, OUTLINE);
}

// --- Things -------------------------------------------------------------------

function stump(seed) {
  const g = new Grid(44, 26);
  const W = TONES.wood;
  for (const side of [-1, 1]) g.limb(22 + side * 8, 14, 22 + side * 18, 22 - (seed % 2), 7, 2, W, -side * 0.1);
  for (let y = 8; y < 22; y++) {
    const half = 11 + Math.max(0, y - 16) * 0.6;
    for (let d = -half; d <= half; d++) g.dot(22 + d, y, shade(W, 0.52 - (d / half) * 0.3 + (hash2(seed, Math.round(d), y >> 2) - 0.5) * 0.3));
  }
  for (let y = -5; y <= 5; y++) { // the cut, with rings
    for (let x = -11; x <= 11; x++) {
      const d = Math.hypot(x / 11, y / 5);
      if (d <= 1) g.dot(22 + x, 8 + y, d > 0.88 ? W[0] : TONES.twig[Math.sin(d * 15) > 0 ? 2 : 1]);
    }
  }
  return g.outline();
}

function crystal(g, x, y, h, lean, ramp) {
  for (let i = 0; i < h; i++) {
    const half = Math.min(3, (i + 1) * 0.55);
    const cx = x + lean * (1 - i / h);
    for (let d = -half; d <= half; d++) g.dot(cx + d, y - h + i, ramp[d < -0.6 ? 2 : d < 1 ? 1 : 0]);
  }
}

function crystals(seed) {
  const g = new Grid(84, 60);
  const flip = seed % 2 ? -1 : 1;
  for (const [x, y, h, lean] of [[30, 26, 13, -4], [38, 22, 17, 1], [46, 27, 14, 5], [54, 36, 11, 4], [27, 40, 10, -4], [42, 41, 12, 2]]) {
    crystal(g, 42 + (x - 42) * flip, y, h, lean * flip, TONE.flint);
  }
  return g.outline();
}

function pyrite(big) {
  const k = big ? 1.6 : 1;
  const g = new Grid(Math.round(24 * k), Math.round(22 * k));
  for (const [x, y, s] of [[3, 9, 9], [11, 4, 9], [10, 12, 7]]) { // cubes
    const [X, Y, S] = [x * k, y * k, s * k];
    for (let j = 0; j < S; j++) {
      for (let i = 0; i < S; i++) {
        g.dot(X + i, Y + j, j < S * 0.3 ? TONE.gold[2] : i < S * 0.6 ? TONE.gold[1] : TONE.gold[0]);
      }
    }
  }
  return g.outline();
}

function plank(big) {
  const k = big ? 1.45 : 1;
  const g = new Grid(Math.round(32 * k), Math.round(24 * k));
  for (const [dx, dy, bias] of [[2, 5, -0.12], [0, 0, 0.08]]) {
    for (let x = 3 * k; x < 27 * k; x++) {
      const y = (17 + dy - x / k * 0.42) * k;
      for (let j = 0; j < 5 * k; j++) g.dot(x + dx, y - 3 * k + j, shade(TONES.twig, 0.75 - (j / (5 * k)) * 0.5 + bias + (hash2(9, x >> 3, Math.round(j)) - 0.5) * 0.3));
    }
  }
  return g.outline();
}

function burntMeat(big) {
  const k = big ? 1.4 : 1;
  const g = new Grid(Math.round(30 * k), Math.round(26 * k));
  g.limb(4 * k, 23 * k, 27 * k, 3 * k, 2 * k, 2 * k, TONES.twig);
  g.oval(10 * k, 17 * k, 5 * k, 5 * k, TONE.char, 0, 3).oval(16 * k, 12 * k, 5 * k, 5 * k, TONE.char, 0.05, 4).oval(22 * k, 7 * k, 4 * k, 4 * k, TONE.char, 0, 5);
  return g.outline();
}

function unlitTorch() {
  const g = new Grid(26, 34);
  g.limb(5, 31, 17, 11, 5, 5, TONES.wood);
  g.oval(18, 8, 6, 6, TONES.twig, 0, 2);
  for (const d of [-3, 0, 3]) g.limb(13, 9 + d, 23, 6 + d, 1, 1, TONES.wood, 0.1);
  return g.outline();
}

/** A post with a bound head. The flame on it is drawn by civilization.js. */
function standTorch() {
  const g = new Grid(18, 50);
  g.limb(9, 47, 9, 13, 5, 4, TONES.wood);
  g.limb(5, 47, 13, 47, 3, 3, TONES.wood, -0.1);
  g.oval(9, 10, 5, 5, TONES.twig, 0, 2);
  for (const d of [0, 3]) g.limb(4, 9 + d, 14, 8 + d, 1, 1, TONES.wood, 0.1);
  return g.outline();
}

function caveMouth(outside) {
  const g = new Grid(88, 70);
  const cx = 44;
  const base = 66;
  // a rim of fitted stones
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (i / 10);
    g.oval(cx - Math.cos(a) * 33, base - 6 - Math.sin(a) * 45, 9, 8, TONES.stone, 0.1 - (i / 10) * 0.16, i + 5);
  }
  g.outline();
  for (let y = 12; y <= base; y++) {
    const t = Math.min(1, (y - 12) / 34);
    const half = 27 * Math.sqrt(1 - (1 - t) ** 2);
    for (let d = -half; d <= half; d++) {
      const inner = 1 - Math.max(Math.abs(d) / 27, 1 - t);
      const down = (y - 12) / (base - 12);
      let c;
      if (outside) c = down > 0.8 && inner > 0.12 ? TONE.dark[2] : inner > 0.35 ? BLACKEST : TONE.dark[1];
      else c = [rgb('#7b93a0'), rgb('#a9c4bf'), rgb('#dfe9c9'), rgb('#fff6d0')][Math.min(3, Math.floor((inner * 2.4 + (1 - down) * 0.9 + hash2(3, d >> 1, y >> 1) * 0.25)))];
      g.dot(cx + d, y, c);
    }
  }
  return g;
}

const FIRE = { w: 62, h: 92, x: 31, y: 77 };

function bigFlames(frame) {
  const g = new Grid(FIRE.w, FIRE.h);
  const sway = Math.sin((frame / 4) * Math.PI * 2);
  const lift = Math.cos((frame / 4) * Math.PI * 2);
  // tongues: x of the root, height, half width, lean
  const tongues = [
    [FIRE.x, 66 + lift * 4, 15, sway * 4],
    [FIRE.x - 11, 42 - lift * 6, 8.5, -4 + sway * 2],
    [FIRE.x + 11, 46 + sway * 6, 8.5, 4 + lift * 2],
  ];
  const base = FIRE.y + 3;
  for (let y = 4; y <= base; y++) {
    for (let x = 0; x < FIRE.w; x++) {
      let heat = 0;
      for (const [root, height, half, lean] of tongues) {
        const t = (base - y) / height;
        if (t > 1) continue;
        const mid = root + lean * t * t + Math.sin(t * 8 + frame * 1.57) * 2.2 * t;
        const width = half * Math.pow(1 - t, 0.75) * (0.62 + Math.sin(Math.min(1, t * 2.6) * Math.PI) * 0.4);
        const inside = 1 - Math.abs(x - mid) / (width + 0.3);
        if (inside > 0) heat = Math.max(heat, inside * (1.15 - t * 0.75));
      }
      if (heat > 0) g.dot(x, y, TONES.fire[heat > 0.62 ? 2 : heat > 0.3 ? 1 : 0]);
    }
  }
  for (let k = 0; k < 4; k++) g.dot(FIRE.x - 16 + k * 11 + sway * 2, 4 + ((k * 9 + (3 - frame) * 5) % 22), TONES.fire[k % 2]);
  return g;
}

function ashHeap() {
  const g = new Grid(62, 66);
  g.oval(31, 51, 17, 6, TONE.ash, 0.02, 8);
  g.limb(22, 52, 30, 48, 3, 2, TONE.char).limb(41, 53, 34, 49, 3, 2, TONE.char).limb(28, 54, 35, 55, 2, 2, TONE.char);
  return g;
}

/** Adds to `art`, which already holds the first atlas: the campfire ring and boulders are reused from it. */
export function addWildArt(art) {
  const [ring] = art.campfire_ring;
  const stamp = (ctx, s, dx, dy, from = 0) => ctx.drawImage(s.img, s.sx, s.sy + from, s.w, s.h - from, dx, dy + from, s.w, s.h - from);
  const front = ring.h - ring.foot + 3; // from this row down only the near stones are left

  const boxes = [];
  const add = (name, foot, w, h, draw) => boxes.push({ name, foot, w, h, draw });
  const grid = (name, foot, g) => add(name, foot, g.w, g.h, (ctx) => ctx.drawImage(asCanvas(g), 0, 0));

  for (const k of [0, 1]) grid('rabbit', 3, rabbit(k));
  for (const k of [0, 1, 2]) {
    grid('deer', 4, deer(k));
    grid('wolf', 3, wolf(k));
  }
  for (const k of [0, 1, 2]) grid('stump', 5, stump(k));
  grid('pyrite', 2, pyrite(true));
  grid('pyrite_ground', 3, pyrite(false));
  grid('plank', 2, plank(true));
  grid('plank_ground', 4, plank(false));
  grid('burntmeat', 2, burntMeat(true));
  grid('burntmeat_ground', 3, burntMeat(false));
  grid('torch_unlit', 2, unlitTorch());
  grid('standtorch', 4, standTorch());
  grid('cave_mouth', 5, caveMouth(true));
  grid('cave_exit', 5, caveMouth(false));
  for (const k of [0, 1]) {
    const rock = art.boulder[k];
    add('flintvein', rock.foot, rock.w, rock.h, (ctx) => {
      stamp(ctx, rock, 0, 0);
      ctx.drawImage(asCanvas(crystals(k)), 0, 0);
    });
  }
  for (const k of [0, 1, 2, 3]) {
    add('campfire_big', ring.foot, FIRE.w, FIRE.h, (ctx) => {
      const dy = FIRE.h - ring.h;
      stamp(ctx, ring, 0, dy);
      ctx.drawImage(asCanvas(bigFlames(k)), 0, 0);
      stamp(ctx, ring, 0, dy, front);
    });
  }
  add('campfire_ash', ring.foot, ring.w, ring.h, (ctx) => {
    stamp(ctx, ring, 0, 0);
    ctx.drawImage(asCanvas(ashHeap()), 0, 0);
    stamp(ctx, ring, 0, 0, front);
  });

  const WIDTH = 512;
  const height = packRows(boxes, WIDTH);
  const sheet = createPixelCanvas(WIDTH, height, (ctx) => {
    for (const b of boxes) {
      ctx.save();
      ctx.translate(b.x, b.y);
      b.draw(ctx);
      ctx.restore();
    }
  });
  for (const b of boxes) (art[b.name] ??= []).push({ img: sheet, sx: b.x, sy: b.y, w: b.w, h: b.h, foot: b.foot });
}

function asCanvas(g) {
  return createPixelCanvas(g.w, g.h, (ctx) => ctx.putImageData(new ImageData(g.data, g.w, g.h), 0, 0));
}
