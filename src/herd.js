// Tame animals: winning their trust with food, the pens and fenced paddocks they live in, how happy
// they are there, and what they give. No DOM, no canvas. Each is {id, kind, pen, x, y, ready 0..1,
// happy 0..1}; pets have no pen and are looked after in pets.js.
import { ANIMAL_ART, animalFrame } from './animalArt.js';
import { ITEMS } from './items.js';
import { SPECIES, animalEntry, inView } from './animals.js';
import { drawEmote, signUp } from './emotes.js';
import { wetChannels } from './irrigation.js';
import { inPaddock, paddockOf, spotIn } from './paddock.js';
import { LOYAL, Pets, isPet } from './pets.js';

// eats: what wins their trust   meals: how many it takes   gives: what they give, every `days`
export const TAME = {
  sheep: { eats: ['drygrass', 'wheat', 'carrot'], meals: 3, gives: ['wool', 2], days: 0.5, meat: 3 },
  goat: { eats: ['drygrass', 'wheat', 'carrot', 'bark'], meals: 3, gives: ['milk', 2], days: 0.4, meat: 2 },
  fowl: { eats: ['seeds', 'redberry', 'wheat'], meals: 2, gives: ['egg', 2], days: 0.3, meat: 1 },
  cow: { eats: ['drygrass', 'wheat', 'apple'], meals: 4, gives: ['milk', 3], days: 0.4, meat: 5 },
  pig: { eats: ['acorn', 'mushroom', 'carrot', 'apple'], meals: 3, gives: ['manure', 2], days: 0.45, breeds: 0.8, meat: 4, fat: 1 },
  wolf: { eats: ['meattreat', 'rawmeat', 'cookedmeat', 'smokedmeat'], meals: 4, becomes: 'dog', text: 'The wolf stays with you. You have a dog now!' },
  cat: { eats: ['meattreat', 'fish', 'rawmeat', 'milk'], meals: 3, becomes: 'cat', text: 'The cat rubs against your leg. It is yours now!' },
  owl: { eats: ['meattreat', 'rawmeat'], meals: 3, becomes: 'owl', text: 'The owl lands beside you. It is yours now!' },
};
export const PEN = { room: 6, rx: 78, ry: 34 };
/** Where animals live. rx, ry: how far they walk around a point dy px below its foot. only: who moves in. pace: how fast they give. */
export const HOMES = { pen: { ...PEN, dy: 0, pace: 1 }, henhouse: { room: 8, rx: 74, ry: 15, dy: 40, pace: 1.33, only: ['fowl'] } };
export const isHome = (o) => !!HOMES[o.type] || !!o.flock;
export const GATES = ['fencegate', 'palisadegate'];
const BROKEN = { rx: 90, ry: 40, dy: 34, pace: 0.7, room: 0, open: true }; // a paddock whose fence has a hole
/** What animals are fed, and for how many days one of them lives on it. */
export const FEEDS = { hay: 6, pumpkin: 4, cabbage: 3, wheat: 2, carrot: 2, apple: 1.5, drygrass: 1.3, acorn: 1, rot: 1, seeds: 0.5 };
const TROUGH = 270; // px from a trough or a barn to the pens it feeds, and from water and a shelter to those who use it
/** What makes them happy, and how happy they must be to have young. */
export const JOY = { base: 0.2, fed: 0.35, water: 0.3, shelter: 0.15, start: 0.7, breeds: 0.45 };
const SIPS = 0.09; // of a trough that one animal drinks in a day
const FED = { gives: 1.5, breeds: 2 }; // how much faster with feed
const LEAN = 0.65; // how much less there is in the depth of winter without any
const BREED = 1.5; // days until two of a kind have young
const FEED_RANGE = 74;

export class Herd {
  constructor(game, rng = Math.random) {
    this.game = game;
    this.rng = rng;
    this.pets = new Pets(this);
    this.reset();
  }

  reset(saved) {
    this.list = (saved?.list ?? []).filter((a) => SPECIES[a.kind]).map((a) => {
      const b = { ...a, vx: 0, vy: 0, wait: 0, tx: a.x, ty: a.y, walked: 0, dir: 1 };
      if (isPet(b)) return Pets.ready(b);
      b.happy = Number.isFinite(b.happy) ? Math.max(0, Math.min(1, b.happy)) : JOY.start;
      return b;
    });
    this.nextId = saved?.nextId ?? 1;
  }

