// How the world answers: plants lean in the wind and spring back after someone walked
// through them, struck trees and rocks shake and shed leaves or shards, and what falls out
// bounces on the ground. It is all for the eye: what is gained or lost is decided elsewhere.
// No DOM, no canvas.
import { hash2 } from './noise.js';
import { OBJECTS } from './objects.js';

// sway: px the tip moves in the wind   bend: how far feet push it   shake: how a blow moves it
const SOFT = {
  tallgrass: { sway: 3.4, bend: 9, shake: 1 },
  tuft: { sway: 2.6, bend: 9, shake: 1 }, // small grass, see terrainArt.js
  fern: { sway: 2.2, bend: 7, shake: 1 },
  flower: { sway: 2.6, bend: 7, shake: 1 },
  reeds: { sway: 3.6, bend: 8, shake: 1 },
  bush: { sway: 1.5, bend: 3, shake: 1 },
  berrybush: { sway: 1.5, bend: 3, shake: 1 },
  oak: { sway: 2.4, bend: 0, shake: 1 },
  pine: { sway: 2.8, bend: 0, shake: 1.2 },
  autumntree: { sway: 2.4, bend: 0, shake: 1 },
  cherrytree: { sway: 2.2, bend: 0, shake: 1 },
  palm: { sway: 3.2, bend: 0, shake: 1.2 },
  cactus: { sway: 0, bend: 0, shake: 0.7 },
  baretree: { sway: 1, bend: 0, shake: 1.2 },
};
const RIGID = { boulder: 0.6, flintvein: 0.6, log: 0.5 }; // these shift as a whole
const SPRING = { bend: { k: 95, c: 7 }, shake: { k: 330, c: 9 } };
const PUSH = { x: 24, y: 13 }; // px around a body in which plants are pushed aside
const FLASH = 0.1; // seconds
const GRAVITY = 420;
const HOP = 0.62; // seconds a drop bounces before it lies still
const MOST = 160;
const FALL = 0.85; // seconds a tree takes to come down

const LEAVES = {
  oak: { colors: ['#6f9a3a', '#4f7a2c', '#8db34a'], high: [70, 150], wide: 46 },
  pine: { colors: ['#2f5a3a', '#3f6f46', '#58865a'], high: [40, 130], wide: 26 },
  bush: { colors: ['#5f8a3a', '#7ea84a', '#44702c'], high: [8, 26], wide: 17 },
};
LEAVES.berrybush = LEAVES.bush;
LEAVES.autumntree = { ...LEAVES.oak, colors: ['#d98a2c', '#b8621f', '#e8ab45'] };
LEAVES.cherrytree = { ...LEAVES.oak, colors: ['#e79ab0', '#f3c3cf', '#6f9a3a'] };
LEAVES.palm = { ...LEAVES.pine, colors: ['#4f8a3a', '#6fa84a', '#3a6a30'] };
const SHARDS = {
  oak: ['#b98a58', '#8a5f38', '#d9b27c'], pine: ['#b98a58', '#8a5f38', '#d9b27c'], log: ['#b98a58', '#8a5f38', '#d9b27c'],
  boulder: ['#8d96a6', '#5f6776', '#c0c7d2'], flintvein: ['#c9d2dc', '#7d8796', '#eef2f6'],
};
SHARDS.cactus = ['#7da34a', '#5a8238', '#a8c468'];
for (const k of ['palm', 'autumntree', 'cherrytree', 'baretree']) SHARDS[k] = SHARDS.oak;
const kin = (o) => OBJECTS[o.type]?.like ?? o.type; // an apple tree moves like an oak

/** Height of something that hops and bounces twice, t seconds after it was thrown. */
export function hopHeight(t) {
  const arcs = [[0, 0.32, 30], [0.32, 0.5, 9], [0.5, HOP, 3]];
  const arc = arcs.find(([from, to]) => t >= from && t < to);
  if (!arc) return 0;
  const p = (t - arc[0]) / (arc[1] - arc[0]);
  return 4 * arc[2] * p * (1 - p);
}

