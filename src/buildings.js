// Building sites, and buildings that get better. The registry BUILDINGS says how long everything
// takes, what each level is worth and what it costs; the class Buildings runs the work.
// No DOM, no canvas.
//
// A placed object that is a building knows
//   state          'building' | 'active' | 'upgrading'
//   level          1..3
//   hp             only when it is damaged
// and while work goes on also
//   buildDuration  seconds of work for one builder of plain skill
//   buildProgress  0..1
//   remainingTime  what is left of buildDuration; builders on the spot wear it down, each by their skill
//   assignedNpcs   ids of the people who build here
//   upgradeTargetId  the building it turns into, or null; typeId: what a site is going to be
// An unfinished building is of a type of its own, 'site:leanto': it takes up the same ground, and
// is of no use to anyone yet.
import { footprint } from './build.js';
import { JOINED } from './grid.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { isAdult } from './people.js';
import { ERAS, RECIPES } from './recipes.js';
import { practise, skillOf } from './skills.js';
import { storeOf } from './storage.js';

export const SITE = 'site:';
export const MOST = 4; // builders at one site
const TILE = 48;
const REACH = 62; // px from the edge of a building that a builder works from
const ROW = 170; // and the player from a stretch of wall or ditch, so a row gets done from one spot
const WEAK = 0.5; // below this share of its health a building is worth half

/** Seconds of work, for one builder of plain skill. All others follow from their size. */
const SECONDS = {
  leanto: 30, basket: 8, pitcache: 18, dryingrack: 12, tanningframe: 12,
  longhouse: 60, kiln: 25, smelter: 40, amphorarack: 20, chest: 15, tradingpost: 60, well: 30,
  forge: 50, granary: 45, ironcrate: 18, millstone: 25, sentrytower: 40, anvil: 12, grindstone: 15,
  palisade: 4, palisadegate: 6, stonewall: 7, channel: 4, workbench: 5, plaza: 20, caravanstop: 45, livestockshed: 40,
  keep: 120, barn: 75, stonevault: 70, tower: 75, watchtower: 60, bakery: 65, castle: 180,
};
const HP = { leanto: 100, hut: 160, longhouse: 250, keep: 800, castle: 1200, tower: 600, stonevault: 700, stonewall: 420 };

/** These are put down by hand and stand at once: small things, and fences. */
const AT_ONCE = new Set(['scarecrow', 'feedtrough', 'watertrough', 'standtorch', 'brazier', 'ruinstone', 'spikes']);

/** Buildings that turn into better ones: each step is a level. */
const LADDERS = [
  ['leanto', 'longhouse', 'keep'], ['hut', 'longhouse', 'keep'],
  ['basket', 'chest', 'stonevault'], ['pitcache', 'amphorarack', 'granary'],
  ['sentrytower', 'watchtower', 'tower'], ['palisade', 'stonewall'],
];
/** Walls, gates and ditches are built too, one short stretch after the other. */
const STRETCHES = new Set(['palisade', 'palisadegate', 'stonewall', 'channel']);
/** There is nothing to make better about these. */
const PLAIN = new Set(['workbench', 'palisadegate', 'channel', 'plaza']);

// --- What a village is made of --------------------------------------------------------------------

