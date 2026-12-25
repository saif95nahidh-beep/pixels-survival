// Everything the player does to stay alive: work that takes time, fire-making, cooking,
// gathering, hunting, and the weather around it. The rules themselves are in vitals.js,
// fire.js, gather.js, weather.js and animals.js; this joins them to the world and the bag.
import { ambientAt, darkOf } from './lighting.js';
import { CAVE_Y, DAY_SECONDS } from './config.js';
import { Animals, SPECIES, inView, isThreat } from './animals.js';
import { drawStoneFoam } from './water.js';
import {
  DRILL, FUEL, HEARTH, ROAST, SPARK, burn, canFeed, drillChance, feed, fireStats, heatAt, isBurning, light, rake, roastItem, roastPlaces, soak, sparkChance,
} from './fire.js';
import { Feedback } from './feedback.js';
import { growPlots } from './farm.js';
import { Larder } from './larder.js';
import { Seasons, winterCold } from './seasons.js';
import { GATHER, TOOLS, jobFor, landGives, rollDrops } from './gather.js';
import { strikeWith } from './heldArt.js';
import { fearOf } from './buildings.js';
import { STROKE } from './civilization.js';
import { shieldOf } from './costumes.js';
import { ITEMS } from './items.js';
import { wetChannels } from './irrigation.js';
import { OBJECTS } from './objects.js';
import { covered, workOn } from './production.js';
import { Homes } from './homes.js';
import { burnPlazas, isLit } from './plaza.js';
import { CARRY, loadOf } from './storage.js';
import { recipeName } from './crafting.js';
import { KINDS } from './places.js';
import { structureOptions } from './structures.js';
import { HEAVY, Weather } from './weather.js';
import { isPool } from './pits.js';
import { coreOf } from './worldGen.js';

const CAVE_LIGHT = [46, 52, 84];
const LURED = new Set(['cat', 'owl', 'fowl', 'pheasant', 'quail']); // who a feathered lure puts at ease
const AIM = { throws: 300, shoots: 440, thrust: 90 };
const CLOSE = 66;
const WINTER_BURN = 0.45; // how much of a downpour the cold of winter is to a fire: it burns faster
const HEAVY_LOAD = 0.85; // of the usual pace, with more in the bag than CARRY
const CHILL = 0.5; // what the depth of winter adds to the cold of mild lands
const WORK_OF = { axe: 'forester', pickaxe: 'miner' }; // which job a tool belongs to, see skills.js
const percent = (v) => `${Math.round(v * 100)}% chance`;

export class Survival {
  constructor(game, rng = Math.random) {
    this.game = game;
    this.rng = rng;
    this.animals = new Animals(rng);
    this.feedback = new Feedback(rng);
    this.reset();
  }

  /** For a new or loaded world. */
  reset() {
    const { weather, seasons } = this;
    this.weather = new Weather(this.game.world?.gen.seed);
    Object.assign(this.weather, { forced: weather?.forced ?? null, forcedSand: weather?.forcedSand ?? null });
    this.seasons = new Seasons();
    this.seasons.forced = seasons?.forced ?? null;
    this.grownAt = null;
    this.animals.clear();
    this.work = null;
    this.misses = 0; // of the hand drill in a row
    this.boardWarm = 0;
    this.torchLeft = ITEMS.torch.burns;
    this.bits = [];
    this.feedback.clear();
    this.cooldown = 0; // seconds until the next throw
  }

  // --- Surroundings -----------------------------------------------------------

  get inCave() {
    return this.game.world.gen.isCave(this.game.player.y);
  }

  get rain() {
    return this.rainOn(this.game.player);
  }

  /** How wet it is at a place. Deserts stay dry, and snow puts out less than rain. */
  rainOn(o) {
    const { gen } = this.game.world;
    if (gen.isCave(o.y) || !this.weather.rain) return 0;
    const { hot, cold } = gen.climate(o.x, o.y);
    return this.weather.rain * (1 - hot) * (1 - Math.min(1, cold + winterCold(this.seasons.frost, hot)) * 0.6);
  }

  /** How thick the sand flies at a place, 0..1. */
  sandOn(o) {
    const { gen } = this.game.world;
    if (!this.weather.sand || gen.isCave(o.y)) return 0;
    return this.weather.sand * Math.max(0, Math.min(1, (gen.climate(o.x, o.y).hot - 0.3) * 3));
  }

  /** Is the weather bad enough to put out a fire here? */
  stormAt(o) {
    return !o.hearth && Math.max(this.rainOn(o), this.sandOn(o)) > HEAVY && !covered(this.game.world, o.x, o.y);
  }

  /** Rain on a fire: none under a roof or in a hearth. */
  rainAt(o) {
    return o.hearth || covered(this.game.world, o.x, o.y) ? 0 : this.rainOn(o);
  }

  /** Where the player is: {biome, hot, cold, ice, path}. Looked up a few times a second. */
  get ground() {
    const { player, world: { gen } } = this.game;
    const key = `${Math.round(player.x / 24)},${Math.round(player.y / 24)}`;
    if (this.landFor !== key || this.landGen !== gen) {
      const { x, y } = player;
      Object.assign(this, { landFor: key, landGen: gen });
      this.landAt = { biome: gen.biomeAt(x, y), ...gen.climate(x, y), ice: gen.isIce(x, y), path: gen.dirt(x, y) > 0.06, water: gen.riverDistance(x, y) < 26 && !gen.isCave(y) };
    }
    return this.landAt;
  }

  /** Is more in the bag than one can carry with ease? */
  get burdened() { return loadOf(this.game.inventory.slots) > CARRY; }

  /** How fast the ground lets one walk: sand and deep snow are slow, trails and ice are not. */
  get footing() {
    const { hot, cold, ice, path } = this.ground;
    const { player, world } = this.game;
    if (ice || world.isFrozen(player.x, player.y)) return 1.08;
    const base = path ? 1 : hot > 0.5 ? 0.92 : cold > 0.5 ? 0.86 : this.seasons.frost > 0.6 ? 0.93 : 1;
    return base * (this.burdened ? HEAVY_LOAD : 1) * (1 - 0.25 * (this.sheltered ? 0 : this.sandOn(player)));
  }

