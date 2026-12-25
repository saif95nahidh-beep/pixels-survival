// Places worth finding: old ruins with plans carved in stone, caves full of ore, and people who
// lost their way. Where they are follows from the seed, so older worlds have them too. They are
// built when the player first comes near, and from then on are part of the world.
import { CAVE_Y } from './config.js';
import { ITEMS } from './items.js';
import { hash2 } from './noise.js';
import { ERAS, RECIPES } from './recipes.js';
import { recipeName } from './crafting.js';

export const SQUARE = 2500; // px: at most one place in each square of this size
const SHARE = 0.72; // of the squares that have one
const HOME = 1000; // px around the first camp without any
const BUILD = 1500; // px from the player at which a place is made
const SEEN = 190;
export const KINDS = {
  ruin: { name: 'Ruins', sign: 'Old stones', glyph: 'ruin', icon: 'markerstone', text: 'You found old ruins. Something is carved into the middle stone', points: 5 },
  hoard: { name: 'Crystal cave', sign: 'Glinting rock', glyph: 'cave', icon: 'geode', text: 'A cave full of crystal and ore. Bring a pickaxe and a light', points: 4 },
  lost: { name: 'Lost traveller', sign: 'Smoke', glyph: 'people', icon: 'ui_people', text: 'Someone is stranded here, hungry and alone', points: 4 },
};

/** Can this be made in an age, going by what it is made from? */
const within = (item, era) => {
  const ways = RECIPES.filter((r) => r.makes === item);
  return !ways.length || ways.some((r) => r.era <= era);
};

/** Things of the next age that hands could already make, if someone showed how. */
export function plansFor(era, known = new Set()) {
  return RECIPES.filter((r) => r.era === era + 1 && !r.unlocks && !r.wear && !known.has(r.id)
    && (!r.at || r.at === 'fire' || within(r.at, era)) && Object.keys(r.needs).every((item) => within(item, era)));
}

export class Places {
  constructor(game, rng = Math.random) {
    Object.assign(this, { game, rng });
    this.reset();
  }

  reset(saved = {}) {
    this.made = new Map(saved.made ?? []); // id -> {kind, x, y, state}: 'made', 'found' or 'done'
    this.sites = new Map();
    this.wait = 0;
    this.near = null;
  }

  toJSON() { return { made: [...this.made] }; }

  /** The place in a square, or null: {id, kind, x, y}. */
  siteIn(i, j) {
    const id = `${i},${j}`;
    if (this.sites.has(id)) return this.sites.get(id);
    const { gen } = this.game.world;
    const roll = (k) => hash2(gen.seed + 400 + k, i, j);
    let site = null;
    if (roll(0) < SHARE) {
      const [x, y] = [(i + 0.2 + roll(1) * 0.6) * SQUARE, (j + 0.2 + roll(2) * 0.6) * SQUARE];
      let kind = roll(3) < 0.4 ? 'ruin' : roll(3) < 0.72 ? 'lost' : 'hoard';
      const mouth = kind === 'hoard' && gen.findMouth(x, y);
      if (kind === 'hoard' && !(mouth && Math.hypot(mouth.x - x, mouth.y - y) < SQUARE * 0.6)) kind = 'ruin';
      site = { id, kind, x: Math.round(kind === 'hoard' ? mouth.x : x), y: Math.round(kind === 'hoard' ? mouth.y : y) };
      if (Math.hypot(site.x - gen.camp.x, site.y - gen.camp.y) < HOME) site = null;
    }
    if (this.sites.size > 900) this.sites.clear();
    this.sites.set(id, site);
    return site;
  }