export const CATEGORIES = {
  shelter: { name: 'Shelter', icon: 'longhouse' }, storage: { name: 'Storage', icon: 'timberchest' }, production: { name: 'Production', icon: 'ui_anvil' }, trade: { name: 'Trade', icon: 'ui_trade' },
  defense: { name: 'Defence', icon: 'roundshield' }, community: { name: 'Community', icon: 'plaza' },
};
/** The landmarks of a village by age: [type, category]. */
export const LANDMARKS = [
  { era: 0, name: 'Stone Age', hubs: [['plaza', 'community'], ['leanto', 'shelter'], ['workbench', 'production'], ['basket', 'storage'], ['pitcache', 'storage'], ['dryingrack', 'production']] },
  { era: 2, name: 'Bronze Age', hubs: [['longhouse', 'shelter'], ['kiln', 'production'], ['smelter', 'production'], ['well', 'community'], ['channel', 'production'], ['amphorarack', 'storage'], ['chest', 'storage'], ['caravanstop', 'trade']] },
  { era: 3, name: 'Iron Age', hubs: [['palisade', 'defense'], ['palisadegate', 'defense'], ['forge', 'production'], ['granary', 'storage'], ['ironcrate', 'storage'], ['millstone', 'production'], ['livestockshed', 'production'], ['sentrytower', 'defense']] },
  { era: 4, name: 'Medieval', hubs: [['keep', 'shelter'], ['tradingpost', 'trade'], ['barn', 'storage'], ['stonevault', 'storage'], ['bakery', 'production'], ['tower', 'defense']] },
];
const TAGS = {
  ...Object.fromEntries(LANDMARKS.flatMap((l) => l.hubs)), watchtower: 'defense', castle: 'shelter', greenhouse: 'shelter', market: 'trade', caravel: 'trade', locomotive: 'trade', cart: 'storage', coalcart: 'storage',
  campfire: 'community', fountain: 'community', bridge: 'community', rail: 'community', hivebox: 'production',
  feedtrough: 'production', gate: 'defense', gatehouse: 'defense', stonewall: 'defense', snare: 'defense', deadfall: 'defense',
};
/** The one category of anything that can be built: a key of CATEGORIES. */
export function categoryOf(type) {
  const def = OBJECTS[type] ?? {};
  return TAGS[type] ?? (def.beds ? 'shelter' : def.store ? 'storage' : def.fear ? 'defense' : 'production');
}
/** What a step costs and takes, where it is not worked out from the recipe. */
const STEPS = {
  'leanto>longhouse': { needs: { firewood: 12, drygrass: 8, stone: 4 }, seconds: 45 },
  'hut>longhouse': { needs: { firewood: 10, drygrass: 6, stone: 4 }, seconds: 45 },
  'longhouse>keep': { needs: { stone: 32, plank: 8, ironingot: 3 }, seconds: 100 },
  'basket>chest': { needs: { plank: 6, rope: 1 }, seconds: 15 },
};
const GROWS = { capacity: [1, 1.5, 2], speed: [1, 1.25, 1.6], hp: [1, 1.5, 2], fear: [1, 1.15, 1.3], beds: [0, 2, 4] };

export const isBuilt = (type) => !!OBJECTS[type] && OBJECTS[type].use === 'building' && !OBJECTS[type].fixed && (STRETCHES.has(type) || (!OBJECTS[type].site && OBJECTS[type].solid > 0)) && !AT_ONCE.has(type) && !!ITEMS[type]?.places;
const recipeOf = (type) => RECIPES.find((r) => r.makes === type);
const tens = (n) => Math.round(n / 10) * 10;
const secondsOf = (type) => SECONDS[type] ?? Math.max(8, Math.round(OBJECTS[type].solid / 5) * 5);
const without = (needs, share) => Object.fromEntries(Object.entries(needs).filter(([item]) => item !== 'blueprint').map(([item, n]) => [item, Math.ceil(n * share)]));

/** What a building of this type is worth at a level: {hp, capacity, beds, health, warmth, shelter, speed, fear}. */
function worthOf(type, level) {
  const def = OBJECTS[type];
  const era = recipeOf(type)?.era ?? 0;
  const at = level - 1;
  return {
    hp: tens((HP[type] ?? 60 + era * 40 + def.solid * 2) * GROWS.hp[at]),
    capacity: Math.round((def.store ?? 0) * GROWS.capacity[at]),
    beds: def.beds ? def.beds + GROWS.beds[at] : 0,
    health: def.rest ? Math.min(60, def.rest.health + at * 8) : 0,
    warmth: def.rest ? Math.min(100, def.rest.warmth + at * 10) : 0,
    shelter: !def.rest ? '' : def.rest.warmth + at * 10 >= 85 ? 'Cold and storms' : def.rest.warmth + at * 10 >= 70 ? 'Rain and cold' : 'Rain',
    speed: def.station ? GROWS.speed[at] : 0,
    fear: Math.round((def.fear ?? 0) * GROWS.fear[at]),
  };
}