  /** Is there water to drink within reach: a river, a well, a fountain or a pit full of rain? */
  get atWater() { return this.atSpring || !!this.pool; }

  /** The full pit within reach, or null. */
  get pool() {
    const { player, world } = this.game;
    return world.pits.poolNear(player.x, player.y, 58);
  }

  /** Water that never runs out. */
  get atSpring() {
    const { player, world } = this.game;
    if (this.ground.water) return true;
    for (const o of world.placed.some((p) => p.type === 'channel') ? wetChannels(world) : []) if (Math.hypot(o.x - player.x, o.y - player.y) < 50) return true;
    return world.placed.some((o) => (o.type === 'well' || o.type === 'fountain') && Math.hypot(o.x - player.x, o.y - player.y) < 85);
  }

  /** The waterskin: filled at the water, emptied where one is thirsty. */
  drink(id, item) {
    const { player, inventory, hud } = this.game;
    if (item.fills) {
      if (!this.atWater) return hud.toast('Stand at a river, a well or an oasis to fill it');
      inventory.take(id, 1);
      this.game.give(item.fills, 1);
      return hud.toast('Your waterskin is full');
    }
    if (player.thirst > 90) return hud.toast('You are not thirsty');
    player.thirst = Math.min(100, player.thirst + item.drink);
    inventory.take(id, 1);
    this.game.give(item.leaves, 1);
    return hud.toast('Cool water. Your thirst is gone.');
  }

  /** The colour of the light, and how dark it is from 0 to 1. */
  get daylight() {
    const { clock } = this.game;
    const cloud = Math.max(this.rain, this.weather.rain * 0.5); // over sand and snow it is less grey
    const flash = this.stormy ? this.weather.flash : 0;
    const ambient = this.inCave ? CAVE_LIGHT : ambientAt(clock.hour, cloud, flash);
    return { ambient, dark: darkOf(ambient), night: this.inCave ? 1 : clock.night, flash, cloud: this.inCave ? 0 : cloud, air: !this.inCave, rain: this.rain, weather: this.weather.rain };
  }

  /** Can lightning be seen here? Not in a cave, and not where it snows or the sand is dry, but for a test. */
  get stormy() {
    return !this.inCave && (this.weather.struck >= 0 && this.weather.time - this.weather.struck < 1 || (this.rain > 0.5 && this.seasons.frost < 0.35));
  }

  /** Is the player under a roof? */
  get sheltered() {
    const { world, player } = this.game;
    return covered(world, player.x, player.y);
  }

  /** Warmth per second from fires and machines nearby. */
  get heat() {
    const { world, player } = this.game;
    let best = heatAt(world.fires, player.x, player.y);
    for (const o of world.placed) {
      const { heat } = OBJECTS[o.type];
      if (heat && isLit(o) && Math.hypot(o.x - player.x, o.y - player.y) < heat.reach) best = Math.max(best, heat.rate);
    }
    return best * (best && this.sheltered ? 1.25 : 1); // walls hold it
  }

  surroundings() {
    const { clock, inventory, world, player } = this.game;
    const roof = Homes.draught(world, player.x, player.y); // share of the cold that gets in: the better the house, the less
    const { hot } = this.ground;
    const cold = Math.min(1, this.ground.cold + winterCold(this.seasons.frost, hot) * CHILL);
    return { hot: hot * (1 + 0.35 * this.weather.sand), cold: cold * roof, shade: roof < 1, water: this.atWater, night: clock.night * roof, rain: roof < 1 ? 0 : this.rain, cave: this.inCave, torch: !!ITEMS[inventory.held]?.warmth, working: !!this.work };
  }

  get status() {
    const { player } = this.game;
    const out = [];
    if (player.sick > 0) out.push(`Food poisoning ${Math.ceil(player.sick)}s`);
    if (player.tired) out.push('Exhausted');
    if (this.burdened) out.push('Heavy load');
    if (this.inCave) out.push('In a cave');
    else if (this.weather.rain > 0.1 && this.ground.hot < 0.5 && (this.ground.cold > 0.5 || this.seasons.frost > 0.35)) out.push('Snowing');
    else if (this.sandOn(this.game.player) > 0.3) out.push('Sandstorm');
    else if (this.rain > HEAVY) out.push('Heavy rain');
    else if (this.rain > 0.1) out.push('Raining');
    if (this.ground.cold > 0.5) out.push(this.sheltered ? 'Icy cold outside' : 'Icy cold');
    if (this.ground.hot > 0.5) out.push(this.game.player.thirst < 30 ? 'Thirsty: find water' : this.game.clock.night > 0.5 ? 'Cold desert night' : 'Desert heat');
    if (this.sheltered) out.push('Sheltered');
    out.push(...this.guides());
    return out.join(', ');
  }

  /** What a compass, a map or a tablet in the bag tells. */
  guides() {
    const { inventory, world, player } = this.game;
    const has = (item) => inventory.count(item) > 0;
    const out = [];
    const way = (what, p) => {
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      const names = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
      const side = names[(Math.round(Math.atan2(p.y - player.y, p.x - player.x) / (Math.PI / 4)) + 8) % 8];
      out.push(d < 200 ? `${what}: here` : `${what}: ${Math.round(d / 480) * 10 || 10} m ${side}`);
    };
    if (this.inCave) return out;
    if (has('compass') || has('tablet')) way('Camp', world.gen.camp);
    const { trail, places } = { trail: this.game.tracks?.hint, places: this.game.places?.near ?? [] };
    if (trail) out.push(trail);
    // The nearest place worth a walk. Smoke is seen from afar; other places need a compass, or a sharp eye close by.
    const site = places.find((p) => p.kind === 'lost' || p.d < 900 || p.state === 'found' || has('compass') || has('tablet'));
    if (site) way(KINDS[site.kind].sign, site);
    // Smoke of strangers shows the way to them while the player lives alone.
    const folk = this.game.villagers?.people;
    if (folk && folk.members.length < 2 && site?.kind !== 'lost') {
      const [s] = folk.strangers.filter((p) => !p.stranded).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
      if (s) way('Smoke', s);
    }
    if (has('map') || has('tablet')) {
      const tile = `${Math.floor(player.x / 480)},${Math.floor(player.y / 480)}`;
      if (this.caveFor !== tile) {
        this.caveFor = tile;
        this.cave = world.gen.findMouth(player.x, player.y);
      }
      if (this.cave) way('Cave', this.cave);
    }
    return out;
  }

