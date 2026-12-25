// The rules of crafting: what is known, what is missing, and working until it is done.
// No DOM, so all of it runs in Node.
import { speedOf } from './buildings.js';
import { OBJECTS } from './objects.js';
import { GARMENTS } from './garments.js';
import { ITEMS } from './items.js';
import { ERAS, RECIPES, STATIONS } from './recipes.js';

export const STATION_REACH = 150; // px
const SHELVES = 260; // px from a Crafting Table that baskets, chests and other stations count
const SMITHING = new Set(['kiln', 'smelter', 'blastfurnace', 'forge']);

/** What the work sounds like: iron on an anvil, a hammer on wood, or hands on grass and hide. */
export const workSound = (r) => (['smelter', 'blastfurnace', 'forge'].includes(r.at) ? 'clink' : r.wear || ['tanningframe', 'loom'].includes(r.at) ? 'rub' : 'hammer');
const BEAT = 0.5; // seconds between two blows
/** Which job making this belongs to, see skills.js, or null. */
export const craftOf = (r) => (SMITHING.has(r.at) ? 'blacksmith' : ITEMS[r.makes]?.places ? 'builder' : null);

/** An item or a garment. */
export const thing = (id) => ITEMS[id] ?? GARMENTS[id];
export const recipeName = (r) => r.name ?? thing(r.makes).name;

export class Crafting {
  /** on: {done(recipe, newEra), stopped(why), beat(recipe): a blow of the work} */
  constructor(game, on = {}) {
    this.game = game;
    this.on = on;
    this.era = 0; // the latest age reached, an index in ERAS
    this.plans = new Set(); // recipes of a later age, learnt from ruins: see places.js
    this.beat = 0; // seconds until the next blow
    this.job = null; // {recipe, t, left: how many more, made: how many so far}
  }

  /** The Crafting Table within reach, or undefined. */
  get table() {
    const { world, player } = this.game;
    return world.placed?.find((o) => o.type === 'workbench' && Math.hypot(o.x - player.x, o.y - player.y) < STATION_REACH + 27);
  }

  /** The stations within reach, as a Set of ids. At a Crafting Table those that stand around it count too. */
  stations() {
    const { world, player, byFire } = this.game;
    const { table } = this;
    const near = new Set(byFire ? ['fire'] : []);
    for (const o of world.stationsNear(player.x, player.y, STATION_REACH)) near.add(o);
    if (table) for (const o of world.stationsNear(table.x, table.y, SHELVES)) near.add(o);
    return near;
  }

  has(garment) {
    return !!this.game.player.character?.made?.includes(garment);
  }

  /** The baskets and chests a Crafting Table within reach can be supplied from. */
  shelves() {
    const { table } = this;
    return table ? this.game.world.placed.filter((o) => o.slots && Math.hypot(o.x - table.x, o.y - table.y) < SHELVES) : [];
  }

  /** How many of an item can be used here: from the bag, and at a Crafting Table from the shelves too. */
  have(item, shelves = this.shelves()) {
    return shelves.reduce((n, { slots }) => n + slots.reduce((m, s) => m + (s?.item === item ? s.n : 0), 0), this.game.inventory.count(item));
  }

  /** Takes what a recipe needs, from the bag first. */
  spend(needs, shelves = this.shelves()) {
    const { inventory } = this.game;
    for (const [item, n] of Object.entries(needs)) {
      const own = Math.min(n, inventory.count(item));
      if (own) inventory.take(item, own);
      let left = n - own;
      for (const { slots } of shelves) slots.forEach((s, i) => {
        if (!left || s?.item !== item) return;
        const got = Math.min(left, s.n);
        left -= got;
        s.n -= got;
        if (!s.n) slots[i] = null;
      });
    }
  }

  /** Is this known, from the age or from a plan? */
  knows(recipe) { return recipe.era <= this.era || this.plans.has(recipe.id); }

  /** How often the materials at hand would do. */
  fits(recipe, shelves = this.shelves()) {
    const n = Object.entries(recipe.needs).reduce((least, [item, need]) => Math.min(least, Math.floor(this.have(item, shelves) / need)), 99);
    return recipe.wear ? Math.min(1, n) : n;
  }