function define(type) {
  const def = OBJECTS[type];
  const { era = 0, needs = {} } = recipeOf(type) ?? {};
  const ladder = LADDERS.find((l) => l.includes(type));
  const better = !PLAIN.has(type) && (def.store || def.beds || def.station || def.fear);
  const levels = [];
  for (let level = 1; level <= (ladder ? ladder.length : better ? 3 : 1); level++) {
    const id = ladder ? ladder[level - 1] : type;
    const step = level > 1 && (STEPS[`${ladder?.[level - 2]}>${id}`] ?? {
      needs: without(ladder ? recipeOf(id).needs : needs, ladder ? 0.8 : level === 2 ? 0.6 : 1),
      seconds: Math.round(secondsOf(id) * (ladder ? 0.8 : level === 2 ? 1 : 1.5)),
    });
    const from = ladder ? recipeOf(id).era : Math.min(ERAS.length - 1, era + level - 2);
    levels.push({
      level, type: id, name: ITEMS[id].name, activeSprite: OBJECTS[id].sprite, ...worthOf(id, ladder ? 1 : level),
      // How one gets here from the level before. Level 2 needs the age or a villager who is a Builder, level 3 both.
      upgrade: step ? { needs: step.needs, seconds: step.seconds, era: from, builders: 1, either: level === 2 } : null,
    });
  }
  const level = ladder ? ladder.indexOf(type) + 1 : 1;
  return {
    id: type, name: ITEMS[type].name, category: categoryOf(type), era, level, maxLevel: levels.length, ladder: !!ladder, levels,
    baseBuildDuration: secondsOf(type), scaffoldingSprite: scaffoldOf(JOINED[type] ? 0 : def.solid),
    activeSprite: def.sprite, upgradedSprite: levels[level]?.activeSprite ?? null,
  };
}

/** The scaffolding that fits around a building, see scaffoldArt.js. */
export const scaffoldOf = (solid) => `scaffold_${solid <= 22 ? 's' : solid <= 38 ? 'm' : solid <= 58 ? 'l' : 'xl'}`;

export const BUILDINGS = Object.fromEntries(Object.keys(OBJECTS).filter(isBuilt).map((type) => [type, define(type)]));

for (const { id, name, scaffoldingSprite } of Object.values(BUILDINGS)) {
  const { solid, shadow } = OBJECTS[id];
  OBJECTS[SITE + id] = { sprite: scaffoldingSprite, solid, shadow, use: 'building', own: true, name, building: id };
  if (JOINED[id]) JOINED[SITE + id] = JOINED[id]; // a stretch of wall keeps its place in the row
}

// --- One building ---------------------------------------------------------------------------------

/** What it is, or is going to be. */
export const typeOf = (o) => OBJECTS[o.type]?.building ?? o.type;
export const defOf = (o) => BUILDINGS[typeOf(o)] ?? null;
export const isWorkedOn = (o) => o.state === 'building' || o.state === 'upgrading';
export const levelOf = (o) => { const def = defOf(o); return !def ? 1 : def.ladder ? def.level : Math.min(def.maxLevel, Math.max(1, o.level ?? 1)); };
export const statsOf = (o) => defOf(o)?.levels[levelOf(o) - 1] ?? null;
export const nextOf = (o) => defOf(o)?.levels[levelOf(o)] ?? null;
/** 0..1 of its health. */
export const healthOf = (o) => { const max = statsOf(o)?.hp; return max && Number.isFinite(o.hp) ? Math.max(0, Math.min(1, o.hp / max)) : 1; };
const share = (o) => (healthOf(o) < WEAK ? 0.5 : 1);