  /** Time jumps while the player sleeps: fires burn down and things grow. */
  passHours(hours) {
    const { world } = this.game;
    const seconds = (hours / 24) * DAY_SECONDS;
    this.game.villagers?.pass(hours / 24, (this.game.clock.hour - hours + 48) % 24);
    for (const o of world.fires) burn(o, seconds, this.seasons.frost * WINTER_BURN);
    burnPlazas(world, seconds);
    workOn(world, seconds);
    for (const o of world.placed) if (o.wait) o.wait = Math.max(0, o.wait - seconds);
    this.daysGo(hours / 24);
    this.animals.clear();
    this.work = null;
  }

  /** Fields, herds and ships move on. */
  daysGo(days) {
    const { game } = this;
    this.fieldDue = (this.fieldDue ?? 0) + days;
    if (this.fieldDue * DAY_SECONDS > 0.5) { // twice a second is often enough
      growPlots(game.world, this.fieldDue * DAY_SECONDS, { rain: this.weather.rain, season: this.seasons.index ?? undefined, known: (id) => game.progress?.has(id) });
      game.world.soil?.pass(this.fieldDue);
      game.world.pits?.pass(this.fieldDue, { rain: this.weather.rain, frost: this.seasons.frost });
      if (!game.progress?.deeds?.has('pool') && [...(game.world.pits?.tiles.values() ?? [])].some(isPool)) game.progress?.deed('pool');
      this.fieldDue = 0;
    }
    (this.larder ??= new Larder(game)).pass(days);
    game.herd?.pass(days);
    for (const o of game.vehicles?.pass(days) ?? []) {
      game.progress.deed('voyage');
      game.map.reveal(o.x, o.y, 9);
      game.hud.toast('Your ship is back from its voyage. Unload it!', 4);
    }
  }

  // --- Each frame -------------------------------------------------------------

  update(dt) {
    const { game } = this;
    const { world, player, clock, inventory } = game;
    this.weather.calm = game.camera?.steady ?? false;
    this.weather.update(dt, clock);
    if (this.weather.thunder && this.stormy) game.audio?.play('thunder');
    this.cooldown -= dt;
    this.turnYear(dt);

    const strangers = new Set(game.villagers?.people.strangers.map((p) => p.fire));
    for (const o of world.fires) {
      const wet = strangers.has(o.id) ? null : soak(o, dt, this.stormAt(o));
      if (wet && Math.hypot(o.x - player.x, o.y - player.y) < 900) {
        const sand = this.sandOn(o) > HEAVY;
        game.audio?.play('hiss', o);
        this.burst(o.x, o.y - 14, sand ? '#d8b070' : '#cfd8dc', wet === 'out' ? 16 : 7);
        game.hud.toast(wet === 'out' ? `The ${sand ? 'sand' : 'rain'} put out your fire. Under a roof it would burn on` : `The ${sand ? 'sand is smothering' : 'rain is drowning'} your fire`, 3.4);
      }
      const now = burn(o, dt, this.rainAt(o) + this.seasons.frost * WINTER_BURN);
      if (now === 'ash' && Math.hypot(o.x - player.x, o.y - player.y) < 500) game.hud.toast('The fire has burnt down to ash');
    }

    for (const o of world.placed) if (o.wait) o.wait = Math.max(0, o.wait - dt);

    for (const { o, recipe } of workOn(world, dt, (p) => this.rainOn(p))) {
      if (recipe && Math.hypot(o.x - player.x, o.y - player.y) < 700) game.hud.toast(`${recipeName(recipe)} is ready at the ${ITEMS[o.type].name.toLowerCase()}`, 2.6);
    }

    if (!clock.frozen) this.daysGo(dt / DAY_SECONDS);
    if (world.fires.some((o) => isBurning(o) && Math.hypot(o.x - player.x, o.y - player.y) < 130)) game.progress?.deed('fire');
    if (game.villagers?.people?.members.some((p) => game.villagers.knight(p))) game.progress?.deed('knight');
    if (game.progress?.has('medicine') && !player.dead && player.hunger > 20 && player.warmth > 10) player.health = Math.min(100, player.health + dt * 0.4);

    if (inventory.held === 'torch') {
      this.torchLeft -= dt * (1 + this.rain * 2);
      if (this.torchLeft <= 0) {
        inventory.take('torch', 1);
        this.torchLeft = ITEMS.torch.burns;
        game.hud.toast('Your torch burnt out');
      }
    }

    this.boardWarm = Math.max(0, this.boardWarm - dt);
    if (!this.boardWarm) this.misses = 0;
    this.stepWork(dt);

    this.animals.update(dt, {
      world, player, night: clock.night, rain: this.weather.rain,
      scares: this.scares(), tempted: (a) => game.herd?.tempted(a), calm: inventory.held === 'featherlure' && !player.running ? (a) => LURED.has(a.kind) : null,
      spawnAt: Math.min(1100, Math.hypot(game.camera.width, game.camera.height) / 2 / game.camera.scale + 60),
      raidPrey: (a) => game.raids?.prey(a), onRaid: (a, prey) => game.raids.bite(a, prey),
      onBite: (n, a) => this.bite(n, a),
      onHit: (a, n) => this.struck(a, n),
      onWarn: (a) => game.hud.toast(`A ${SPECIES[a.kind].name} feels threatened. Back away!`, 2.2),
      onKill: (a) => this.kill(a),
      onLand: (item, x, y, used) => this.land(item, x, y, used),
    });

    this.feedback.update(dt);
    const { animator } = player;
    if (animator.landed && player.moving && player.wading) game.audio?.step(player, { water: true });
    if (animator.landed && player.moving) this.footfall(player, player.running ? 4 : 2, null);
    const view = game.camera.view(40);
    for (const a of [this.animals.list, game.herd?.list ?? []].flat()) {
      if (!a.landed || a.wading || !inView(a, view)) continue;
      if (Math.hypot(a.vx, a.vy) > 95) this.footfall(a, SPECIES[a.kind].size > 20 ? 3 : 1, a.kind);
      else game.tracks?.print(a);
    }
    this.hunted = !player.dead && this.animals.list.some((a) => isThreat(a) && Math.hypot(a.x - player.x, a.y - player.y) < 210);

    this.bits = this.bits.filter((b) => {
      b.t -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 260 * dt;
      return b.t > 0;
    });
  }