  toJSON() {
    return { nextId: this.nextId, list: this.list.map((a) => {
      const { id, kind, pen, x, y, ready, age, happy } = a;
      return { id, kind, pen, x: Math.round(x), y: Math.round(y), ready, age, ...(isPet(a) ? Pets.save(a) : { happy }) };
    }) };
  }

  /** The wild animal that would eat from the player's hand now, or null. */
  feedable() {
    const { player, inventory, survival } = this.game;
    const { held } = inventory;
    let best = null;
    let bestD = FEED_RANGE;
    for (const a of survival.animals.list) {
      const d = Math.hypot(a.x - player.x, a.y - player.y);
      if (TAME[a.kind]?.eats.includes(held) && d < bestD) [best, bestD] = [a, d];
    }
    return best;
  }

  /** Does the food in the player's hand calm this animal? Not while they run. */
  tempted(a) {
    const { player, inventory } = this.game;
    return !player.running && !player.dead && !!TAME[a.kind]?.eats.includes(inventory.held) && !a.struck;
  }

  penWithRoom(kind) {
    const { world, player } = this.game;
    const fits = (o) => (HOMES[o.type] ? !HOMES[o.type].only || HOMES[o.type].only.includes(kind) : GATES.includes(o.type) && this.gateOf(o) === o);
    const only = (o) => !!HOMES[o.type]?.only;
    return world.placed.filter((o) => fits(o) && this.inPen(o).length < this.homeOf(o).room)
      .sort((a, b) => only(b) - only(a) || Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0] ?? null;
  }

  /** What a home is like: a row of HOMES, or the paddock that a gate closes. */
  homeOf(o) {
    if (HOMES[o.type]) return HOMES[o.type];
    const paddock = paddockOf(this.game.world, o);
    return paddock ? { pace: 1.1, room: paddock.room, paddock } : BROKEN;
  }

  /** The gate that stands for a paddock with several of them. */
  gateOf(o) {
    const at = paddockOf(this.game.world, o);
    if (!at || o.flock) return o;
    const [first] = at.tiles.values();
    const all = this.game.world.placed.filter((g) => {
      const p = GATES.includes(g.type) && paddockOf(this.game.world, g);
      return p && p.tiles.size === at.tiles.size && inPaddock(p, first.x, first.y);
    });
    return all.find((g) => g.flock) ?? all[0] ?? o;
  }

  inPen(o) { return this.list.filter((a) => a.pen === o.id); }

  /** Gives it one bite. Returns the text to show. */
  feed(a) {
    const { inventory, survival, progress } = this.game;
    const t = TAME[a.kind];
    const { name } = SPECIES[a.kind];
    if (a.full > 0) return `The ${name} is still chewing`;
    if (t.becomes && this.pets.list.length >= LOYAL.most) return `You have ${LOYAL.most} pets already. That is as many as you can look after`;
    const treat = inventory.held === 'meattreat';
    if (!inventory.take(inventory.held, 1)) return '';
    const meals = Math.max(1, t.meals - (inventory.count('bonecharm') ? 1 : 0));
    a.trust = Math.min(meals, (a.trust ?? 0) + (treat ? 2 : 1));
    a.full = 1.6;
    survival.feedback.popup(a.x, a.y - 40, `${a.trust}/${meals}`, { item: 'ui_heart', color: '#ff9a9a' });
    if (a.trust < meals) return `The ${name} eats from your hand`;
    const pen = t.becomes ? null : this.penWithRoom(a.kind);
    if (!t.becomes && !pen) {
      a.trust = meals - 1;
      return `The ${name} trusts you, but needs a pen, or a fence with a gate, with room for it`;
    }
    survival.animals.list = survival.animals.list.filter((b) => b !== a);
    this.add(t.becomes ?? a.kind, pen, a);
    progress?.deed('tamed');
    if (t.becomes) progress?.deed('pet');
    this.game.quests?.note(t.becomes ? 'pet' : 'livestock');
    return t.becomes ? t.text : `The ${name} is tame, and walks to your pen`;
  }

