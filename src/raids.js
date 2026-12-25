// Some nights a pack comes for the animals in the pens, or for the people of a camp without a fire.
// Fires, guards, dogs and walls keep it off, as they keep off every beast.
import { SPECIES } from './animals.js';
import { OBJECTS } from './objects.js';
import { hash2 } from './noise.js';
import { PEN, isHome } from './herd.js';
import { wayTo } from './tracks.js';

export const RAID = { from: 20, to: 24, firstDay: 3, chance: 0.24, winter: 0.2, near: 1300, start: 860, tired: 7 };

/** Does a pack come in this night, and at what hour? The same night always gives the same answer. */
export function raidOf(seed, day, frost = 0) {
  if (day < RAID.firstDay || hash2(seed + 300, day, 1) >= RAID.chance + RAID.winter * frost) return null;
  return RAID.from + hash2(seed + 301, day, 2) * (RAID.to - RAID.from);
}

export class Raids {
  constructor(game, rng = Math.random) {
    Object.assign(this, { game, rng });
    this.reset();
  }

  reset(saved) {
    this.night = saved ?? 0; // the last day that had its raid
    this.pack = null;
  }

  toJSON() { return this.night; }

  /** What there is to raid: {x, y, pen}, or null for a lone wanderer. */
  get aim() {
    const { world, villagers, herd, player } = this.game;
    const { home } = villagers;
    const near = (o) => Math.hypot(o.x - player.x, o.y - player.y) < RAID.near;
    const pen = world.placed.filter((o) => isHome(o) && herd.inPen(o).length && near(o))[0];
    if (pen) return { x: pen.x, y: pen.y, pen };
    return home.type && near(home) && villagers.people.members.length > 1 ? { x: home.x, y: home.y } : null;
  }

  update(dt) {
    const { clock, world, survival, hud, player } = this.game;
    if (this.pack) {
      this.pack = this.pack.filter((a) => a.hp > 0 && !a.gone && a.raid && survival.animals.list.includes(a));
      const { home } = this.game.villagers;
      if (home.type) for (const a of this.pack) if (Math.hypot(a.x - home.x, a.y - home.y) < OBJECTS[home.type].solid + 80) this.game.buildings?.damage(home, dt * 1.5); // they claw at the walls
      if (this.pack.length && clock.night > 0.3) return;
      const { lost } = this;
      for (const a of this.pack) a.raid = null;
      this.pack = null;
      hud.toast(lost ? 'The pack is gone' : 'The pack is gone, and everyone is safe', 3);
      if (!lost) this.game.progress?.deed('defended');
      return;
    }
    if (clock.frozen || this.night === clock.day || player.dead || survival.inCave) return;
    const hour = raidOf(world.gen.seed, clock.day, survival.seasons.frost);
    if (hour === null || clock.hour < hour) return;
    this.night = clock.day;
    if (clock.hour < 24) this.start();
  }

  /** Here they come. Returns how many, 0 if there is nothing to raid. */
  start() {
    const { aim } = this;
    const { world, survival, villagers, hud } = this.game;
    if (!aim) return 0;
    const cold = world.gen.climate(aim.x, aim.y).cold > 0.5;
    const n = Math.min(5, 2 + Math.floor(villagers.people.members.length / 3) + (this.rng() < 0.4 ? 1 : 0));
    const first = this.rng() * Math.PI * 2;
    let from = null;
    for (let i = 0; i < 12 && !from; i++) {
      const a = first + i * 2.4;
      const p = { x: aim.x + Math.cos(a) * RAID.start, y: aim.y + Math.sin(a) * RAID.start };
      if (!world.isBlocked(p.x, p.y, true) && !world.isWater(p.x, p.y)) from = p;
    }
    if (!from) return 0;
    this.lost = 0;
    this.most = Math.max(1, Math.floor((aim.pen ? this.game.herd.inPen(aim.pen).length : 0) / 2)); // half a herd is enough for one night
    this.pack = [];
    for (let i = 0; i < n; i++) {
      const p = world.freeSpot(from.x + (i % 3) * 38 - 38, from.y + Math.floor(i / 3) * 34);
      this.pack.push(Object.assign(survival.animals.add(cold ? 'polarwolf' : i === 0 && n > 3 ? 'alpha' : 'wolf', p.x, p.y), { raid: aim, turned: 0 }));
    }
    hud.toast(`Howling in the ${wayTo(aim, from)}! Wolves are coming for ${aim.pen ? 'your animals' : 'your camp'}`, 4.5);
    this.game.audio?.play('howl', from);
    return n;
  }

  /** Where a raider goes now: an animal in the pen, someone near home, or the place itself. */
  prey(a) {
    const { herd, villagers, player } = this.game;
    const { people } = villagers;
    const d = (p) => Math.hypot(p.x - a.x, p.y - a.y);
    if (!player.dead && !player.invincible && d(player) < 170) return null; // the player stands in the way: that is the usual hunt
    const beasts = a.raid.pen ? herd.inPen(a.raid.pen) : [];
    if (beasts.length) return beasts.reduce((m, b) => (d(b) < d(m) ? b : m));
    if (a.raid.pen) return Object.assign(a.raid, { done: true });
    const folk = people.members.filter((p) => p.id !== people.leadId && p.job !== 'guard' && p.job !== 'archer' && !this.game.homes?.inside(p) && Math.hypot(p.x - a.raid.x, p.y - a.raid.y) < 420);
    return folk.length ? folk.reduce((m, b) => (d(b) < d(m) ? b : m)) : Object.assign(a.raid, { done: true });
  }

  /** Teeth. */
  bite(a, prey) {
    const { herd, survival, hud } = this.game;
    const { bite } = SPECIES[a.kind];
    if (prey.character) {
      prey.health = Math.max(15, prey.health - bite * 0.7); // people get away with wounds
      a.bites = (a.bites ?? 0) + 1;
      survival.feedback.popup(prey.x, prey.y - 80, `-${Math.round(bite * 0.7)}`, { color: '#ff5a4a' });
      this.lost += 0.01;
      if (a.bites >= 3) Object.assign(a, { raid: null, scared: 14 });
      return;
    }
    prey.hp = (prey.hp ?? SPECIES[prey.kind].hp) - 1.5;
    survival.burst(prey.x, prey.y - 12, '#b0283f', 5);
    if (prey.hp > 0) return;
    herd.list = herd.list.filter((b) => b !== prey);
    this.lost++;
    hud.toast(`The wolves killed a ${SPECIES[prey.kind].name}`, 3);
    const sated = this.lost >= (this.most ?? Infinity) ? this.pack ?? [a] : [a]; // they have what they came for
    for (const b of sated) Object.assign(b, { raid: null, scared: 14 });
  }

  /** Is a beast outside its pen's fence? For tests and the panel. */
  static inside(pen, a) { return Math.abs(a.x - pen.x) < PEN.rx && Math.abs(a.y - pen.y) < PEN.ry; }
}