  /** The seasons turn: the river freezes and thaws, berries grow back or do not. */
  turnYear(dt) {
    const { world, clock, hud, player, renderer } = this.game;
    const began = this.seasons.update(dt, clock);
    const bore = world.frost >= 0.7;
    world.frost = this.seasons.frost;
    if (renderer) renderer.season = this.seasons.look;
    if (began) {
      hud.toast(began.text, 4.5);
      if (began.id === 'spring' && !player.dead && this.seasons.forced === null) this.game.progress?.deed('winter');
    }
    if (bore && world.frost < 0.7) { // nobody is left standing in deep water
      for (const p of [player, ...(this.game.villagers?.bodies.values() ?? [])]) if (!p.noclip && world.isDeepWater(p.x, p.y)) Object.assign(p, world.freeSpot(p.x, p.y));
    }
    this.grownAt ??= world.now;
    if (world.now - this.grownAt >= 0.5 || world.now < this.grownAt) {
      world.growBerries(world.now - this.grownAt);
      this.grownAt = world.now;
    }
  }

  /** A foot comes down: dust, clods of mud by the water and in the rain, or powdery snow. */
  footfall(body, n, kind = null) {
    if (body.wading) return;
    this.game.tracks?.print(body, kind);
    const { gen } = this.game.world;
    const { hot, cold } = gen.climate(body.x, body.y);
    const wet = !gen.isCave(body.y) && (gen.riverDistance(body.x, body.y) < 30 || this.weather.rain > 0.4) && hot < 0.5;
    const snow = cold > 0.5 || (this.seasons.frost > 0.6 && hot < 0.25);
    const { player } = this.game;
    if (body === player || (body.animator && Math.hypot(body.x - player.x, body.y - player.y) < 260)) {
      this.game.audio?.step(body, { cave: gen.isCave(body.y), ice: this.game.world.isFrozen(body.x, body.y) || gen.isIce(body.x, body.y), snow, sand: hot > 0.5, mud: wet }, body === player ? 1 : 0.45);
    }
    this.feedback.dust(body.x, body.y + 1, { left: 1, right: -1 }[body.facing] ?? -(body.dir ?? 0), n, snow ? 'snow' : wet ? 'mud' : 'dust');
  }

  /** What wolves keep away from. */
  scares() {
    const { world, player, inventory } = this.game;
    const out = world.fires.filter(isBurning).map((o) => ({ x: o.x, y: o.y, r: fireStats(o).fear }));
    out.push(...(this.game.villagers?.fears ?? []), ...(this.game.herd?.fears ?? []));
    for (const o of world.placed) if (OBJECTS[o.type].fear && isLit(o)) out.push({ x: o.x, y: o.y, r: fearOf(o) });
    const { fear } = ITEMS[inventory.held] ?? {};
    if (fear) out.push({ x: player.x, y: player.y, r: fear });
    return out;
  }

  burst(x, y, color, n = 6) {
    for (let i = 0; i < n; i++) {
      this.bits.push({ x, y, vx: (this.rng() - 0.5) * 130, vy: -40 - this.rng() * 90, t: 0.25 + this.rng() * 0.25, color });
    }
  }

  // --- Work that takes time -----------------------------------------------------

  /** What the body does while work goes on, for the animator. */
  get pose() {
    const { work: w } = this;
    if (w) return { state: w.pose ?? 'forage', t: w.t, seconds: w.seconds };
    const { hammering, stroke } = this.game.civilization ?? {};
    if (hammering) return { state: 'craft', t: stroke, seconds: STROKE };
    return this.game.crafting?.job && !this.game.player.moving ? { state: 'craft', t: 0, seconds: 1 } : null;
  }

  /** What the hand shows: the tool in use, a prop, or what is selected in the hotbar. */
  get inHand() {
    const { inventory, crafting } = this.game;
    const { work: w } = this;
    if (w) return w.prop ?? inventory.bestTool(w.tool) ?? (ITEMS[inventory.held]?.light ? inventory.held : null);
    if (this.prop) return this.prop.item; // the last blow
    if (crafting?.job || this.game.civilization?.hammering) return ['hammer', 'mallet'].find((i) => inventory.count(i)) ?? 'stone';
    return inventory.held;
  }

  /** 0..1 of the whole task, not only of this stroke. */
  get progress() {
    const { work: w } = this;
    if (!w) return this.game.crafting?.progress ?? 0;
    const [done, of] = w.part?.() ?? [0, 1];
    return Math.min(1, (done + Math.min(1, w.t / w.seconds)) / of);
  }

  /** job: {label, seconds, stamina, x, y, tool, pose, prop, part() -> [done, of], onBeat(), onDone() -> true to go again} */
  begin(job) {
    const { player, hud } = this.game;
    if (this.work) return false;
    if (player.stamina < job.stamina) {
      hud.toast('Too tired. Rest a moment.');
      return false;
    }
    player.stamina -= job.stamina;
    if (Math.abs(job.x - player.x) > 6) player.facing = job.x < player.x ? 'left' : 'right';
    else player.facing = job.y < player.y ? 'back' : 'front';
    this.work = { ...job, t: 0, beat: 0 };
    return true;
  }

