// Bodies in motion. The asset sheet has five poses; every other frame is put together here
// from the sheet's own torso with arms and legs that bend at elbow and knee.
//
// A pose is a grid of letters, as in bodyData.js, so clothes, skin and build are painted on
// it like on any other. mx and my say which spot of the resting body a pixel belongs to.
// Coordinates are those of BODY.walk0: the middle is x = 18, the soles are at y = 73.
import { BODY } from './bodyData.js';

const W = 80;
const H = 75;
const OX = 22; // where column 0 of walk0 lands
const WAIST = 55;
const ARM = [11.5, 12.5];
const LEG = [8.5, 9];
const NEAR = [11, 27]; // shoulders
const FAR = [23, 27];

/** Second joint of a two-part limb from a to b. side -1 or 1 picks the way it bends. */
export function bend([ax, ay], [bx, by], [l1, l2], side) {
  const far = Math.hypot(bx - ax, by - ay) || 0.01;
  const d = Math.min(far, l1 + l2 - 0.05);
  const turn = Math.atan2(by - ay, bx - ax);
  const open = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  return {
    joint: [ax + Math.cos(turn + open * side) * l1, ay + Math.sin(turn + open * side) * l1],
    end: [ax + Math.cos(turn) * d, ay + Math.sin(turn) * d],
  };
}

class Grid {
  constructor() {
    const rows = (v) => Array.from({ length: H }, () => Array(W).fill(v));
    Object.assign(this, { parts: rows('.'), light: rows('0'), mx: rows(0), my: rows(0) });
  }

  put(x, y, part, light, mx, my) {
    x = Math.round(x) + OX;
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    this.parts[y][x] = part;
    this.light[y][x] = Math.max(0, Math.min(15, Math.round(light))).toString(16);
    this.mx[y][x] = mx;
    this.my[y][x] = my;
  }

  /** Strokes of [x0, y0, x1, y1, r0, r1], outlined where they cross what is already there. */
  limb(strokes, part, my0, my1, dim = 0) {
    const spots = [];
    strokes.forEach(([x0, y0, x1, y1, r0, r1], k) => {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5) || 1;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        spots.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r0 + (r1 - r0) * t, my0 + (my1 - my0) * ((k + t) / strokes.length)]);
      }
    });
    for (const [x, y, r] of spots) this.disc(x, y, r + 1, (px, py) => this.put(px, py, '#', 0, 5, 45));
    for (const [x, y, r, my] of spots) {
      this.disc(x, y, r, (px, py, dx, dy) => this.put(px, py, part, 10.5 - dim - (dx * 0.5 + dy * 0.8) * 3.4, 5, Math.round(my)));
    }
  }

  disc(x, y, r, fn) {
    for (let py = Math.ceil(y - r); py <= y + r; py++) {
      for (let px = Math.ceil(x - r); px <= x + r; px++) {
        const dx = (px - x) / r;
        const dy = (py - y) / r;
        if (dx * dx + dy * dy <= 1) fn(px, py, dx, dy);
      }
    }
  }
}