/** What it is worth to the people now: nothing while it is a site. */
const inUse = (o) => (OBJECTS[o.type].building ? null : statsOf(o));
export const bedsOf = (o) => inUse(o)?.beds ?? OBJECTS[o.type].beds ?? 0;
export const fearOf = (o) => (inUse(o)?.fear ?? OBJECTS[o.type].fear ?? 0) * share(o);
export const speedOf = (o) => inUse(o)?.speed || 1;
export function restOf(o) {
  const s = statsOf(o);
  const { rest } = OBJECTS[o.type];
  return rest && s ? { health: s.health * share(o), warmth: s.warmth * share(o) } : rest;
}

const PANTRY = 300; // px from a home in which someone looks after a store
/** How many times as long as in a bag food lasts in a store: better at each level, and near a home. */
export function keepsOf(world, o) {
  const { keeps } = storeOf(o.type);
  if (keeps <= 1) return keeps;
  const def = defOf(o);
  const near = world.placed.some((h) => OBJECTS[h.type].rest && bedsOf(h) > 0 && Math.hypot(h.x - o.x, h.y - o.y) < PANTRY + OBJECTS[h.type].solid);
  return Math.round(keeps * (def && !def.ladder ? 1 + 0.15 * (levelOf(o) - 1) : 1) * (near ? 1.2 : 1) * 10) / 10;
}

/** MM:SS, rounded up, so that it reads 00:00 only when it is done. */
export function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds - 1e-6));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** The whole of it as plain data, in the shape other tools expect. */
export function recordOf(o) {
  const def = defOf(o);
  const work = isWorkedOn(o);
  const footY = o.y;
  return {
    uid: o.id, typeId: typeOf(o), level: levelOf(o), maxLevel: def?.maxLevel ?? 1, tx: Math.floor(o.x / TILE), ty: Math.floor(footY / TILE),
    state: o.state ?? 'active', buildProgress: work ? o.buildProgress : 1, buildDuration: work ? o.buildDuration : def?.baseBuildDuration ?? 0,
    remainingTime: work ? o.remainingTime : 0, assignedNpcs: [...(o.assignedNpcs ?? [])], upgradeTargetId: o.upgradeTargetId ?? null, category: def?.category ?? categoryOf(typeOf(o)),
  };
}

const WORK = ['typeId', 'buildDuration', 'buildProgress', 'remainingTime', 'assignedNpcs', 'upgradeTargetId', 'targetLevel', 'spent', 'byHand'];
const clear = (o) => { for (const k of WORK) delete o[k]; };

/** Safe values for a building from a save, whatever its age. Buildings from before there were sites are finished. */
export function hydrate(o) {
  const def = defOf(o);
  if (!def) return o;
  const site = !!OBJECTS[o.type].building;
  if (o.state === 'scaffolding') o.state = 'building';
  o.level = def.ladder ? def.level : Math.min(def.maxLevel, Math.max(1, Math.floor(o.level) || 1));
  const target = o.upgradeTargetId && def.levels[o.level]?.type === o.upgradeTargetId;
  o.state = site ? 'building' : o.state === 'upgrading' && target ? 'upgrading' : 'active';
  if (o.hp !== undefined && !(o.hp > 0 && o.hp < statsOf(o).hp)) delete o.hp;
  if (o.state === 'active') {
    clear(o);
    return o;
  }
  const full = site ? def.baseBuildDuration : nextOf(o).upgrade.seconds;
  o.typeId = def.id;
  o.buildDuration = o.buildDuration > 0 && Number.isFinite(o.buildDuration) ? o.buildDuration : full;
  const left = Number.isFinite(o.remainingTime) ? o.remainingTime : o.buildDuration * (1 - (Number.isFinite(o.buildProgress) ? o.buildProgress : 0));
  o.remainingTime = Math.min(o.buildDuration, Math.max(0, left));
  o.buildProgress = 1 - o.remainingTime / o.buildDuration;
  o.assignedNpcs = Array.isArray(o.assignedNpcs) ? [...new Set(o.assignedNpcs)].slice(0, MOST) : [];
  o.upgradeTargetId = site ? null : o.upgradeTargetId;
  return o;
}