  stepWork(dt) {
    if (this.prop && (this.prop.left -= dt) <= 0) this.prop = null;
    const w = this.work;
    if (!w) return;
    const { player } = this.game;
    if (player.dead || player.moving) {
      this.work = null;
      return;
    }
    w.t += dt;
    w.beat += dt;
    if (w.beat > 0.24) {
      w.beat = 0;
      w.onBeat?.();
    }
    if (w.t < w.seconds) return;
    this.work = null;
    this.prop = w.tool ? { item: this.game.inventory.bestTool(w.tool), left: 0.24 } : null;
    if (w.onDone() && player.stamina >= w.stamina) this.begin(w);
  }

  // --- Gathering ----------------------------------------------------------------

  job(o) {
    return jobFor(o.type, (kind) => this.game.inventory.toolLevel(kind), this.game.world.isStripped(o));
  }

  gather(o) {
    const { world, hud } = this.game;
    const { nature } = this.game.renderer;
    const job = this.job(o);
    if (job.needs) return hud.toast(`You need ${TOOLS[job.needs]} for this ${job.name}`);
    return this.begin({
      label: job.verb, seconds: job.seconds * (this.game.hands?.(WORK_OF[job.usesTool] ?? 'forager') ?? 1), stamina: job.stamina, x: o.x, y: o.y, tool: job.usesTool,
      pose: { axe: 'chop', pickaxe: 'mine' }[job.usesTool] ?? 'forage',
      part: () => [world.marks.get(o.id)?.hits ?? 0, job.hits],
      onDone: () => {
        if (job.usesTool) {
          this.game.player.animator.hit();
          const tool = this.game.inventory.bestTool(job.usesTool);
          if (this.game.inventory.wear(tool)) hud.toast(`Your ${ITEMS[tool].name.toLowerCase()} broke`, 2.6);
          this.game.camera.shake(job.usesTool === 'pickaxe' ? 2 : 1);
          this.game.audio?.play(job.usesTool === 'pickaxe' ? 'mine' : 'chop', o);
        }
        const mark = world.marks.get(o.id) ?? {};
        nature.hit(o, this.game.player, job.usesTool ? 1 : 0.4);
        mark.hits = (mark.hits ?? 0) + (job.strips ? 0 : 1);
        if (job.strips) Object.assign(mark, { stripped: true, at: world.now });
        world.marks.set(o.id, mark);
        if (!job.strips && mark.hits < job.hits) return true;
        this.reap(job, o, !job.strips);
        return false;
      },
    });
  }

  /** Gives what a job yields at o, and clears o away if it is used up. */
  reap(job, o, gone) {
    const { player, renderer: { nature } } = this.game;
    const land = gone && job.usesTool ? landGives(coreOf(this.game.world.gen.biomeAt(o.x, o.y)), job.usesTool) : [];
    const got = rollDrops([...job.drops, ...land], this.rng);
    this.game.practise?.(WORK_OF[job.usesTool] ?? 'forager', gone && job.usesTool ? 3 : 1);
    if (o.type === 'trunk' && gone) got[0] = ['firewood', o.yields ?? got[0][1]];
    if (gone && GATHER[o.type].falls) this.topple(o, got);
    if (gone) {
      nature.hit(o, player, 3);
      this.game.world.remove(o);
      this.game.camera.shake(2, 0.2);
    }
    for (const [item, n] of got) {
      this.game.give(item, n, o);
      this.game.quests.took(item, n);
    }
    if (!job.usesTool) this.game.audio?.play('pick', o);
    nature.gain(got, o.x, o.y, player, (item, n) => {
      this.above(`+${n}`, { item });
      this.game.feel?.toBag(item, player.x, player.y - 34);
    });
    this.game.hud.toast(got.map(([item, n]) => `+${n} ${ITEMS[item].name}`).join(', '));
  }

  /** A tree comes down on the side away from the player. Its firewood is in the trunk that lies there. */
  topple(o, got) {
    const { world, player, renderer: { nature } } = this.game;
    const i = got.findIndex(([item]) => item === 'firewood');
    if (i < 0) return;
    this.game.audio?.play('fall', o);
    const side = o.x >= player.x ? 1 : -1;
    const at = [[side * 56, 4], [-side * 56, 4], [side * 40, 26]].map(([x, y]) => ({ x: o.x + x, y: o.y + y })).find((p) => !world.isCliff(p.x, p.y) && !world.gen.isDeepWater(p.x, p.y));
    if (!at) return;
    const [[, yields]] = got.splice(i, 1);
    const trunk = Object.assign(world.place('trunk', at.x, at.y), { yields, flip: at.x < o.x, variant: o.variant % 2 });
    nature.topple(o, at.x < o.x ? -1 : 1, trunk.id);
  }

  /** The hook goes into the water in front of the player. */
  fish() {
    const { world, player, inventory, hud } = this.game;
    const at = [30, 55, 80, 105].map((d) => player.ahead(d)).find((p) => world.gen.isWater(p.x, p.y));
    if (this.inCave || !at) return hud.toast('Stand at the river and face the water');
    return this.begin({
      label: 'Fishing', seconds: 3.4, stamina: 7, x: at.x, y: at.y, pose: 'forage',
      onBeat: () => this.game.renderer.nature.ring(at.x, at.y, 0.7),
      onDone: () => {
        const luck = this.rng();
        if (luck < 0.62) {
          this.game.give('fish', 1, at);
          this.above('+1', { item: 'fish' });
          hud.toast('You caught a fish');
        } else if (luck > 0.95) {
          inventory.take('fishhook', 1);
          hud.toast('The line broke and the hook is gone');
        } else hud.toast('It got away');
        return luck < 0.95;
      },
    });
  }

  /** Dynamite: breaks all rock around the player at once. Returns false if there is none. */
  blast(range) {
    const { world, player, inventory } = this.game;
    const rocks = [];
    world.eachObject(player.x - range, player.y - range, player.x + range, player.y + range, (o, picked) => {
      if (!picked && !o.lift && GATHER[o.type]?.tool === 'pickaxe' && Math.hypot(o.x - player.x, o.y - player.y) < range) rocks.push(o);
    });
    const level = Math.max(1, inventory.toolLevel('pickaxe'));
    for (const o of rocks) this.reap(jobFor(o.type, () => level), o, true);
    if (!rocks.length) return false;
    this.burst(player.x, player.y - 20, '#ffb04a', 26);
    this.animals.scare(player.x, player.y, 900);
    this.game.camera.shake(3, 0.35);
    this.game.progress?.deed('blast');
    if (rocks.length > 1) this.game.hud.toast(`${rocks.length} rocks broken`);
    return true;
  }

