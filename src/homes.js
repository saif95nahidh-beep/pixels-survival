// Who lives where. Every finished building with beds and a roof is a home: people belong to one, sleep
// inside at night, wait out storms there, and hide in the nearest while wolves are about. The beds of all
// homes together are how large the settlement can grow. No DOM, no canvas.
//
// A person's `home` is the id of their home and is saved with them; `notHome` one they were sent out of.
import { bedsOf, isWorkedOn, restOf } from './buildings.js';
import { OBJECTS } from './objects.js';
import { LIFE, isAdult, onWatch, stageOf } from './people.js';
import { covered } from './production.js';
import { shared } from './storage.js';

export const LINKED = 300; // px around a home in which stores belong to it
const [BED, UP] = [21, 5.5]; // hours of the night spent indoors
const STORM = 0.5; // rain from which the weak go inside
const TOWERS = new Set(['sentrytower', 'watchtower', 'tower']);

export const isHomeType = (type) => !!OBJECTS[type]?.beds && !!OBJECTS[type].rest;

export class Homes {
  constructor(game) {
    this.game = game;
    this.wait = 0;
  }

  get people() { return this.game.villagers.people; }

  /** Every home, houses before towers, the oldest first. */
  get list() {
    const { world } = this.game;
    if (this.seen?.changes !== world.changes || this.seen.placed !== world.placed || this.seen.n !== world.placed.length) {
      const all = world.placed.filter((o) => isHomeType(o.type));
      this.seen = { changes: world.changes, placed: world.placed, n: world.placed.length, all: [...all.filter((o) => !TOWERS.has(o.type)), ...all.filter((o) => TOWERS.has(o.type))] };
    }
    return this.seen.all;
  }

  /** How many people can live here at most. */
  get popCap() { return Math.min(LIFE.most, this.list.reduce((n, o) => n + bedsOf(o), 0)); }

  byId(id) { return id ? this.list.find((o) => o.id === id) ?? null : null; }

  homeOf(p) { return this.byId(p.home); }

  residents(o) { return this.people.members.filter((p) => p.home === o.id); }

  free(o) { return bedsOf(o) - this.residents(o).length; }

  lived(o) { return this.people.members.some((p) => p.home === o.id); }

  reset() {
    this.wait = 0;
    this.seen = null;
    this.settle();
  }

  update(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    this.settle();
  }

  /** Finds a bed for whoever has none, beside their family if there is room. */
  settle() {
    const { members } = this.people;
    for (const o of this.list) for (const p of this.residents(o).slice(bedsOf(o))) p.home = null; // more people than beds
    for (const p of members) {
      if (this.homeOf(p)) continue;
      p.home = null;
      const kin = [p.partner, ...p.parents].map((id) => this.people.byId(id)).filter((q) => q?.member).map((q) => this.homeOf(q));
      const at = [...kin, ...this.list].find((o) => o && o.id !== p.notHome && this.free(o) > 0);
      if (at) p.home = at.id;
    }
  }

  /** Moves someone in, with their partner and small children as far as there are beds. Returns what is in the way, or ''. */
  assign(p, o) {
    if (p.home === o.id) return '';
    if (this.free(o) < 1) return 'Every bed here is taken';
    const kin = [this.people.byId(p.partner), ...this.people.childrenOf(p).filter((c) => stageOf(c) !== 'adult' && stageOf(c) !== 'elder')].filter((q) => q?.member && q.home !== o.id && (!q.home || q.home === p.home));
    for (const q of [p, ...kin]) {
      if (this.free(o) < 1) break;
      q.home = o.id;
      delete q.notHome;
    }
    return '';
  }

  /** Sends someone out. They look for another home, and stay without one if there is none. */
  evict(p) {
    p.notHome = p.home;
    p.home = null;
    this.settle();
  }

  /** The stores that belong to a home, nearest first. */
  linked(o) {
    const far = (b) => Math.hypot(b.x - o.x, b.y - o.y);
    return this.game.world.placed.filter((b) => b.slots && b.type !== 'feedtrough' && far(b) < LINKED + OBJECTS[o.type].solid).sort((a, b) => far(a) - far(b));
  }

  // --- Going inside --------------------------------------------------------------------------

  get raided() { return !!this.game.raids?.pack?.length; }

  get bedtime() { const { hour } = this.game.clock; return hour >= BED || hour < UP; }

  nearest(p) {
    const far = (o) => Math.hypot(o.x - p.x, o.y - p.y);
    return this.list.reduce((m, o) => (!m || far(o) < far(m) ? o : m), null);
  }

  /** The home someone should be in now, and why: {home, why: 'raid' | 'night' | 'storm'}, or null. */
  shelterFor(p) {
    if (!p.member || p.id === this.people.leadId || !this.list.length || onWatch(p)) return null;
    if (this.raided) return { home: this.nearest(p), why: 'raid' };
    const home = this.homeOf(p);
    if (!home) return null;
    if (this.bedtime) return { home, why: 'night' };
    const { weather } = this.game.survival;
    const weak = !isAdult(p) || p.age >= LIFE.elder || !p.job;
    return weak && Math.max(weather.rain, weather.sand ?? 0) > STORM ? { home, why: 'storm' } : null;
  }

  /** Where one goes in: a free spot before the house. */
  door(o) {
    const key = `${o.id}${o.type}${this.game.world.changes}`;
    this.doors ??= new Map();
    if (!this.doors.has(key)) {
      if (this.doors.size > 60) this.doors.clear();
      this.doors.set(key, this.game.world.freeSpot(o.x - OBJECTS[o.type].solid * 0.3, o.y + OBJECTS[o.type].solid * 0.55 + 14));
    }
    return this.doors.get(key);
  }

  /** Is this person inside a house now, out of sight and out of reach? */
  inside(p) {
    if (stageOf(p) === 'baby') return !!this.shelterFor(p);
    return !!this.game.villagers.bodies.get(p.id)?.inside;
  }

  /** Does someone have a bed under a roof for the night? */
  housed(p) { return !!this.homeOf(p); }

  /** 0..1: how much of the cold gets in where the player stands; 1 in the open. */
  static draught(world, x, y) {
    let best = 1;
    for (const o of world.placed) {
      if (!OBJECTS[o.type].rest || !covered({ placed: [o] }, x, y)) continue;
      best = Math.min(best, 0.45 - 0.0025 * restOf(o).warmth);
    }
    return best;
  }

  /** One line about a home for its menu. */
  about(o) {
    const n = this.residents(o).length;
    const near = this.linked(o).filter(shared).length;
    return `${n} of ${bedsOf(o)} beds taken${isWorkedOn(o) ? '' : `. Keeps rain and cold out`}${near ? `. ${near} ${near === 1 ? 'store' : 'stores'} close by` : ''}`;
  }
}