// --- The work -------------------------------------------------------------------------------------

export class Buildings {
  constructor(game) {
    this.game = game;
    this.qa = { instant: false, fast: false };
    this.wait = 0;
  }

  /** The level it has when it is newly built. */
  firstLevel(type) { return BUILDINGS[type]?.level ?? 1; }

  get people() { return this.game.villagers.people; }
  get list() { return this.game.world.placed.filter(isWorkedOn); }
  byId(id) { return this.game.world.placed.find((o) => o.id === id) ?? null; }

  reset() { for (const o of this.game.world.placed) hydrate(o); }

  /** Something was put down: a site, if it is a building that takes work. */
  begin(o) {
    const type = typeOf(o);
    const def = BUILDINGS[type];
    Object.assign(o, { state: 'building', level: def.level, typeId: type, buildDuration: def.baseBuildDuration, buildProgress: 0, remainingTime: def.baseBuildDuration, assignedNpcs: [], upgradeTargetId: null });
    this.staff(o);
    if (!o.assignedNpcs.length) this.addBuilder(o.id, this.people.leadId); // nobody else: the player's own hands
    if (this.qa.instant) this.finish(o);
    return o;
  }

  // --- Who builds ---

  /** Assigns someone, or takes them off another site first. False if there is no room or no such person. */
  addBuilder(buildingId, npcId) {
    const o = this.byId(buildingId);
    const p = this.people.byId(npcId);
    if (!o || !isWorkedOn(o) || !p?.member || !this.able(p) || (o.assignedNpcs.length >= MOST && !o.assignedNpcs.includes(npcId))) return false;
    if (o.assignedNpcs.includes(npcId)) return true;
    this.unassign(npcId);
    o.assignedNpcs.push(npcId);
    return true;
  }

  removeBuilder(buildingId, npcId) {
    const o = this.byId(buildingId);
    if (!o?.assignedNpcs?.includes(npcId)) return false;
    o.assignedNpcs = o.assignedNpcs.filter((id) => id !== npcId);
    return true;
  }

  unassign(npcId) { for (const o of this.list) this.removeBuilder(o.id, npcId); }

  /** Old enough to swing a hammer? */
  able(p) { return isAdult(p); }

  /** The site someone is assigned to, or null. */
  siteOf(npcId) {
    for (const o of this.game.world.placed) if (o.assignedNpcs?.includes(npcId) && isWorkedOn(o)) return o;
    return null;
  }