  // --- Caves --------------------------------------------------------------------

  travel(o) {
    const { player, world } = this.game;
    const down = o.type === 'caveentrance';
    Object.assign(player, world.freeSpot(o.x, o.y + (down ? CAVE_Y : -CAVE_Y) + 34), { facing: 'front' });
    this.animals.clear();
    this.work = null;
    this.game.snapView();
    this.game.hud.toast(down ? 'It is dark and cold in here' : 'Back in the open air');
  }

  /** What the panel offers at a campfire or a building. */
  optionsFor(o) {
    if (o.pet) {
      const out = [];
      this.game.herd.pets.options(o.pet, (id, icon, label, note, off, run) => out.push({ id, icon, label, note, off: off || '', run }));
      return out;
    }
    return o.type === 'campfire' ? this.fireOptions(o) : structureOptions(this.game, o);
  }

  /** How it stands with the animals of a pen or with a pet: [{icon, share, text, low}] */
  statusFor(o) { return o.pet ? this.game.herd.pets.status(o.pet) : this.game.herd.status(o); }

  // --- Fire ----------------------------------------------------------------------

  /** Everything that can be done at a campfire now: [{id, icon, label, note, off, run}]. `off` says why not. */
  fireOptions(o) {
    const { inventory, player } = this.game;
    const has = (item) => inventory.count(item) > 0;
    const rain = this.rainAt(o);
    const out = [];
    const add = (id, icon, label, note, off, run) => out.push({ id, icon, label, note, off: this.work ? 'Busy' : off, run });

    if (o.state === 'ash') {
      add('rake', 'campfire_ring', 'Rake out the ash', 'Clears the ring for new wood', '', () => rake(o));
      return out;
    }
    if (o.state === 'unlit') {
      const dry = o.fuel <= 0 ? 'Add wood first' : '';
      const board = ['bark', 'plank'].find(has);
      add('drill', 'handdrill', 'Hand drill', `${percent(drillChance(this.misses, rain, has('handdrill')))}. Uses 1 twig on ${board === 'plank' ? 'a plank' : 'bark'}`,
        dry || (!has('twig') ? 'Needs a twig' : !board ? 'Needs bark or a plank' : player.stamina < DRILL.stamina ? 'Too tired' : ''), () => this.drill(o, board));
      const striker = ['pyrite', 'stone'].find(has);
      const tinder = ['drygrass', 'fiber'].find(has);
      add('spark', 'flint', 'Strike sparks', `${percent(sparkChance(striker ?? 'stone', rain))}. Flint on ${striker === 'pyrite' ? 'pyrite' : 'stone'}, into ${tinder === 'fiber' ? 'fiber' : 'dry grass'}`,
        dry || (!has('flint') ? 'Needs flint' : !striker ? 'Needs pyrite or stone' : !tinder ? 'Needs dry grass or fiber' : player.stamina < SPARK.stamina ? 'Too tired' : ''), () => this.strike(o, striker, tinder));
      if (has('torch')) add('torchlight', 'torch', 'Light it with your torch', 'Always works', dry, () => this.lit(o));
    } else {
      if (o.roast.length) {
        const best = o.roast.reduce((a, b) => (b.t > a.t ? b : a));
        const what = roastItem(best);
        add('take', what, `Take ${ITEMS[what].name.toLowerCase()}`, what === 'rawmeat' ? `Done in ${Math.ceil((ROAST.done - best.t) / fireStats(o).cook)}s` : 'Ready', '', () => this.takeRoast(o, best));
      }
      if (has('rawmeat')) add('roast', 'rawmeat', 'Roast raw meat', `${o.roast.length}/${roastPlaces(o)} on the fire`, o.roast.length >= roastPlaces(o) ? 'The fire is full' : '', () => { inventory.take('rawmeat', 1); o.roast.push({ t: 0 }); });
      if (has('unlitTorch')) add('torch', 'torch', 'Light a torch', `Burns ${ITEMS.torch.burns}s in your hand`, '', () => { inventory.take('unlitTorch', 1); this.game.give('torch', 1); });
    }
    if (!o.hearth && this.game.crafting.era >= HEARTH.era) {
      const short = Object.entries(HEARTH.needs).find(([item, n]) => inventory.count(item) < n);
      add('hearth', 'hearth_back', 'Build it into a hearth', 'Takes 8 stones and 4 clay. Room for 6 pieces of meat, and rain never puts it out', short ? `Needs ${short[1]} ${ITEMS[short[0]].name.toLowerCase()}${short[0] === 'stone' ? 's' : ''}` : '', () => {
        for (const [item, n] of Object.entries(HEARTH.needs)) inventory.take(item, n);
        o.hearth = true;
        this.burst(o.x, o.y, '#b9a888', 14);
        this.game.practise?.('builder', 4);
        this.game.hud.toast('A proper hearth to cook on');
      });
    }
    for (const item of Object.keys(FUEL)) {
      if (has(item)) add(`fuel-${item}`, item, `Add ${ITEMS[item].name.toLowerCase()}`, `+${FUEL[item]}s, you have ${inventory.count(item)}`, canFeed(o, item) ? '' : 'It holds no more', () => { if (feed(o, item)) inventory.take(item, 1); });
    }
    return out;
  }

  lit(o) {
    if (!light(o)) return;
    this.burst(o.x, o.y - 14, '#ff9e2c', 14);
    this.game.audio?.play('light', o);
    this.game.hud.toast('The fire is burning!');
  }