  add(kind, pen, { x, y }, age = 1) {
    const a = { id: this.nextId++, kind, pen: pen?.id ?? null, x, y, ready: 0, age, vx: 0, vy: 0, wait: 0, tx: x, ty: y, walked: 0, dir: 1 };
    if (isPet(a)) Pets.ready(a);
    else a.happy = JOY.start;
    if (pen && !HOMES[pen.type]) pen.flock = true;
    this.list.push(a);
    return a;
  }

  // --- What they give ------------------------------------------------------------

  /** Days go by: wool grows, eggs are laid, young are born. */
  pass(days) {
    this.pets.pass(days);
    this.fillTroughs(days);
    const fast = this.game.progress?.has('herding') ? 2 : 1;
    const { placed, frost = 0 } = this.game.world;
    const paces = new Map([[null, fast]]);
    for (const o of placed) {
      if (!isHome(o)) continue;
      this.eat(o, days);
      this.drink(o, days);
      const want = this.comfort(o).total;
      const here = this.inPen(o);
      for (const a of here) a.happy = Math.max(0, Math.min(1, a.happy + (want - a.happy) * Math.min(1, days * 1.6)));
      paces.set(o.id, fast * this.homeOf(o).pace * (o.feed > 0 ? FED.gives : 1 - LEAN * frost) * (0.75 + 0.4 * this.mood(o)));
    }
    for (const a of this.list) {
      const t = TAME[a.kind];
      a.age = Math.min(1, (a.age ?? 1) + days);
      if (t?.gives && a.age >= 1) a.ready = Math.min(1, (a.ready ?? 0) + (days / t.days) * (paces.get(a.pen) ?? fast));
    }
    for (const o of [...placed]) {
      if (!isHome(o)) continue;
      const here = this.inPen(o);
      const kind = Object.keys(TAME).find((k) => here.filter((a) => a.kind === k && a.age >= 1).length > 1);
      o.since = kind && here.length < this.homeOf(o).room && this.mood(o) >= JOY.breeds ? (o.since ?? 0) + days * (o.feed > 0 ? FED.breeds : 1) : 0;
      if (o.since < BREED * (TAME[kind]?.breeds ?? 1)) continue;
      o.since = 0;
      const parent = here.find((a) => a.kind === kind);
      this.add(kind, o, parent, 0);
      this.game.hud?.toast(`A young ${SPECIES[kind].name} was born in the pen`);
    }
  }

  /** The animals of a home eat, and more feed comes from a trough or a barn beside it. */
  eat(o, days) {
    const n = this.inPen(o).length;
    if (!n) return;
    if (!(o.feed > 0)) {
      o.feed = 0;
      for (const t of this.game.world.placed) {
        if ((t.type !== 'feedtrough' && t.type !== 'barn') || Math.hypot(t.x - o.x, t.y - o.y) > TROUGH) continue;
        const i = t.slots.findIndex((s) => FEEDS[s?.item] && (t.type === 'feedtrough' || s.item === 'hay'));
        if (i < 0) continue;
        o.feed += FEEDS[t.slots[i].item];
        if (!--t.slots[i].n) t.slots[i] = null;
        break;
      }
    }
    o.feed = Math.max(0, o.feed - days * n);
  }

  // --- Water, a roof, and how they feel ---------------------------------------------------

  near(o, types, reach = TROUGH) { return this.game.world.placed.filter((t) => types.includes(t.type) && Math.hypot(t.x - o.x, t.y - o.y) < reach); }

  /** Where they drink: 'river', 'well', 'canal', a pit, a trough with water in it, or null. */
  waterOf(o) {
    const { world } = this.game;
    if (world.gen.riverDistance(o.x, o.y) < 230 && !world.gen.isCave(o.y)) return 'river';
    if (this.near(o, ['well', 'fountain']).length) return 'well';
    const trough = this.near(o, ['watertrough']).find((t) => t.level > 0);
    if (trough) return trough;
    const pool = world.pits?.poolNear(o.x, o.y, TROUGH);
    if (pool) return pool;
    if (world.placed.some((p) => p.type === 'channel')) for (const c of wetChannels(world)) if (Math.hypot(c.x - o.x, c.y - o.y) < TROUGH) return 'canal';
    return null;
  }

