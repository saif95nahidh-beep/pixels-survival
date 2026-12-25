// Footprints. What walks over snow, sand or mud leaves some for a while, and now and then an
// older trail crosses the land: whoever follows it finds the animals that made it.
import { HOMES, SPECIES, inView } from './animals.js';

const MOST = 170; // prints kept
const LASTS = { snow: 60, sand: 26, mud: 34 }; // seconds
const INKS = { snow: '104,132,170', sand: '134,84,44', mud: '46,30,18' };
const HOOVES = new Set(['deer', 'sheep', 'goat', 'cow', 'pig', 'boar', 'camel']);
const GRAZERS = ['deer', 'goat', 'sheep', 'cow', 'pig', 'boar', 'camel', 'hare', 'rabbit'];
const TRAIL = { step: 30, points: 40, least: 18, lasts: 300, every: 55, found: 74 };
const WAYS = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];

/** The name of the direction from a to b. */
export const wayTo = (a, b) => WAYS[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8];

/** The px of one print, for each kind of foot: [x, y, w, h]. */
const SHAPES = {
  hoof: [[-2, -1, 2, 3], [1, -1, 2, 3]],
  paw: [[-1, 0, 3, 2], [-2, -2, 1, 1], [0, -3, 1, 1], [2, -2, 1, 1]],
  foot: [[-1, -2, 3, 3], [-1, 2, 2, 1]],
};

export class Tracks {
  constructor(game, rng = Math.random) {
    Object.assign(this, { game, rng });
    this.reset();
  }

  reset() {
    this.prints = [];
    this.trail = null; // {kind, points, found, met, t}
    this.next = 20;
  }

  /** What a foot sinks into here, or null. */
  groundAt(x, y) {
    const { world, survival } = this.game;
    const { gen } = world;
    if (gen.isCave(y) || world.isWater(x, y)) return null;
    const { hot, cold } = gen.climate(x, y);
    if (cold > 0.5 || (survival.seasons.frost > 0.6 && hot < 0.25)) return 'snow';
    if (hot > 0.5) return 'sand';
    return gen.riverDistance(x, y) < 60 || survival.weather.rain > 0.5 ? 'mud' : null;
  }

  /** A foot came down. */
  print(body, kind = body.kind) {
    const ground = this.groundAt(body.x, body.y);
    if (!ground) return;
    const side = (this.odd = !this.odd) ? 3 : -3;
    this.prints.push({ x: Math.round(body.x + side), y: Math.round(body.y), ground, shape: !kind ? 'foot' : HOOVES.has(kind) ? 'hoof' : 'paw', t: 0 });
    if (this.prints.length > MOST) this.prints.shift();
  }