  drill(o, board) {
    const { inventory, hud } = this.game;
    this.begin({
      label: 'Drilling', seconds: DRILL.seconds, stamina: DRILL.stamina, x: o.x, y: o.y, pose: 'fire', prop: 'twig',
      onBeat: () => {
        this.burst(o.x, o.y - 10, '#bdb6ab', 2);
        this.game.audio?.play('rub', o);
      },
      onDone: () => {
        if (!inventory.count('twig') || !inventory.count(board) || o.state !== 'unlit') return false;
        inventory.take('twig', 1);
        if (this.rng() < drillChance(this.misses, this.rainAt(o), inventory.count('handdrill') > 0)) {
          inventory.take(board, 1);
          this.misses = 0;
          this.lit(o);
        } else {
          this.misses++;
          this.boardWarm = DRILL.warmFor;
          hud.toast('Only smoke. The board is hotter now, try again soon.');
        }
        return false;
      },
    });
  }

  strike(o, striker, tinder) {
    const { inventory, hud } = this.game;
    this.begin({
      label: 'Striking', seconds: SPARK.seconds, stamina: SPARK.stamina, x: o.x, y: o.y, pose: 'fire', prop: 'flint',
      onBeat: () => {
        this.burst(o.x, o.y - 12, '#ffd75e', 3);
        this.game.audio?.play('spark', o);
      },
      onDone: () => {
        if (![striker, tinder, 'flint'].every((i) => inventory.count(i)) || o.state !== 'unlit') return false;
        this.burst(o.x, o.y - 12, '#fff3a1', 9);
        if (this.rng() < sparkChance(striker, this.rainAt(o))) {
          inventory.take(tinder, 1);
          this.lit(o);
          return false;
        }
        const lost = [];
        if (this.rng() < SPARK.tinderLost) lost.push(tinder);
        if (this.rng() < SPARK.flintLost) lost.push('flint');
        for (const item of lost) inventory.take(item, 1);
        hud.toast(lost.includes('flint') ? 'The flint broke' : lost.length ? 'The tinder scattered' : 'Sparks, but nothing caught');
        return false;
      },
    });
  }

  takeRoast(o, r) {
    o.roast.splice(o.roast.indexOf(r), 1);
    this.game.give(roastItem(r), 1);
    if (roastItem(r) === 'cookedmeat') this.game.quests.note('cook');
    this.feedback.popup(o.x, o.y - 40, '+1', { item: roastItem(r) });
  }

  // --- Hunting ---------------------------------------------------------------------

  /** The held weapon and the animal it would go for, or null. */
  aim() {
    const { inventory, player } = this.game;
    const weapon = ITEMS[inventory.held];
    const range = Math.max(...Object.entries(AIM).map(([way, px]) => (weapon?.[way] ? px : 0)));
    if (!range) return null;
    const animal = this.animals.nearest(player.x, player.y, range);
    if (!animal) return null;
    const close = Math.hypot(animal.x - player.x, animal.y - player.y) < CLOSE;
    return { weapon, animal, close, loaded: !weapon.shoots || inventory.count(weapon.shoots.ammo) > 0 };
  }

  aimLabel() {
    const a = this.aim();
    if (!a) return null;
    if (!a.loaded) return `Out of ${ITEMS[a.weapon.shoots.ammo].name.toLowerCase()}s`.replace('shots', 'shot');
    return `${a.weapon.shoots ? 'Shoot' : a.weapon.thrust && (a.close || !a.weapon.throws) ? 'Strike' : 'Throw'} at ${SPECIES[a.animal.kind].name}`;
  }

  /** Uses the held weapon on an animal, or throws or shoots straight ahead. */
  attack(animal = this.aim()?.animal) {
    const { inventory, player, hud } = this.game;
    const id = inventory.held;
    const { throws, thrust, shoots, stamina } = ITEMS[id];
    if (this.cooldown > 0 || this.work) return;
    if (shoots && !inventory.count(shoots.ammo)) {
      hud.toast(`You have no ${ITEMS[shoots.ammo].name.toLowerCase()}${shoots.ammo === 'shot' ? '' : 's'}`);
      return;
    }
    const cost = (shoots ?? throws)?.stamina ?? stamina;
    if (player.stamina < cost) {
      hud.toast('Too tired. Rest a moment.');
      return;
    }
    this.cooldown = shoots ? 0.7 : 0.35;
    player.stamina -= cost;
    if (animal) player.facing = animal.x < player.x ? 'left' : 'right';
    const near = thrust && ((animal && Math.hypot(animal.x - player.x, animal.y - player.y) < CLOSE) || !throws);
    this.game.audio?.play('throw');
    player.animator.act(shoots ? 'shoot' : near ? strikeWith(id) : 'throw');
    if (near) {
      if (!animal || Math.hypot(animal.x - player.x, animal.y - player.y) > AIM.thrust) return; // a swing at the air
      this.worn(id);
      this.animals.hit(animal, thrust, { onHit: (a, n) => this.struck(a, n), onKill: (a) => this.kill(a) });
      this.burst(animal.x, animal.y - 12, '#b0283f', 6);
      return;
    }
    const at = animal ?? player.ahead(shoots ? AIM.shoots : 260);
    if (!shoots) {
      const used = (inventory.slots[inventory.selected].used ?? 0) + 1;
      inventory.take(id, 1);
      if (inventory.held === id) delete inventory.slots[inventory.selected].used; // the worn one flew
      this.animals.launch(id, player, at, { used });
      return;
    }
    if (shoots.ammo !== 'arrow' || !inventory.count('quiver') || this.rng() > ITEMS.quiver.saves) inventory.take(shoots.ammo, 1);
    this.worn(id);
    const bow = shoots.ammo === 'arrow' ? player.effects.bowDamage : 1;
    this.animals.launch(shoots.ammo, player, at, { damage: shoots.damage * bow, speed: shoots.ammo === 'shot' ? 1100 : 720, range: AIM.shoots + 40 });
    if (shoots.ammo === 'shot') {
      this.burst(player.x + (player.facing === 'left' ? -26 : 26), player.y - 34, '#d8cfc0', 9);
      this.animals.scare(player.x, player.y, 500);
    }
  }

  /** The weapon or shield in the hand has done its work once more. */
  worn(id) {
    const { inventory, hud } = this.game;
    if (inventory.wear(id)) hud.toast(`Your ${ITEMS[id].name.toLowerCase()} broke`, 2.6);
  }