  /** {ok, known, parts, station, made, why}: why says what is missing, in a few words. */
  status(recipe, near = this.stations(), shelves = this.shelves()) {
    const known = this.knows(recipe);
    const parts = Object.entries(recipe.needs).every(([item, n]) => this.have(item, shelves) >= n);
    const at = recipe.bench ? 'workbench' : recipe.at;
    const station = !at || near.has(at);
    const made = !!recipe.wear && this.has(recipe.makes);
    const early = known && !made ? this.game.civilization?.bar(recipe) ?? '' : '';
    const why = !known ? `Known from the ${ERAS[recipe.era].name}`
      : made ? 'You already have this'
        : early ? early
        : !station ? `Stand next to ${STATIONS[at].name}`
          : !parts ? 'Not enough materials' : '';
    return { ok: !why, known, parts, station, made, why };
  }

  /** How fast the best building of a kind nearby is: 1 for one of level 1. */
  speedAt(station) {
    const { world, player } = this.game;
    return Math.max(1, ...(world?.placed ?? []).filter((o) => o.level > 1 && (OBJECTS[o.type].station === station || OBJECTS[o.type].also?.includes(station)) && Math.hypot(o.x - player.x, o.y - player.y) < STATION_REACH + OBJECTS[o.type].solid).map(speedOf));
  }

  /** Seconds this takes with the tools in the bag and a factory nearby. */
  seconds(recipe, near = this.stations()) {
    const { inventory } = this.game;
    let share = Math.min(1, ...inventory.slots.map((s) => ITEMS[s?.item]?.work ?? 1));
    if (recipe.wear && inventory.count('boneneedle')) share *= 0.5;
    if (near.has('factory')) share *= 0.5;
    else if (near.has('waterwheel')) share *= 0.67;
    if (recipe.at) share /= this.speedAt(recipe.at);
    share *= (this.game.progress?.pace ?? 1) * (this.game.hands?.(craftOf(recipe)) ?? 1);
    return Math.max(0.4, recipe.time * share);
  }

  /** Begins to make it, so many times, or until the materials run out. Returns what stands in the way, or ''. */
  start(recipe, times = Infinity) {
    const { ok, why } = this.status(recipe);
    if (ok) Object.assign(this, { beat: 0, job: { recipe, t: 0, left: times, made: 0 } });
    return why;
  }

  /** Told to stop, or something got in the way. Nothing is used up before the end. */
  stop(why = '') {
    if (!this.job) return;
    this.job = null;
    this.on.stopped?.(why);
  }

  /** 0..1 */
  get progress() {
    return this.job ? Math.min(1, this.job.t / this.seconds(this.job.recipe)) : 0;
  }

  update(dt) {
    if (!this.job) return;
    const { recipe } = this.job;
    const { ok, why } = this.status(recipe);
    if (!ok || this.game.player.dead) {
      this.stop(why);
      return;
    }
    this.job.t += dt;
    if ((this.beat -= dt) <= 0) {
      this.beat = BEAT;
      this.on.beat?.(recipe);
    }
    if (this.job.t < this.seconds(recipe)) return;
    if (!this.finish(recipe)) {
      this.stop('Your bag is full');
      return;
    }
    const { job } = this;
    if (!job) return; // the panel was closed when it was done
    job.t = 0;
    job.made++;
    if (--job.left <= 0 || !this.status(recipe).ok) this.stop();
  }

  finish(recipe) {
    const { inventory, player } = this.game;
    if (recipe.wear) {
      this.spend(recipe.needs);
      player.sew(recipe.makes);
    } else {
      const lists = [inventory.slots, ...this.shelves().map((o) => o.slots)];
      const before = lists.map((slots) => slots.map((s) => s && { ...s }));
      this.spend(recipe.needs);
      if (inventory.add(recipe.makes, recipe.amount)) { // no room: everything back where it was
        lists.forEach((slots, i) => slots.splice(0, slots.length, ...before[i]));
        return false;
      }
    }
    if (this.game.progress?.has('metallurgy') && ['smelter', 'blastfurnace'].includes(recipe.at) && recipe.cat === 'resources') inventory.add(recipe.makes, 1);
    if (recipe.makes === 'bronze' && inventory.count('castmold')) inventory.add('bronze', 1);
    this.game.progress?.crafted(recipe);
    const fresh = (recipe.unlocks ?? 0) > this.era;
    if (fresh) this.era = recipe.unlocks;
    this.on.done?.(recipe, fresh ? ERAS[this.era] : null);
    return true;
  }

  /** What to make to reach the next age, or null in the last one. */
  get milestone() {
    return RECIPES.find((r) => r.unlocks === this.era + 1) ?? null;
  }
}