/** The sheet's walking torso without its arms and legs: [y, first x, cells, light]. */
const TORSO = (() => {
  const { parts, light } = BODY.walk0;
  const out = [];
  for (let y = 21; y <= 55; y++) {
    const xs = [...parts[y]].flatMap((c, x) => (/[Ttbk]/.test(c) ? [x] : []));
    if (!xs.length) continue;
    const from = y > 22 && y < 42 ? Math.min(xs[0], 10) : xs[0]; // the back, which an arm hides on the sheet
    const cells = [];
    for (let x = from; x <= xs.at(-1); x++) {
      const own = /[Ttbk#]/.test(parts[y][x]) && x >= xs[0];
      cells.push(own ? [parts[y][x], parseInt(light[y][x], 16)] : [y < 34 ? 'T' : 't', 7]);
    }
    out.push([y, from, cells]);
  }
  return out;
})();

/**
 * One side-view frame.
 *   lean   px the shoulders are ahead of the hips      drop   px the body is lowered
 *   near, far   where the hands are, or null to leave an arm out
 *   legs   two of {foot: [x, y], knee: [x, y]?, tip}   tip turns the toes down
 */
export function sidePose({ lean = 0, drop = 0, near = [9, 48], far = [27, 46], elbows = [1, 1], legs }) {
  const g = new Grid();
  const shift = (y) => Math.round((lean * (WAIST - y)) / (WAIST - 27));
  const shoulder = ([x, y]) => [x + shift(y), y + drop];
  const arm = (from, to, side, dim) => {
    const a = shoulder(from);
    const { joint, end } = bend(a, to, ARM, side);
    g.limb([[...a, ...joint, 3.2, 2.7], [...joint, ...end, 2.7, 2.2]], 'A', 24, 50, dim);
    g.disc(...end, 2.9, (x, y, dx, dy) => g.put(x, y, 'A', 11 - dim - (dx + dy) * 2, 5, 52));
    return end;
  };
  const leg = (hip, { foot, knee, tip = 0 }, dim) => {
    const ankle = [foot[0] - 1, foot[1] - 4];
    const b = knee ? { joint: knee, end: ankle } : bend(hip, ankle, LEG, -1);
    g.limb([[...hip, ...b.joint, 4.2, 3.7], [...b.joint, ...b.end, 3.6, 2.6]], 'L', 54, 66, dim);
    g.limb([[b.end[0], b.end[1] + 2, b.end[0] + 6, b.end[1] + 2.6 + tip, 2.4, 1.7]], 'F', 69, 72, dim);
  };
  const farEnd = far && arm(FAR, far, elbows[1], 2.5);
  leg([20, 54 + drop], legs[1], 1.5);
  leg([13, 54 + drop], legs[0], 0);
  for (const [y, from, cells] of TORSO) {
    if (y + drop >= H) continue;
    cells.forEach(([c, l], i) => g.put(from + i + shift(y), y + drop, c, l, from + i, y));
  }
  const nearEnd = near && arm(NEAR, near, elbows[0], 0);
  const hand = nearEnd ?? farEnd;
  return {
    ...g, w: W, h: H, base: 'walk0', middle: 17 + OX,
    head: ['side', 10 + OX + shift(12), 1 + drop],
    hand: hand && [hand[0] - 18, hand[1] - H + 2],
    far: farEnd && [farEnd[0] - 18, farEnd[1] - H + 2],
  };
}

/** A pose from the sheet, with the place of the hand that holds things. */
const held = (pose, x, y) => ({ ...pose, hand: [x - pose.w / 2, y - pose.h + 2] });

/** Chest and head one pixel higher. */
function breathe(pose) {
  const cut = 44;
  const rise = (rows) => rows.map((row, y) => (y < cut ? rows[y + 1] : row));
  const [view, x, y] = pose.head;
  return { ...pose, head: [view, x, y - 1], parts: rise(pose.parts), light: rise(pose.light), hand: [pose.hand[0], pose.hand[1] - 1] };
}

/** Front and back views have no walk art on the sheet, so one leg is lifted at a time. */
function stepPose(pose, left, lift = 5) {
  const cut = Math.round(pose.h * 0.76);
  const mid = pose.w >> 1;
  const blank = '.'.repeat(pose.w);
  const shift = (rows, empty) => rows.map((row, y) => {
    if (y < cut) return y ? rows[y - 1] : empty;
    const lifted = rows[y + lift] ?? empty;
    return left ? lifted.slice(0, mid) + row.slice(mid) : row.slice(0, mid) + lifted.slice(mid);
  });
  const [view, x, y] = pose.head;
  return { ...pose, head: [view, x, y + 1], parts: shift(pose.parts, blank), light: shift(pose.light, '0'.repeat(pose.w)), hand: [pose.hand[0], pose.hand[1] + 1] };
}

/** One of six moments of a run; the legs go round half a turn apart. */
function runPose(k) {
  const a = (k / 6) * Math.PI * 2;
  const foot = (p) => ({ foot: [17 + Math.cos(p) * 13, 73 - Math.max(0, Math.sin(p)) * 13], tip: Math.max(0, Math.sin(p)) * 2 });
  const hand = ([x], p) => [x + 6 + Math.cos(p) * 13, 42 - Math.cos(p) * 5];
  return sidePose({
    lean: 5, drop: k % 3 === 0 ? 2 : k % 3 === 1 ? 0 : -1,
    legs: [foot(-a), foot(-a + Math.PI)], near: hand(NEAR, -a + Math.PI), far: hand(FAR, -a),
  });
}

/** The standing body from the front without its arms, for poses that need them elsewhere. */
const TRUNK = (() => {
  const { front } = BODY;
  const parts = front.parts.map((row, y) => [...row].map((c, x) => (y > 23 && y < 54 && (x < 8 || x > 24 || (/[Aa]/.test(c))) ? '.' : c)));
  return { parts, light: front.light.map((row) => [...row]) };
})();

/** A frame seen from the front. near, far: the hands. lift: px the whole body is off the ground. */
function frontPose({ near, far, lift = 0, elbows = [1, -1], face }) {
  const g = new Grid();
  const ox = W / 2 - OX - 16;
  for (let y = 0; y < BODY.front.h; y++) {
    for (let x = 0; x < BODY.front.w; x++) {
      const c = TRUNK.parts[y][x];
      if (c !== '.') g.put(x + ox, y - lift - 1, c, parseInt(TRUNK.light[y][x], 16), x, y);
    }
  }
  const ends = [[7, 27, near, elbows[0]], [25, 27, far, elbows[1]]].map(([x, y, to, side]) => {
    const a = [x + ox, y - lift];
    const { joint, end } = bend(a, [to[0] + ox, to[1] - lift], ARM, side);
    g.limb([[...a, ...joint, 3.4, 2.8], [...joint, ...end, 2.8, 2.3]], 'A', 24, 50);
    g.disc(...end, 2.9, (px, py, dx, dy) => g.put(px, py, 'A', 11 - (dx + dy) * 2, 5, 52));
    return [end[0] + OX - W / 2, end[1] - H + 2];
  });
  return { ...g, w: W, h: H, base: 'front', middle: W / 2, head: ['front', W / 2 - 16, -lift - 1], hand: ends[0], far: ends[1], face };
}

const wide = [{ foot: [5, 73] }, { foot: [27, 73] }];
const kneel = [{ foot: [0, 73], knee: [11, 70], tip: 1 }, { foot: [28, 73], knee: [28, 61] }];
const low = [{ foot: [8, 73] }, { foot: [25, 73] }];
const both = (x, y, dx, dy) => ({ near: [x, y], far: [x + dx, y + dy] });
const still = { front: held(BODY.front, 29, 48), side: held(BODY.side, 8, 49), back: held(BODY.back, 3, 47) };

/** name -> the function that makes the pose. */
export const POSES = {
  front: () => still.front,
  side: () => still.side,
  back: () => still.back,
  walk0: () => held(BODY.walk0, 5, 46),
  walk2: () => held(BODY.walk2, 36, 44),
  // between the two steps on the sheet
  walk1: () => sidePose({ lean: 1, drop: 1, legs: [{ foot: [4, 69], tip: 2 }, { foot: [21, 73] }], near: [8, 48], far: [28, 45] }),
  walk1b: () => sidePose({ lean: 1, legs: [{ foot: [18, 67], tip: 1 }, { foot: [15, 73] }], near: [17, 49], far: [24, 48] }),
  walk3: () => sidePose({ lean: 1, drop: 1, legs: [{ foot: [21, 73] }, { foot: [4, 69], tip: 2 }], near: [22, 47], far: [20, 49] }),
  walk3b: () => sidePose({ lean: 1, legs: [{ foot: [15, 73] }, { foot: [18, 67], tip: 1 }], near: [12, 50], far: [27, 47] }),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((k) => [`run${k}`, () => runPose(k)])),
  ...Object.fromEntries(['front', 'side', 'back'].map((v) => [`${v}_breath`, () => breathe(still[v])])),
  ...Object.fromEntries(['front', 'back'].flatMap((v) => [0, 1].flatMap((k) => [
    [`${v}_step${k}`, () => stepPose(still[v], !k)], [`${v}_low${k}`, () => stepPose(still[v], !k, 2)],
  ]))),
  // celebrate: arms up, and a hop
  cheer0: () => frontPose({ near: [2, 12], far: [30, 12], face: 'happy' }),
  cheer1: () => frontPose({ near: [-1, 6], far: [33, 6], lift: 4, face: 'happy' }),
  cheer2: () => frontPose({ near: [3, 18], far: [29, 18], face: 'happy' }),
  // hurt: knocked back, and catching the balance again
  hurt0: () => ({ ...sidePose({ lean: -7, drop: 1, legs: [{ foot: [6, 73] }, { foot: [30, 69], tip: -1 }], near: [4, 38], far: [33, 27], elbows: [1, -1] }), face: 'hurt' }),
  hurt1: () => ({ ...sidePose({ lean: -4, drop: 3, legs: [{ foot: [3, 73] }, { foot: [28, 73] }], near: [14, 41], far: [27, 38] }), face: 'hurt' }),
  // asleep under a hide, or down for good; survivor.js lays these on their side
  asleep0: () => ({ ...still.front, face: 'sleep', lying: true }),
  asleep1: () => ({ ...breathe(still.front), face: 'sleep', lying: true }),
  down: () => ({ ...frontPose({ near: [-2, 40], far: [33, 34] }), face: 'sleep', lying: true }),
  // swim: head and arms above the water
  ...Object.fromEntries([0, 1, 2, 3].map((k) => [`swim${k}`, () => {
    const a = (k / 4) * Math.PI * 2;
    return sidePose({ lean: 10, drop: 2, legs: low, near: [22 + Math.cos(a) * 17, 32 - Math.sin(a) * 10], far: [24 - Math.cos(a) * 17, 32 + Math.sin(a) * 10] });
  }])),
  // chop: back over the shoulder, round, into the wood, and out again
  chop0: () => sidePose({ lean: 1, legs: wide, ...both(16, 25, 5, -5) }),
  chop1: () => sidePose({ lean: -3, legs: wide, ...both(5, 17, 4, -4), elbows: [1, -1] }),
  chop2: () => sidePose({ lean: 4, legs: wide, ...both(36, 28, 5, -1) }),
  chop3: () => sidePose({ lean: 8, drop: 3, legs: wide, ...both(37, 45, 6, 1) }),
  chop4: () => sidePose({ lean: 5, drop: 1, legs: wide, ...both(32, 41, 6, -3) }),
  // mine: higher and straighter down
  mine0: () => sidePose({ lean: 0, legs: wide, ...both(19, 18, 4, -5), elbows: [-1, -1] }),
  mine1: () => sidePose({ lean: -4, drop: -1, legs: wide, ...both(9, 6, 5, -2), elbows: [-1, -1] }),
  mine2: () => sidePose({ lean: 5, drop: 1, legs: wide, ...both(37, 27, 4, 2) }),
  mine3: () => sidePose({ lean: 12, drop: 5, legs: wide, ...both(39, 53, 4, 4) }),
  mine4: () => sidePose({ lean: 8, drop: 3, legs: wide, ...both(34, 47, 5, 1) }),
  // spear: held level in both hands
  spear0: () => sidePose({ lean: -1, drop: 2, legs: wide, near: [3, 42], far: [22, 41] }),
  spear1: () => sidePose({ lean: 8, drop: 4, legs: [{ foot: [2, 73] }, { foot: [31, 73] }], near: [29, 41], far: [43, 40] }),
  spear2: () => sidePose({ lean: 3, drop: 3, legs: wide, near: [14, 42], far: [30, 41] }),
  throw0: () => sidePose({ lean: -4, legs: wide, near: [-3, 18], far: [32, 30], elbows: [1, 1] }),
  throw1: () => sidePose({ lean: 7, drop: 2, legs: [{ foot: [2, 73] }, { foot: [29, 73] }], near: [35, 27], far: [18, 47] }),
  aim: () => sidePose({ lean: 1, drop: 1, legs: wide, near: [27, 34], far: [41, 33] }),
  // fire: on one knee, hands turning the drill or striking the flint
  ...Object.fromEntries([0, 1, 2, 3].map((k) => [`fire${k}`, () => {
    const d = [-3, 0, 3, 0][k];
    return sidePose({ lean: 8, drop: 12, legs: kneel, near: [34, 56 + d], far: [38, 56 - d] });
  }])),
  // craft: kneeling over the work, hammering
  craft0: () => sidePose({ lean: 4, drop: 12, legs: kneel, near: [28, 31], far: [36, 59] }),
  craft1: () => sidePose({ lean: 6, drop: 12, legs: kneel, near: [35, 42], far: [36, 59] }),
  craft2: () => sidePose({ lean: 9, drop: 12, legs: kneel, near: [33, 57], far: [38, 60] }),
  // forage: down, reach, and back up with it
  forage0: () => sidePose({ lean: 8, drop: 8, legs: low, near: [31, 55], far: [27, 58] }),
  forage1: () => sidePose({ lean: 15, drop: 14, legs: low, near: [39, 67], far: [30, 66] }),
  forage2: () => sidePose({ lean: 9, drop: 8, legs: low, near: [27, 50], far: [27, 60] }),
};