  drink(o, days) {
    const n = this.inPen(o).length;
    const from = n ? this.waterOf(o) : null;
    if (from?.level > 0) from.level = Math.max(0, from.level - days * n * SIPS);
  }

  /** Rain fills open troughs. */
  fillTroughs(days) {
    const { world, survival } = this.game;
    for (const o of world.placed) {
      if (o.type !== 'watertrough') continue;
      const rain = survival.rainOn?.(o) ?? 0;
      if (rain > 0.05) o.level = Math.min(1, (o.level ?? 0) + rain * days * 6);
    }
  }

  /** What they have and what they miss: {fed, water, shelter, total 0..1} */
  comfort(o) {
    const fed = o.feed > 0;
    const water = !!this.waterOf(o);
    const shelter = o.type === 'henhouse' || this.near(o, ['livestockshed', 'barn']).length > 0;
    const total = JOY.base + (fed ? JOY.fed : 0) + (water ? JOY.water : 0) + (shelter ? JOY.shelter : 0);
    return { fed, water, shelter, total: this.homeOf(o).open ? total * 0.5 : total };
  }

  /** How happy those in a home are on the whole. */
  mood(o) {
    const here = this.inPen(o);
    return here.length ? here.reduce((sum, a) => sum + a.happy, 0) / here.length : JOY.start;
  }

  /** For the chips above the options of a home: [{icon, share, text, low}] */
  status(o) {
    if (!isHome(o) || !this.inPen(o).length) return [];
    const { fed, water, shelter } = this.comfort(o);
    const mood = this.mood(o);
    return [
      { icon: 'ui_heart', share: mood, text: mood > 0.7 ? 'Happy' : mood >= JOY.breeds ? 'Content' : 'Unhappy', low: mood < JOY.breeds },
      { icon: 'ui_hunger', text: fed ? 'Fed' : 'No feed', low: !fed },
      { icon: 'gourd', text: water ? 'Water' : 'Thirsty', low: !water },
      { icon: 'livestockshed', text: shelter ? 'Sheltered' : 'No roof', low: !shelter },
    ];
  }

  /** Feed goes straight to a home. Returns the days it lasts. */
  fodder(o, item, n = 1) {
    o.feed = (o.feed ?? 0) + FEEDS[item] * n;
    return o.feed / Math.max(1, this.inPen(o).length);
  }

  /** Everything that can be collected from a pen: [[item, n], ...] */
  waiting(o) {
    const sum = {};
    for (const a of this.inPen(o)) {
      const { gives } = TAME[a.kind];
      if (gives && a.ready >= 1) sum[gives[0]] = (sum[gives[0]] ?? 0) + gives[1];
    }
    return Object.entries(sum);
  }

  collect(o) {
    const got = this.waiting(o);
    for (const a of this.inPen(o)) if (a.ready >= 1) a.ready = 0;
    return got;
  }

  /** One goes to the kitchen. */
  butcher(o, kind) {
    const a = this.inPen(o).find((b) => b.kind === kind && b.age >= 1);
    if (!a) return [];
    this.list.splice(this.list.indexOf(a), 1);
    return [['rawmeat', TAME[kind].meat], ...(kind === 'fowl' ? [['feather', 2]] : [['pelt', 1]]), ...(TAME[kind].fat ? [['tallow', TAME[kind].fat]] : [])];
  }