  /** Lays a trail that starts near the player and leads away over open ground. Returns it, or null when the land is in the way. */
  lay(kind = null) {
    const { world, player, clock } = this.game;
    const { gen } = world;
    if (gen.isCave(player.y)) return null;
    let from = null;
    for (let i = 0; i < 10; i++) { // the best places are where animals graze and drink
      const a = this.rng() * Math.PI * 2;
      const p = { x: player.x + Math.cos(a) * (190 + i * 14), y: player.y + Math.sin(a) * (190 + i * 14) };
      if (world.isBlocked(p.x, p.y, true) || world.isWater(p.x, p.y)) continue;
      p.good = (['meadow', 'riverbank', 'oasis'].includes(gen.biomeAt(p.x, p.y)) ? 2 : 0) + (gen.riverDistance(p.x, p.y) < 260 ? 1 : 0);
      if (!from || p.good > from.good) from = p;
    }
    if (!from) return null;
    const rows = (HOMES[gen.biomeAt(from.x, from.y)] ?? HOMES.forest).filter(([k]) => GRAZERS.includes(k));
    kind ??= this.game.survival.animals.pick(rows.length ? rows : [['deer', 1, 1]], clock.night);
    let way = Math.atan2(from.y - player.y, from.x - player.x) + (this.rng() - 0.5) * 1.6;
    const points = [];
    let { x, y } = from;
    for (let i = 0; i < TRAIL.points; i++) {
      way += (this.rng() - 0.5) * 0.5;
      let ok = false;
      for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) {
        const [u, v] = [x + Math.cos(way + turn) * TRAIL.step, y + Math.sin(way + turn) * TRAIL.step];
        if (world.isBlocked(u, v, true) || world.isWater(u, v)) continue;
        [x, y, way, ok] = [u, v, way + turn, true];
        break;
      }
      if (!ok) break;
      points.push({ x: Math.round(x), y: Math.round(y), way });
    }
    if (points.length < TRAIL.least) return null;
    this.trail = { kind, points, found: false, met: false, t: 0 };
    return this.trail;
  }

  update(dt) {
    const { player, world, survival, hud, camera } = this.game;
    for (const p of this.prints) p.t += dt;
    const [oldest] = this.prints;
    if (oldest && oldest.t > LASTS[oldest.ground]) this.prints.shift();
    const { trail } = this;
    if (!trail) {
      if ((this.next -= dt) < 0) {
        this.next = 12;
        this.lay();
      }
      return;
    }
    trail.t += dt;
    const end = trail.points.at(-1);
    const gap = Math.hypot(end.x - player.x, end.y - player.y);
    if (!trail.found && trail.points.some((p) => Math.hypot(p.x - player.x, p.y - player.y) < TRAIL.found)) {
      trail.found = true;
      hud.toast(`Fresh ${SPECIES[trail.kind].name} tracks. They lead ${wayTo(player, end)}`, 3.2);
      this.game.practise?.('hunter', 1);
    }
    // The herd is there before it comes into view.
    if (trail.found && !trail.met && gap < Math.hypot(camera.width, camera.height) / 2 / camera.scale + 160) {
      trail.met = true;
      for (let i = 0; i < Math.max(1, Math.min(3, SPECIES[trail.kind].herds ?? 1)); i++) {
        const p = world.freeSpot(end.x + i * 34, end.y + (i % 2) * 24);
        Object.assign(survival.animals.add(trail.kind, p.x, p.y), { asleep: false, eating: 6, wait: 6 });
      }
      this.game.progress?.deed('tracked');
      this.game.practise?.('hunter', 2);
    }
    if (gap > 2300 || trail.t > TRAIL.lasts || (trail.met && gap < 60)) {
      this.trail = null;
      this.next = TRAIL.every * (0.6 + this.rng());
    }
  }

  /** For the line under the clock, while a trail is being followed. */
  get hint() {
    const { trail } = this;
    if (!trail?.found || trail.met) return null;
    return `${SPECIES[trail.kind].name[0].toUpperCase()}${SPECIES[trail.kind].name.slice(1)} tracks: ${wayTo(this.game.player, trail.points.at(-1))}`;
  }

  draw(r, view) {
    const stamp = (x, y, shape, color) => { for (const [a, b, w, h] of SHAPES[shape]) r.rect(x + a, y + b, w, h, color); };
    for (const p of this.prints) {
      if (inView(p, view)) stamp(p.x, p.y, p.shape, `rgba(${INKS[p.ground]},${(0.6 * Math.min(1, (1 - p.t / LASTS[p.ground]) * 2.5)).toFixed(2)})`);
    }
    if (!this.trail) return;
    const { kind, points } = this.trail;
    points.forEach((p, i) => {
      if (!inView(p, view)) return;
      p.ground ??= this.groundAt(p.x, p.y) ?? 'mud';
      const color = `rgba(${INKS[p.ground]},${(0.6 + (i / points.length) * 0.35).toFixed(2)})`; // the fresher, the darker
      const [nx, ny] = [-Math.sin(p.way) * 4, Math.cos(p.way) * 4];
      for (const s of [1, -1]) stamp(Math.round(p.x + nx * s + (s > 0 ? Math.cos(p.way) * 11 : 0)), Math.round(p.y + ny * s + (s > 0 ? Math.sin(p.way) * 11 : 0)), HOOVES.has(kind) ? 'hoof' : 'paw', color);
    });
  }
}