/** The same pose on a smaller body, for children. The head keeps its size. */
export function shrink(pose, size) {
  if (size === 1) return pose;
  const [w, h] = [Math.ceil(pose.w * size), Math.ceil(pose.h * size)];
  const mid = pose.middle ?? pose.w / 2;
  const [view, hx, hy] = pose.head;
  const neck = 19; // rows from the top of the head to the shoulders
  const top = Math.max(0, Math.round(neck - (hy + neck) * size)); // room for the head above a short body
  const from = (x, y) => [Math.min(pose.w - 1, Math.floor((x + 0.5) / size)), Math.min(pose.h - 1, Math.floor((y - top + 0.5) / size))];
  const grid = (fn, empty) => Array.from({ length: h + top }, (_, y) => Array.from({ length: w }, (__, x) => (y < top ? empty : fn(...from(x, y)))));
  const scale = (p) => p && [p[0] * size, p[1] * size];
  return {
    ...pose, w, h: h + top, middle: Math.round(mid * size),
    parts: grid((x, y) => pose.parts[y][x], '.'), light: grid((x, y) => pose.light[y][x], '0'),
    mx: grid((x, y) => pose.mx?.[y][x] ?? x, 0), my: grid((x, y) => pose.my?.[y][x] ?? y, 0),
    head: [view, Math.round((hx + 10) * size - 10), Math.round((hy + neck) * size) - neck + top],
    hand: scale(pose.hand), far: scale(pose.far),
  };
}