  /** Builders by role who have no site yet go to one that nobody works at. */
  staff(o) {
    if (o.assignedNpcs.length || o.byHand) return;
    const free = this.people.members.filter((p) => p.job === 'builder' && p.id !== this.people.leadId && this.able(p) && !this.siteOf(p.id))
      .sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y));
    if (free[0]) this.addBuilder(o.id, free[0].id);
  }

  /** The player goes on with whatever nobody works at and is within reach, such as the next stretch of a wall. */
  lendHand() {
    const { leadId, lead } = this.people;
    const mine = this.siteOf(leadId);
    if (!lead || (mine && this.onSite(mine, lead))) return;
    const next = this.list.find((o) => !o.assignedNpcs.length && !o.byHand && this.onSite(o, lead));
    if (next) this.addBuilder(next.id, leadId);
  }

  /** Why someone cannot build now, or ''. */
  excuse(p) {
    const { villagers } = this.game;
    if (p.id === this.people.leadId) return '';
    if (villagers.resting) return 'rests until morning';
    if (p.starving || p.food < 12) return 'is hungry';
    return villagers.freezing ? 'is cold' : '';
  }

  /** How much of a plain builder's work someone gets done. */
  skillOf(p) { return (0.8 + skillOf(p, 'builder') / 125 + (p.job === 'builder' ? 0.2 : 0)) * (this.people.has('engineer') ? 1.25 : 1); }

  /** Is someone at the site, with the hammer in hand? */
  onSite(o, p) {
    const { player, villagers, survival, crafting, vehicles } = this.game;
    if (p.id === this.people.leadId) {
      return !player.dead && !player.moving && !player.wading && !survival.work && !crafting.job && !vehicles?.riding && Math.hypot(player.x - o.x, (player.y - o.y) * 1.3) < OBJECTS[o.type].solid + (JOINED[o.type] ? ROW : REACH);
    }
    if (this.excuse(p)) return false;
    return villagers.awake ? villagers.bodies.get(p.id)?.hammers === o.id : true; // far from home nobody is seen walking
  }

  crew(o) { return (o.assignedNpcs ?? []).map((id) => this.people.byId(id)).filter((p) => p && this.onSite(o, p)); }

  /** Seconds of work that get done in a second. 0: it is paused. */
  speed(o) { return this.crew(o).reduce((sum, p) => sum + this.skillOf(p), 0) * (this.qa.fast ? 5 : 1); }

  /** Seconds until it is done at this speed, or with one plain builder while it is paused. */
  timeLeft(o) { return o.remainingTime / (this.speed(o) || 1); }

  /** {names, paused, why}: for the sign over the site and the panel. */
  statusOf(o) {
    const all = o.assignedNpcs.map((id) => this.people.byId(id)).filter(Boolean);
    const crew = all.filter((p) => this.onSite(o, p));
    const nameOf = (p) => (p.id === this.people.leadId ? 'You' : p.character.name);
    if (crew.length) return { paused: false, names: crew.map(nameOf), why: '' };
    const [p] = all;
    const why = !p ? 'No Builder' : p.id === this.people.leadId ? 'Stand beside it' : this.excuse(p) ? `${nameOf(p)} ${this.excuse(p)}` : `${nameOf(p)} is on the way`;
    return { paused: true, names: all.map(nameOf), why };
  }

  // --- How it goes on ---

  update(dt) {
    if ((this.wait -= dt) < 0) {
      this.wait = 1.5;
      for (const o of this.list) {
        o.assignedNpcs = o.assignedNpcs.filter((id) => this.people.byId(id)?.member);
        this.staff(o);
      }
      this.lendHand();
    }
    for (const o of this.list) this.updateProgress(o.id, dt);
  }

  /** One tick of work. Returns 0..1. */
  updateProgress(buildingId, dt) {
    const o = this.byId(buildingId);
    if (!o || !isWorkedOn(o)) return 1;
    const crew = this.crew(o);
    const speed = this.speed(o);
    if (this.qa.instant) o.remainingTime = 0;
    o.remainingTime = Math.max(0, o.remainingTime - speed * dt);
    o.buildProgress = 1 - o.remainingTime / o.buildDuration;
    for (const p of crew) practise(p, 'builder', dt * 0.12);
    if (o.remainingTime <= 0) this.finish(o);
    return o.buildProgress ?? 1;
  }

  /** It stands. Everyone goes back to what they did before. */
  finish(o) {
    const { world, player, villagers, survival } = this.game;
    const upgraded = o.state === 'upgrading';
    const type = upgraded ? o.upgradeTargetId : typeOf(o);
    const level = upgraded ? levelOf(o) + 1 : BUILDINGS[type].level;
    const crew = [...o.assignedNpcs];
    clear(o);
    this.wait = 0; // on to the next one
    const { slots, ...fresh } = OBJECTS[type].make?.() ?? {};
    for (const [k, v] of Object.entries(fresh)) o[k] ??= v;
    Object.assign(o, { type, level, state: 'active' });
    delete o.hp;
    const { capacity } = statsOf(o);
    if (capacity) o.slots = [...(o.slots ?? []), ...Array(Math.max(0, capacity - (o.slots?.length ?? 0))).fill(null)];
    world.changes++;
    for (const b of [player, ...villagers.bodies.values(), ...(survival?.animals?.list ?? [])]) {
      if (Math.hypot(b.x - o.x, (b.y - o.y) / 0.55) < OBJECTS[type].solid) Object.assign(b, world.freeSpot(b.x, b.y + 8));
    }
    this.game.raised?.(o, { upgraded, crew });
    return o;
  }

  // --- Better ones ---

  /** What stands in the way of the next level: {next, parts, era, builders, why}, or null at the top. */
  upgradeOf(o) {
    const next = nextOf(o);
    if (!next) return null;
    const { crafting } = this.game;
    const { needs, era, builders, either } = next.upgrade;
    const shelves = crafting.shelves();
    const parts = Object.entries(needs).map(([item, need]) => ({ item, need, have: crafting.have(item, shelves) }));
    const known = crafting.era >= era;
    const hands = this.people.members.filter((p) => p.job === 'builder' && p.id !== this.people.leadId && this.able(p)).length >= builders;
    const fits = this.room(o, next.type);
    const rule = `${ERAS[era].name} ${either ? 'or' : 'and'} ${builders} Builder`;
    const why = isWorkedOn(o) ? 'Work goes on here already'
      : !(either ? known || hands : known && hands) ? `Needs: ${rule}`
        : o.jobs ? 'Empty it first' : parts.some((p) => p.have < p.need) ? 'Not enough materials' : fits;
    return { next, parts, rule, met: either ? known || hands : known && hands, why };
  }

  /** The next one may be wider. Returns what is in its way, or ''. */
  room(o, type) {
    const [rx, ry] = footprint(type);
    if (rx <= footprint(o.type)[0]) return '';
    const { world } = this.game;
    let near = '';
    for (const other of world.placed) {
      const r = OBJECTS[other.type].solid;
      if (other !== o && r && ((other.x - o.x) / (rx + r * 0.8)) ** 2 + ((other.y - o.y) / (ry + r * 0.45)) ** 2 < 1) near = `${OBJECTS[other.type].name ?? ITEMS[other.type]?.name ?? 'Something'} is too close`;
    }
    if (near) return near;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => world.gen.isWater(o.x + a * rx, o.y + b * ry) || world.isCliff(o.x + a * rx, o.y + b * ry)) ? 'No room here for a bigger one' : '';
  }

  /** Takes the materials and starts the work. Returns what stands in the way, or ''. npcId: who shall do it. */
  triggerUpgrade(buildingId, npcId = null) {
    const o = this.byId(buildingId);
    const plan = o && this.upgradeOf(o);
    if (!plan) return 'It cannot get any better';
    if (plan.why) return plan.why;
    const { crafting } = this.game;
    const { type, upgrade } = plan.next;
    crafting.spend(upgrade.needs, crafting.shelves());
    Object.assign(o, { state: 'upgrading', level: levelOf(o), typeId: o.type, buildDuration: upgrade.seconds, buildProgress: 0, remainingTime: upgrade.seconds, assignedNpcs: [], upgradeTargetId: type, spent: { ...upgrade.needs } });
    if (npcId) this.addBuilder(o.id, npcId);
    this.staff(o);
    if (!o.assignedNpcs.length) this.addBuilder(o.id, this.people.leadId);
    if (this.qa.instant) this.finish(o);
    return '';
  }

  /** Stops an upgrade. The building stays as it was, and the materials come back. */
  cancelUpgrade(o) {
    if (o.state !== 'upgrading') return;
    const { spent = {} } = o;
    clear(o);
    o.state = 'active';
    for (const [item, n] of Object.entries(spent)) this.game.give(item, n);
  }

  // --- Wear ---

  /** Claws and teeth. */
  damage(o, n) {
    const max = statsOf(o)?.hp;
    if (!max) return;
    const before = healthOf(o);
    o.hp = Math.max(max * 0.1, (o.hp ?? max) - n);
    if (before >= WEAK && healthOf(o) < WEAK) this.game.hud.toast(`The ${ITEMS[typeOf(o)].name.toLowerCase()} is badly damaged. Mend it`, 3.5);
  }

  mend(o) { delete o.hp; }
}