  /** An animal was wounded. */
  struck(a, n) {
    this.feedback.popup(a.x, a.y - SPECIES[a.kind].size - 22, `-${Math.round(n)}`, { color: '#ff8a6a' });
    this.game.camera.shake(1);
    this.game.audio?.play('hit', a);
  }

  /** A number over the player's head, clear of the progress ring. */
  above(text, how) {
    const { player, crafting } = this.game;
    this.feedback.popup(player.x, player.y - (this.work || crafting?.job ? 122 : 86), text, how);
  }

  /** A guard strikes a wolf. */
  guarded(a, damage = 4, who = 'A guard') {
    if (a.hp <= 0) return;
    this.animals.hit(a, damage, { onHit: (b, n) => this.feedback.popup(b.x, b.y - 44, `-${Math.round(n)}`, { color: '#ff8a6a' }), onKill: (b) => this.kill(b, who) });
  }

  /** A hunter of the settlement throws at game. What it leaves goes straight into the stores. */
  shot(a, damage, by, stock) {
    if (a.hp <= 0) return false;
    let fell = false;
    this.animals.hit(a, damage, {
      onHit: (b, n) => this.feedback.popup(b.x, b.y - 40, `-${Math.round(n)}`, { color: '#ff8a6a' }),
      onKill: (b) => {
        fell = true;
        this.burst(b.x, b.y - 12, '#b0283f', 8);
        for (const [item, n] of rollDrops(SPECIES[b.kind].drops, this.rng)) stock.add(item, n);
        this.game.hud.toast(`${by} brought down a ${SPECIES[b.kind].name}. It is in the stores`);
      },
    });
    return fell;
  }

  /** Health the player got back. */
  healed(n) {
    if (n >= 1) this.above(`+${Math.round(n)}`, { color: '#9fe07a' });
  }

  kill(a, who = 'You') {
    if (who === 'You') this.game.quests?.note('hunt');
    this.burst(a.x, a.y - 12, '#b0283f', 8);
    const knife = this.game.inventory.count('flintknife') || this.game.inventory.count('bronzeknife') ? 1 : 0;
    const drops = SPECIES[a.kind].drops;
    const furred = drops.some(([item]) => item === 'pelt') ? landGives(coreOf(this.game.world.gen.biomeAt(a.x, a.y)), 'hunt') : [];
    rollDrops([...drops, ...furred], this.rng).map(([item, n]) => [item, n + (item === 'rawmeat' ? knife : 0)]).forEach(([item, n], i) => {
      const o = this.game.world.place(item, a.x + [0, 24, -22, 4, -6][i], a.y + [0, 7, 9, 16, -8][i], n);
      this.game.renderer.nature.hop(o, a.x, a.y);
    });
    if (who === 'You') this.game.practise?.('hunter', 6);
    this.game.hud.toast(`${who} brought down a ${SPECIES[a.kind].name}`);
  }

  land(item, x, y, used = 0) {
    const { gen } = this.game.world;
    if (gen.isDeepWater(x, y)) this.game.hud.toast(`${ITEMS[item].name} sank in the river`);
    else if (used && used >= (ITEMS[item].uses ?? Infinity)) this.game.hud.toast(`Your ${ITEMS[item].name.toLowerCase()} broke`, 2.6);
    else {
      const o = this.game.world.place(item, x, y);
      if (used && ITEMS[item].uses) o.used = used;
    }
  }

  bite(n, a) {
    const { player, hud } = this.game;
    if (player.dead || player.invincible || this.game.vehicles?.riding) return;
    const { inventory } = this.game;
    const shield = ITEMS[inventory.held]?.guard ? inventory.held : shieldOf(inventory);
    const lost = n * Math.max(0.15, 1 - (player.effects.armor + (ITEMS[shield]?.guard ?? 0)) * 0.1);
    if (shield) this.worn(shield);
    player.cause = `the bite of a ${SPECIES[a.kind].name}`;
    player.health = Math.max(0, player.health - lost);
    this.above(`-${Math.max(1, Math.round(lost))}`, { color: '#ff5a4a' });
    this.game.camera.shake(2, 0.18);
    this.game.audio?.play('hurt');
    this.work = null;
    this.burst(player.x, player.y - 30, '#b0283f', 7);
    hud.hurt();
    if (!player.dead) player.animator.act('hurt');
    const { name, venom } = SPECIES[a.kind];
    if (venom && this.rng() < 0.6) {
      player.sick = Math.max(player.sick, venom);
      hud.toast(`The ${name} poisoned you. Herbs help.`);
    } else hud.toast(`A ${name} bit you`);
  }

  // --- Drawing -----------------------------------------------------------------------

  attach(renderer) {
    renderer.addSource((view, add) => this.animals.addTo(add, renderer.time, renderer.art, view));
    renderer.addSource((view, add) => {
      for (const o of this.game.world.fires) {
        o.roast.forEach((r, i) => add({ footY: o.y + 1 + i * 0.1, x: o.x - 15 + i * 15, sprite: `${roastItem(r)}_ground`, frame: 0, lift: 5 }));
      }
    });
    renderer.addLayer('ground', (r) => this.feedback.drawPuffs(r));
    renderer.addLayer('ground', (r, view) => { // water parts round the legs of what wades
      for (const a of [this.animals.list, this.game.herd?.list ?? []].flat()) {
        if (!a.wading || !inView(a, view)) continue;
        const w = SPECIES[a.kind].shadow * 1.5;
        drawStoneFoam(r, a.x, a.y, w, 8, r.time);
        r.rect(a.x - w * 0.4, a.y + 2, w * 0.8, 1, 'rgba(226,240,234,0.6)');
      }
    });
    renderer.addLayer('top', (r, view) => {
      if (!this.inCave) this.weather.draw(r, view, this.game.world.gen, { frost: this.seasons.frost, hot: this.ground.hot });
      if (this.stormy) this.weather.drawBolt(r, view);
      for (const b of this.bits) r.rect(Math.round(b.x), Math.round(b.y), 2, 2, b.color);
      this.feedback.drawPopups(r);
      if (!this.work && !this.game.crafting?.job) return;
      const { x, y } = this.game.player;
      this.feedback.drawRing(r, x, y - 100, this.progress);
    });
  }
}