  /** What the panel of a pen offers. */
  options(o, add) {
    const { game } = this;
    const { room, open } = this.homeOf(o);
    const here = this.inPen(o);
    const got = this.waiting(o);
    const label = (list) => list.map(([item, n]) => `${n} ${item === 'egg' ? 'eggs' : ITEMS[item].name.toLowerCase()}`).join(', ');
    const next = here.filter((a) => a.age >= 1).reduce((m, a) => Math.max(m, a.ready), 0);
    add('collect', got[0]?.[0] ?? 'wool', got.length ? `Collect ${label(got)}` : 'Collect', open ? 'The fence is broken. Close it, or they stay unhappy' : `${here.length} of ${room} places taken`, got.length ? '' : here.length ? `Nothing yet, ${Math.round(next * 100)}% there` : 'No animals yet. Feed a wild sheep, goat, cow, pig or fowl from your hand', () => {
      for (const [item, n] of this.collect(o)) game.give(item, n);
    });
    const feed = Object.keys(FEEDS).find((i) => game.inventory.count(i));
    if (here.length && !this.waterOf(o)) add('thirst', 'waterlog', 'They need water', '', 'Put a water trough, a well or a pit full of water near them', () => {});
    if (here.length) add('feed', feed ?? 'hay', feed ? `Feed them ${ITEMS[feed].name.toLowerCase()}` : 'Feed them', o.feed > 0 ? `Lasts ${Math.max(1, Math.round((o.feed / here.length) * 24))} hours. They give more and have young sooner` : 'Happy animals give more and have young', feed ? '' : 'Needs hay, grass or crops', () => {
      const n = Math.min(3, game.inventory.count(feed));
      game.inventory.take(feed, n);
      this.fodder(o, feed, n);
    });
    for (const kind of Object.keys(TAME)) {
      const n = here.filter((a) => a.kind === kind).length;
      if (n) add(`meat-${kind}`, 'rawmeat', `Take a ${SPECIES[kind].name.replace('wild ', '')} for meat`, `${n} here`, here.some((a) => a.kind === kind && a.age >= 1) ? '' : 'Still too young', () => {
        for (const [item, m] of this.butcher(o, kind)) game.give(item, m);
      });
    }
  }

  /** A pen is taken down: its animals run free. */
  release(o) {
    const { animals } = this.game.survival;
    for (const a of this.inPen(o)) animals.add(a.kind, a.x, a.y);
    this.list = this.list.filter((a) => a.pen !== o.id);
    delete o.flock;
  }

  // --- Each frame ------------------------------------------------------------------

  update(dt) {
    const { world, player, survival } = this.game;
    for (const a of this.list) {
      if (a.joy > 0 && !isPet(a)) a.joy -= dt;
      if (isPet(a)) {
        this.pets.update(a, dt);
        continue;
      }
      const pen = world.placed.find((o) => o.id === a.pen);
      if (!pen) continue;
      const { rx, ry, dy, paddock } = this.homeOf(pen);
      if (paddock) {
        this.roam(a, dt, pen, paddock);
        continue;
      }
      const cy = pen.y + dy;
      const inside = Math.abs(a.x - pen.x) < rx + 4 && Math.abs(a.y - cy) < ry + 6;
      if (!inside) { // on the way there; nobody watches the last bit
        const d = Math.hypot(pen.x - a.x, cy - a.y);
        if (Math.hypot(a.x - player.x, a.y - player.y) > 900 || (a.lost = (a.lost ?? 0) + dt) > 25) Object.assign(a, { x: pen.x, y: cy, lost: 0 });
        else {
          a.vx = ((pen.x - a.x) / d) * 70;
          a.vy = ((cy - a.y) / d) * 70;
          this.go(a, dt);
        }
        continue;
      }
      a.lost = 0;
      a.asleep = this.game.clock.night > 0.7 && a.id % 4 !== 0;
      if (a.asleep) {
        a.vx = a.vy = 0;
        continue;
      }
      a.wait -= dt;
      if (a.wait <= 0) {
        a.wait = 1.5 + this.rng() * 5;
        a.tx = pen.x + (this.rng() * 2 - 1) * rx;
        a.ty = cy + (this.rng() * 2 - 1) * ry;
      }
      const d = Math.hypot(a.tx - a.x, a.ty - a.y);
      const pace = d > 4 ? (a.kind === 'fowl' ? 40 : 24) : 0;
      a.vx = pace && ((a.tx - a.x) / d) * pace;
      a.vy = pace && ((a.ty - a.y) / d) * pace;
      this.go(a, dt);
    }
    for (const a of this.list) survival.animals.pace(a, world);
    for (const a of survival.animals.list) if (a.full > 0) a.full -= dt;
  }