export class Nature {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.reset();
  }

  reset() {
    this.springs = new Map(); // object id -> {b, vb, s, vs, flash}
    this.falls = []; // trees on their way down
    this.hops = new Map(); // object id -> {t, x, y}: drops on their way to where they will lie
    this.parts = []; // leaves, shards, and pictures of what was gained
    this.rings = []; // circles on the water: {x, y, t, size}
    this.last = new WeakMap(); // body -> where it was
    this.time = 0;
    this.tufts = []; // the small grass on screen, given by the renderer
    this.breeze = { dir: 1, base: 0.8, gust: 0.4, phase: 0 }; // the wind of the whole world: see blow()
    this.gale = 0; // 0..1, how much the weather adds to the wind
  }

  // --- Wind and springs ---------------------------------------------------------

  /** Moves the wind of the whole world on: it swells and dies down over minutes, and now and then turns round. */
  blow(dt) {
    const { breeze: b, gale, time } = this;
    b.phase += dt * (1.5 + gale); // kept as a sum, so a rising gale never makes the plants jump
    b.base = 0.72 + 0.2 * Math.sin(time * 0.071) + 0.08 * Math.sin(time * 0.23 + 2);
    b.gust = 0.36 + 0.12 * Math.sin(time * 0.13 + 1);
    const to = Math.sin(time * 0.017 + 0.9) > -0.55 ? 1 : -1;
    b.dir += Math.max(-dt * 0.4, Math.min(dt * 0.4, to - b.dir));
  }

  /** How hard a gust blows at a place, 0..1. Gusts are waves that travel over the land with the wind. */
  gust(x, y) {
    return 0.5 + 0.5 * Math.sin(this.breeze.phase * 0.36 - x * 0.0035 + y * 0.0012);
  }

  /** The wind at a place, about -1..1: a lean, a slow sway, and a quick flutter in the gusts. */
  wind(x, y) {
    const { breeze: b, gale } = this;
    const gust = this.gust(x, y);
    const sway = Math.sin(b.phase - x * 0.011 + y * 0.006);
    const flutter = Math.sin(b.phase * 3.7 + x * 0.05 - y * 0.037) * 0.16 * gust;
    return (0.3 * b.dir + sway * 0.85 + flutter) * (b.base * 0.45 + b.gust * gust + gale * 0.45);
  }

  spring(o) {
    let s = this.springs.get(o.id);
    if (!s) this.springs.set(o.id, s = { b: 0, vb: 0, s: 0, vs: 0, flash: 0 });
    return s;
  }

  /** How an object looks now: {lean, shove, flash, x, y, lift}, all in px but flash, which is 0..1. */
  look(o) {
    const soft = SOFT[kin(o)];
    const s = this.springs.get(o.id);
    const hop = this.hops.get(o.id);
    const out = { lean: 0, shove: 0, flash: s ? s.flash / FLASH : 0, x: 0, y: 0, lift: 0 };
    if (soft) {
      const own = hash2(3, o.x | 0, o.y | 0) * 0.9; // neighbours do not move as one
      out.lean = this.wind(o.x + own * 90, o.y) * soft.sway + (s ? s.b + s.s : 0);
    } else if (s && RIGID[kin(o)]) out.shove = s.s;
    if (hop) {
      const p = Math.min(1, hop.t / 0.45);
      out.x = (hop.x - o.x) * (1 - p);
      out.y = (hop.y - o.y) * (1 - p);
      out.lift = hopHeight(hop.t);
    }
    return out;
  }

  /** Bodies are anything with x and y; what they touch is found by how they moved. */
  update(dt, { world, bodies = [], rain = 0 } = {}) {
    this.time += dt;
    this.gale += (rain - this.gale) * Math.min(1, dt);
    this.blow(dt);
    for (const b of bodies) this.tread(b, dt, world);
    for (let left = dt; left > 0; left -= 1 / 60) this.swing(Math.min(left, 1 / 60));
    for (const [id, h] of this.hops) {
      h.t += dt;
      if (h.t > HOP) this.hops.delete(id);
    }
    for (const f of this.falls) {
      f.t += dt;
      if (f.t < FALL) continue;
      const { x, y } = f.o;
      for (let k = 1; k < 5; k++) this.shed({ ...f.o, x: x + f.side * 34 * k, y: y + 4 }, f.side, 0.5);
      this.onFall?.(x + f.side * 60, y);
    }
    this.falls = this.falls.filter((f) => f.t < FALL);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < 1.1);
    this.fly(dt);
  }

  swing(dt) {
    for (const [id, s] of this.springs) {
      s.vb += (-SPRING.bend.k * s.b - SPRING.bend.c * s.vb) * dt;
      s.b += s.vb * dt;
      s.vs += (-SPRING.shake.k * s.s - SPRING.shake.c * s.vs) * dt;
      s.s += s.vs * dt;
      s.flash = Math.max(0, s.flash - dt);
      if (!s.flash && Math.abs(s.b) + Math.abs(s.s) < 0.15 && Math.abs(s.vb) + Math.abs(s.vs) < 1) this.springs.delete(id);
    }
  }

  /** Someone moves: plants give way, and water rings spread. */
  tread(body, dt, world) {
    const { x, y } = body;
    const was = this.last.get(body) ?? { x, y, wet: 0 };
    const [dx, dy] = [x - was.x, y - was.y];
    const gone = Math.hypot(dx, dy);
    this.last.set(body, { x, y, wet: was.wet + dt });
    if (gone > 60 || !world) return; // set down somewhere else
    if (world.isWater ? world.isWater(x, y) : world.gen.isWater(x, y)) {
      if (was.wet + dt > (gone > 0.2 ? 0.26 : 1.3)) {
        this.ring(x, y + 2, 1);
        this.last.get(body).wet = 0;
      }
    }
    if (gone < 0.2) return;
    const speed = Math.min(2, gone / dt / 130);
    const foot = (body.landed ?? body.animator?.landed) ? 1 : 0; // a foot comes down: a jolt on top of the steady push
    const push = (o, picked) => {
      const soft = SOFT[kin(o)];
      if (picked || !soft?.bend) return;
      const near = 1 - Math.max(Math.abs(o.x - x) / PUSH.x, Math.abs(o.y - y) / PUSH.y);
      if (near <= 0) return;
      // Away from the body, or along with it when it goes right over the plant.
      const side = Math.abs(o.x - x) > 5 ? Math.sign(o.x - x) : Math.sign(dx) || 1;
      const s = this.spring(o);
      s.vb += side * soft.bend * near * speed * (SPRING.bend.k * dt * 1.6 + foot * 3.5);
      const most = soft.bend * 9;
      s.vb = Math.max(-most, Math.min(most, s.vb));
    };
    world.eachObject(x - PUSH.x, y - PUSH.y, x + PUSH.x, y + PUSH.y, push);
    for (const o of this.tufts) push(o);
  }

  ring(x, y, size = 1) {
    this.rings.push({ x, y, t: 0, size });
    if (this.rings.length > 60) this.rings.shift();
  }

  // --- Blows ----------------------------------------------------------------------

  /** Something was struck from the side of `from`. power: 1 for a tool, less for bare hands, more to break it. */
  hit(o, from, power = 1) {
    const away = o.x >= from.x ? 1 : -1;
    const s = this.spring(o);
    s.vs += away * power * 62 * (SOFT[kin(o)]?.shake ?? RIGID[kin(o)] ?? 0.4);
    s.flash = FLASH;
    this.shed(o, away, power);
  }

  /** Leaves from above and shards from where the tool landed. */
  shed(o, away, power) {
    const { rng } = this;
    const leaves = LEAVES[kin(o)];
    if (leaves) {
      for (let i = 0; i < Math.round(5 * power); i++) {
        const [lo, hi] = leaves.high;
        this.add({
          kind: 'leaf', x: o.x + (rng() - 0.5) * 2 * leaves.wide, y: o.y + 2 + rng() * 14, z: lo + rng() * (hi - lo), fall: 34 + rng() * 26,
          phase: rng() * 6.28, color: leaves.colors[Math.floor(rng() * 3)], life: 6, t: 0,
        });
      }
    }
    const shards = SHARDS[kin(o)];
    if (!shards || power < 0.6) return;
    const edge = o.x - away * (OBJECTS[o.type].solid * 0.7);
    for (let i = 0; i < Math.round(6 * power); i++) {
      this.add({
        kind: 'shard', x: edge, y: o.y + 3 + rng() * 6, z: 18 + rng() * 14, vx: -away * (20 + rng() * 90), vy: (rng() - 0.3) * 40, vz: 50 + rng() * 120,
        color: shards[Math.floor(rng() * 3)], size: rng() < 0.35 ? 3 : 2, life: 0.8 + rng() * 0.5, t: 0,
      });
    }
  }

  add(p) {
    this.parts.push(p);
    if (this.parts.length <= MOST) return;
    const i = this.parts.findIndex((q) => q.kind !== 'gain'); // never lose sight of what was gained
    this.parts.splice(Math.max(0, i), 1);
  }

  /** A felled tree tips over to one side; the thing `hides` appears when it lies there. */
  topple(o, side, hides) {
    this.falls.push({ o, side, hides, t: 0 });
  }

  // --- Drops --------------------------------------------------------------------------

  /** An object that was just placed jumps there from (x, y). */
  hop(o, x, y) {
    if (o) this.hops.set(o.id, { t: 0, x, y });
  }

  /**
   * Shows items spilling out at (x, y), bouncing, and flying to `body`, who already has them.
   * onArrive(item, n) is called as each pile gets there.
   */
  gain(items, x, y, body, onArrive) {
    items.forEach(([item, n], k) => {
      const pieces = Math.min(3, n);
      for (let i = 0; i < pieces; i++) {
        const a = this.rng() * Math.PI * 2;
        const v = 40 + this.rng() * 55;
        this.add({
          kind: 'gain', item, x, y: y + 4, z: 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 + 12, vz: 120 + this.rng() * 70, t: 0, life: 3,
          wait: 0.6 + k * 0.09 + i * 0.05, body, arrive: i === 0 ? () => onArrive?.(item, n) : null,
        });
      }
    });
  }

  fly(dt) {
    this.parts = this.parts.filter((p) => {
      p.t += dt;
      if (p.kind === 'leaf') {
        if (p.z > 0) {
          p.z -= p.fall * dt;
          p.x += (Math.sin(p.t * 5 + p.phase) * 26 + this.wind(p.x, p.y) * 16) * dt;
          if (p.z <= 0) Object.assign(p, { z: 0, life: p.t + 0.9 });
        }
        return p.t < p.life;
      }
      if (p.kind === 'gain' && p.t > p.wait) { // up, and into the bag
        const [tx, ty, tz] = [p.body.x, p.body.y, 34];
        const k = Math.min(1, dt * (5 + (p.t - p.wait) * 30));
        p.x += (tx - p.x) * k;
        p.y += (ty - p.y) * k;
        p.z += (tz - p.z) * k;
        if (Math.hypot(tx - p.x, ty - p.y) > 8 && p.t < p.life) return true;
        p.arrive?.();
        return false;
      }
      p.vz -= GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.z < 0) { // bounces lower each time, and slides to a stop
        p.z = 0;
        p.vz = p.vz < -30 ? -p.vz * 0.45 : 0;
        p.vx *= 0.55;
        p.vy *= 0.55;
      }
      return p.t < p.life;
    });
  }

  /** Entries for the renderer's list, so they are lit and sorted like everything else. */
  addTo(add, art) {
    for (const f of this.falls) {
      const { sprite } = OBJECTS[f.o.type];
      const s = art[sprite][f.o.variant % art[sprite].length];
      const turn = f.side * 1.45 * (f.t / FALL) ** 2.6; // slowly at first
      add({ footY: f.o.y + 2, x: f.o.x, draw: (r) => r.turned(s, f.o.x, f.o.y, turn, f.o.flip) });
    }
    for (const p of this.parts) {
      if (p.kind === 'gain') {
        const name = `${p.item}_ground`;
        if (art[name]) add({ footY: p.y, x: p.x, shadow: p.t < p.wait ? 6 : 0, sprite: name, frame: 0, lift: p.z });
        continue;
      }
      const left = Math.min(1, (p.life - p.t) * 3);
      add({
        footY: p.y, x: p.x,
        draw: (r) => {
          const [x, y] = [Math.round(p.x), Math.round(p.y - p.z)];
          r.ctx.globalAlpha = Math.max(0, left);
          if (p.kind === 'leaf') {
            const flat = p.z > 0 && Math.sin(p.t * 7 + p.phase) > 0; // turning over as it falls
            r.rect(x, y, flat ? 3 : 2, flat ? 1 : 2, p.color);
          } else r.rect(x, y, p.size, p.size, p.color);
          r.ctx.globalAlpha = 1;
        },
      });
    }
  }
}
