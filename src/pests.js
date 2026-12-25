// Crows by day and hares at dusk come for the crops. Scarecrows, dogs and people keep crows off,
// fences keep hares out. They come only where someone could see them.
import { bedsOf } from './farm.js';

const LOOK = 34; // seconds between two thoughts of coming
const CHANCE = 0.4;
const SCARECROW = 300; // px a scarecrow is seen from
const FENCED = 260;
const PIECES = 8; // of fence around a field that count as closed
const SHY = 88; // px they let anyone come
const MEAL = 6; // seconds one of them eats at a plant
const LOSS = 0.3; // of its growth

/** How likely they are to come to a field after all: 1 for an open one. */
export function openness(world, bed, kind) {
  const near = (types, r) => world.placed.filter((o) => types.includes(o.type) && Math.hypot(o.x - bed.x, o.y - bed.y) < r).length;
  if (kind === 'crow') return near(['scarecrow'], SCARECROW) ? 0.1 : 1;
  return near(['fence', 'fencegate', 'palisade', 'palisadegate', 'stonewall'], FENCED) >= PIECES ? 0.1 : 1;
}

export class Pests {
  constructor(game, rng = Math.random) {
    Object.assign(this, { game, rng });
    this.reset();
  }

  reset() {
    this.list = []; // {kind, x, y, z, bed, eats, leaves}
    this.wait = LOOK;
  }

  /** What there is to eat near the player. */
  get meals() {
    const { world, player } = this.game;
    return bedsOf(world).filter((o) => o.crop && o.grown > 0.3 && Math.hypot(o.x - player.x, o.y - player.y) < 1000);
  }

  /** They come to a field. Returns how many. */
  come(kind = 'crow', sure = false) {
    const { meals, rng } = this;
    const bed = meals[Math.floor(rng() * meals.length)];
    if (!bed || (!sure && rng() > openness(this.game.world, bed, kind) * (this.game.herd?.pets.mouser(bed.x, bed.y) ? 0.3 : 1))) return 0;
    const spots = meals.filter((o) => Math.hypot(o.x - bed.x, o.y - bed.y) < 170);
    const n = kind === 'crow' ? 3 + Math.floor(rng() * 2) : 2;
    const side = rng() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const at = spots[Math.floor(rng() * spots.length)];
      this.list.push({ kind, x: at.x + side * (620 + i * 40), y: at.y - 40 + rng() * 80, z: kind === 'crow' ? 190 + i * 14 : 0, bed: at, dx: (rng() - 0.5) * 26, dy: (rng() - 0.5) * 12, eats: 0, leaves: 0, dir: -side, seed: rng() * 9 });
    }
    return n;
  }

  update(dt) {
    const { clock, player, hud, survival } = this.game;
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = LOOK;
      const { hour } = clock;
      const kind = hour > 7 && hour < 17.5 ? 'crow' : hour >= 17.5 || hour < 6 ? 'hare' : null;
      if (kind && !this.list.length && !player.dead && !clock.frozen && !survival.inCave && survival.weather.rain < 0.4 && this.rng() < CHANCE && this.come(kind)) {
        hud.toast(kind === 'crow' ? 'Crows are after your crops! Chase them off, or put up a scarecrow' : 'Hares are nibbling at your crops. A fence keeps them out', 3.4);
      }
    }
    if (!this.list.length) return;
    const folk = [player, ...this.game.villagers.bodies.values(), ...this.game.herd.list.filter((a) => a.kind === 'dog' || a.kind === 'cat')];
    for (const p of this.list) this.step(p, dt, folk);
    this.list = this.list.filter((p) => p.leaves < 5);
  }

  step(p, dt, folk) {
    const bird = p.kind === 'crow';
    if (!p.leaves && p.z < 60 && folk.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < SHY)) {
      p.leaves = 0.01;
      p.dir = (folk[0].x > p.x ? -1 : 1);
      this.game.audio?.play('step_grass', p);
    }
    if (p.leaves) {
      p.leaves += dt;
      p.x += p.dir * (bird ? 210 : 260) * dt;
      if (bird) p.z += 85 * dt;
      p.going = true;
      return;
    }
    const [tx, ty] = [p.bed.x + p.dx, p.bed.y + p.dy + 8];
    const d = Math.hypot(tx - p.x, ty - p.y);
    p.going = d > 5;
    if (p.going) {
      const pace = Math.min(d, (bird ? 170 : 120) * dt);
      p.x += ((tx - p.x) / d) * pace;
      p.y += ((ty - p.y) / d) * pace;
      p.dir = tx < p.x ? -1 : 1;
      if (bird) p.z = Math.min(p.z, d * 0.4);
      return;
    }
    p.z = 0;
    p.eats += dt;
    if (p.eats < MEAL) return;
    if (p.bed.crop) p.bed.grown = Math.max(0.05, p.bed.grown - LOSS);
    p.meals = (p.meals ?? 0) + 1;
    p.eats = 0;
    if (p.meals > 1) p.leaves = 0.01;
  }

  attach(renderer) {
    renderer.addSource((view, add) => {
      for (const p of this.list) {
        if (p.x < view.x0 - 40 || p.x > view.x1 + 40 || p.y < view.y0 || p.y - p.z > view.y1 + 40) continue;
        const beat = Math.floor(renderer.time * 9 + p.seed);
        const [sprite, frame] = p.kind === 'crow' ? (p.going ? ['crow_fly', beat % 2] : ['crow', (beat >> 1) % 3 ? 1 : 0]) : ['hare_0', 0];
        const hop = p.kind === 'hare' && p.going ? Math.abs(Math.round(Math.sin(renderer.time * 14 + p.seed) * 5)) : 0;
        add({ footY: p.y + 13, x: p.x, sprite, frame, flip: p.kind === 'crow' ? p.dir < 0 : p.dir > 0, lift: Math.round(p.z + hop) + 11, shadow: p.z > 90 ? 0 : 8, alpha: 1 });
      }
    });
  }
}