  /** Places around a point that still have something to offer, nearest first: [{...site, d}] */
  around(x, y, reach = 4200, kind = null) {
    const out = [];
    const r = Math.ceil(reach / SQUARE);
    const [i0, j0] = [Math.floor(x / SQUARE), Math.floor(y / SQUARE)];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const site = this.siteIn(i0 + i, j0 + j);
      if (!site || (kind && site.kind !== kind)) continue;
      const made = this.made.get(site.id);
      const at = made ? { ...site, ...made } : site;
      const d = Math.hypot(at.x - x, at.y - y);
      if (at.state !== 'done' && d < reach) out.push({ ...at, d });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  update(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.6;
    const { player, survival } = this.game;
    const y = survival.inCave ? player.y - CAVE_Y : player.y;
    const list = this.around(player.x, y);
    this.near = list;
    for (const site of list.slice(0, 3)) {
      if (!this.made.has(site.id) && site.d < BUILD) this.build(site);
      const made = this.made.get(site.id);
      if (made?.state === 'made' && Math.hypot(made.x - player.x, made.y - y) < SEEN) this.find(made);
      if (made?.kind === 'hoard' && made.state === 'found' && survival.inCave && site.d < 420) made.state = 'done';
    }
  }

  find(at) {
    const { hud, progress, map } = this.game;
    at.state = 'found';
    progress.earn(KINDS[at.kind].points);
    progress.deed('found');
    progress.deed(at.kind);
    map.reveal(at.x, at.y, 2);
    hud.toast(`${KINDS[at.kind].text}. +${KINDS[at.kind].points} research points`, 4.2);
    this.game.audio?.play('found');
  }

  /** Puts a place into the world. */
  build({ id, kind, x, y }) {
    const { world, villagers, crafting } = this.game;
    const at = kind === 'hoard' ? { x, y } : villagers.clearing(x, y);
    const put = (type, dx, dy, n) => {
      const p = { x: at.x + dx, y: at.y + dy };
      if (world.isBlocked(p.x, p.y) || world.isWater(p.x, p.y)) return null;
      return world.place(type, p.x, p.y, n);
    };
    if (kind === 'ruin') {
      const stone = world.place('ruinstone', at.x, at.y);
      stone.place = id;
      for (const [a, b] of [[-112, -34], [104, -40], [-128, 52], [124, 46]]) put('monolith', a, b);
      put('urn', -58, -46);
      put('urn', 62, 58);
      put('oldbones', 40, -62);
      const loot = [['flint', 'pyrite', 'bone'], ['copperore', 'tinore', 'clay'], ['bronze', 'copperore', 'leather'], ['ironingot', 'coal', 'silk'], ['coin', 'silk', 'spice']][Math.min(4, crafting.era)];
      loot.forEach((item, i) => ITEMS[item] && put(item, [-70, 78, -20][i], [30, 6, 66][i], 2));
    } else if (kind === 'hoard') {
      put('waymark', -92, 52);
      put('oldbones', 96, 66);
      const hall = { x, y: y + CAVE_Y + 110 };
      ['geode', 'ironvein', 'geode', 'ironvein', 'ironvein', 'geode', 'flintvein'].forEach((type, i) => {
        const a = (i / 7) * Math.PI * 1.5 - Math.PI * 0.25;
        for (const r of [128, 104, 84]) {
          const p = { x: hall.x + Math.cos(a) * r, y: hall.y + 20 + Math.sin(a) * r * 0.8 };
          if (world.isBlocked(p.x, p.y)) continue;
          world.place(type, p.x, p.y);
          break;
        }
      });
    } else {
      put('strandedtent', -78, -26);
      const fire = world.place('campfire', at.x, at.y);
      Object.assign(fire, { state: 'lit', fuel: 200 });
      const p = villagers.people.stranger({ ...world.freeSpot(at.x + 44, at.y + 14), fire: fire.id });
      Object.assign(p, { stranded: true, food: 8, health: 45, place: id });
    }
    this.made.set(id, { kind, x: at.x, y: at.y, state: 'made' });
  }

  /** Reading the middle stone of a ruin. */
  options(o, add) {
    const { crafting, progress, hud, player } = this.game;
    if (o.read) return void add('read', 'ui_research', 'The carvings', '', o.read, () => {});
    add('read', 'ui_research', 'Study the carvings', 'Whoever lived here knew things you do not', '', () => {
      const plans = plansFor(crafting.era, crafting.plans);
      const plan = plans[Math.floor(hash2(o.x, o.y, 7) * plans.length)];
      player.cheer();
      const at = this.made.get(o.place);
      if (at) at.state = 'done';
      progress.deed('blueprint');
      if (plan) {
        crafting.plans.add(plan.id);
        o.read = `They showed how to make: ${recipeName(plan).toLowerCase()}`;
        hud.toast(`You learnt a plan of the ${ERAS[plan.era].name}: ${recipeName(plan).toLowerCase()}. You can make it now`, 5);
      } else {
        progress.earn(20);
        o.read = 'You know all of this by heart';
        hud.toast('The carvings gave you 20 research points', 4);
      }
      this.game.audio?.play('found');
    });
  }

  /** Someone was given food and warmth. */
  rescued(p) {
    const at = this.made.get(p.place);
    if (at) at.state = 'done';
    Object.assign(p, { stranded: false, bond: Math.max(p.bond, 45), food: Math.max(p.food, 60), health: Math.max(p.health, 70) });
    this.game.progress.deed('rescued');
    this.game.progress.earn(4);
  }
}