  /** Life in a paddock: from anywhere to the gate, through it, and about on the grass inside. */
  roam(a, dt, gate, paddock) {
    const { player, clock } = this.game;
    if (!inPaddock(paddock, a.x, a.y)) {
      const first = [...paddock.tiles.values()].reduce((m, t) => (Math.hypot(t.x - gate.x, t.y - gate.y) < Math.hypot(m.x - gate.x, m.y - gate.y) ? t : m));
      const to = Math.hypot(a.x - gate.x, a.y - gate.y) < 26 || a.through ? first : gate;
      if (to === first) a.through = true;
      const d = Math.hypot(to.x - a.x, to.y - a.y) || 1;
      if (Math.hypot(a.x - player.x, a.y - player.y) > 900 || (a.lost = (a.lost ?? 0) + dt) > 25) return Object.assign(a, spotIn(paddock, this.rng), { lost: 0, through: false });
      Object.assign(a, { vx: ((to.x - a.x) / d) * 70, vy: ((to.y - a.y) / d) * 70, asleep: false });
      Object.assign(a, { tx: first.x, ty: first.y });
      return this.go(a, dt);
    }
    Object.assign(a, { lost: 0, through: false });
    a.asleep = clock.night > 0.7 && a.id % 4 !== 0;
    a.wait -= dt;
    if (!a.asleep && a.wait <= 0) {
      a.wait = 2 + this.rng() * 6;
      const to = spotIn(paddock, this.rng);
      const d = Math.hypot(to.x - a.x, to.y - a.y);
      const far = Math.min(1, 90 / (d || 1)); // a few steps at a time
      const at = { x: a.x + (to.x - a.x) * far, y: a.y + (to.y - a.y) * far };
      const free = [0.33, 0.66, 1].every((t) => inPaddock(paddock, a.x + (at.x - a.x) * t, a.y + (at.y - a.y) * t));
      if (free) Object.assign(a, { tx: at.x, ty: at.y });
    }
    const d = Math.hypot(a.tx - a.x, a.ty - a.y);
    const pace = !a.asleep && d > 4 ? (a.kind === 'fowl' ? 40 : 24) : 0;
    a.vx = pace && ((a.tx - a.x) / d) * pace;
    a.vy = pace && ((a.ty - a.y) / d) * pace;
    return this.go(a, dt);
  }

  go(a, dt) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.walked += Math.hypot(a.vx, a.vy) * dt;
    if (Math.abs(a.vx) > 2) a.dir = Math.sign(a.vx);
  }

  /** What wolves keep away from. */
  get fears() {
    return this.list.filter((a) => a.kind === 'dog' && this.pets.obeys(a)).map((a) => ({ x: a.x, y: a.y, r: a.fights ? 26 : 130 }));
  }

  addTo(add, time, art = {}, view = null) {
    for (const a of this.list) {
      if (view && !inView(a, view)) continue;
      const small = a.age < 1;
      const shown = animalFrame({ ...a, look: a.id }, time);
      if (small && !ANIMAL_ART[`${a.kind}_young`]) Object.assign(shown, { sprite: `${a.kind}_young`, pose: null });
      add({ ...animalEntry(a, shown, Math.round(SPECIES[a.kind].shadow * (small ? 0.7 : 1)), art), ...(isPet(a) && { target: { pet: a } }) });
    }
  }

  /** What they feel, in little bubbles that come and go. */
  attach(renderer) {
    renderer.addLayer('top', (r, view) => {
      for (const a of this.list) {
        if (!inView(a, view)) continue;
        const pet = isPet(a);
        const sign = a.alert > 0 && pet ? 'alert' : a.joy > 0 ? 'happy' : a.asleep || a.age < 1 ? null : pet ? (this.pets.obeys(a) ? null : 'hungry') : a.happy < JOY.breeds ? 'hungry' : a.happy > 0.85 && a.id % 3 === 0 ? 'happy' : null;
        if (!sign || (!(a.alert > 0) && !(a.joy > 0) && !signUp(r.time, a.id))) continue;
        drawEmote(r, sign, a.x, a.y - SPECIES[a.kind].size * 1.5 - (a.kind === 'owl' && Math.hypot(a.vx, a.vy) > 5 ? 40 : 12), a.alert > 0 || a.joy > 0 ? 1 : r.time, a.alert > 0 || a.joy > 0 ? 0 : a.id);
      }
    });
  }
}
