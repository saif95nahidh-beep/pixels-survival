// Puts the settlement into the world: villagers walk, work and gather round the fire, and
// strangers sit at camps of their own. What they are and do follows people.js; this gives
// them a place, a body and something to look at.
import { SPECIES, isThreat } from './animals.js';
import { Animator } from './animator.js';
import { drawBody, flameOf, outlineBody } from './body.js';
import { DAY_SECONDS } from './config.js';
import { isBurning } from './fire.js';
import { recipeName } from './crafting.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { JOBS, LIFE, Settlement, jobName, onWatch, stageOf } from './people.js';
import { practise, skillOf } from './skills.js';
import { bedsOf as bedsIn } from './buildings.js';
import { footprint } from './build.js';
import { Stock } from './stock.js';
import { composeSurvivor } from './survivor.js';
import { dressFor } from './costumes.js';
import { drawEmote, moodOf, signUp } from './emotes.js';
import { bedsOf, nextBed, ripe, tend } from './farm.js';
import { isHome } from './herd.js';
import { mendLoad } from './hauling.js';
import { isLit, keepPlazas } from './plaza.js';

const WALK = 105; // px per second
const TALK = 70; // how near the player must be
const AWAKE = 1700; // px from the player beyond which nobody is moved
const RANGE = 620; // how far workers go
const CAMPS = [[1350, 0.12], [1900, 0.55]]; // strangers: px from the first camp, share of a turn
/** Buildings that people of these roles stand at. */
const PLACES_OF = {
  scholar: ['laboratory', 'printingpress'], smelter: ['smelter', 'blastfurnace', 'smithy'], merchant: ['market', 'tradingpost', 'caravanstop'], engineer: ['workbench', 'anvil', 'forge', 'waterwheel', 'steamengine'],
  steward: ['stonevault', 'barn', 'granary', 'chest', 'ironcrate'], elder: ['plaza', 'campfire', 'longhouse', 'hut', 'leanto'],
};
const WORKPLACES = { forester: ['oak', 'pine', 'log'], miner: ['boulder', 'flintvein'], forager: ['berrybush', 'bush', 'flower', 'fern', 'tallgrass'], builder: ['workbench', 'palisade', 'palisadegate', 'stonewall', 'hut', 'leanto', 'granary'], farmer: ['farmplot', 'growtray', 'greenhouse', 'berrybush', 'bush', 'tallgrass', 'fern'] };
/** What workers are seen to carry home, and look for a store for. */
const HAULS = { farmer: 'wheat', forager: 'blueberry', hunter: 'rawmeat', forester: 'firewood', miner: 'stone' };
const STANDS = new Set(['sentrytower', 'watchtower', 'tower', 'gatehouse', 'gate', 'palisadegate']); // where guards stand at night
const NOON = [12, 13.2]; // hours of the common meal
const [OUT, BACK] = [0.2, 0.76]; // shares of a round of work spent walking out, and when to turn home

/** How large the body of someone this old is. Whole steps, so there are few sets of frames. */
export const sizeAt = (age) => (age >= 17 ? 1 : age >= 13 ? 0.88 : age >= 9 ? 0.76 : age >= 5 ? 0.64 : 0.54);

/** The look with what the years add. */
export function lookAt({ character: { look }, age }) {
  const beard = look.beard || (age >= LIFE.adult + 2 && look.grows) || 0;
  return { ...look, beard, hairColor: age < LIFE.elder ? look.hairColor : age < 68 ? 'grey' : 'white' };
}

export class Villagers {
  constructor(game) {
    this.game = game;
    this.people = new Settlement();
    this.bodies = new Map(); // id -> what is needed to show someone, never saved
    this.art = new Map();
    this.due = 0; // days not yet passed on to the settlement
    this.clock = 0;
  }

  /** For a new or loaded world. saved: what Settlement.toJSON() gave, if anything. */
  reset(saved) {
    this.bodies.clear();
    this.due = 0;
    if (!this.people.load(saved)) this.people.reset();
    for (const p of this.people.people) {
      mendLoad(p);
      if (p.home !== undefined && typeof p.home !== 'string') delete p.home;
      if (p.stamina !== undefined && !(p.stamina >= 0 && p.stamina <= 100)) delete p.stamina;
    }
    if (!this.people.strangers.length && !this.people.gone.length && this.people.members.length < 2) this.makeCamps();
  }

  makeCamps() {
    const { world } = this.game;
    const { camp } = world.gen;
    const turn = (Math.abs(camp.x * 7 + camp.y * 13) % 360) / 360;
    for (const [far, share] of CAMPS) {
      const a = (turn + share) * Math.PI * 2;
      const p = this.clearing(camp.x + Math.cos(a) * far, camp.y + Math.sin(a) * far);
      if (Math.hypot(p.x - camp.x, p.y - camp.y) < far / 2) continue;
      const fire = world.placed.find((o) => o.type === 'campfire' && Math.hypot(o.x - p.x, o.y - p.y) < 60) ?? world.place('campfire', p.x, p.y);
      Object.assign(fire, { state: 'lit', fuel: 200 });
      this.people.stranger({ ...world.freeSpot(p.x + 44, p.y + 14), fire: fire.id });
    }
  }

  /** The most open spot around a point. Its last trees are felled, so the camp can be seen. */
  clearing(x, y) {
    const { world } = this.game;
    const trees = (p) => {
      const out = [];
      world.eachObject(p.x - 120, p.y - 60, p.x + 120, p.y + 190, (o, picked) => !picked && OBJECTS[o.type].tall && out.push(o));
      return out;
    };
    const spots = [...Array(9).keys()].map((i) => world.freeSpot(x + ((i % 3) - 1) * 190, y + (Math.floor(i / 3) - 1) * 190));
    const best = spots.map((p) => [trees(p), p]).sort((a, b) => a[0].length - b[0].length)[0];
    for (const o of best[0]) world.remove(o);
    return best[1];
  }

  // --- The place ------------------------------------------------------------------

  /** Where people live: the first shelter, or the camp. */
  get home() {
    const { world } = this.game;
    return world.placed.find((o) => OBJECTS[o.type].beds) ?? world.gen.camp;
  }

  get beds() {
    return this.game.world.placed.reduce((n, o) => n + bedsIn(o), 0);
  }

  get fire() {
    const { home } = this;
    return this.game.world.fires.map((o) => [Math.hypot(o.x - home.x, o.y - home.y), o]).filter(([d]) => d < 330).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
  }

  /** The plaza of the village while it burns, or null. */
  get plaza() {
    const { home } = this;
    return this.game.world.placed.find((o) => o.type === 'plaza' && o.fuel > 0 && Math.hypot(o.x - home.x, o.y - home.y) < RANGE) ?? null;
  }

  /** Where everyone eats together at noon: the plaza or a bakery, or null. */
  get table() {
    const { home, plaza } = this;
    return plaza ?? this.game.world.placed.find((o) => o.type === 'bakery' && Math.hypot(o.x - home.x, o.y - home.y) < RANGE) ?? null;
  }

  /** Towers and gates to stand watch at. */
  get stands() {
    const { home } = this;
    return this.game.world.placed.filter((o) => STANDS.has(o.type) && Math.hypot(o.x - home.x, o.y - home.y) < RANGE + 200);
  }

  /** What people.js wants to know about the settlement now. */
  get env() {
    const { world, clock, survival, crafting } = this.game;
    const { home, fire } = this;
    const heated = world.placed.some((o) => OBJECTS[o.type].heat && isLit(o) && Math.hypot(o.x - home.x, o.y - home.y) < 330);
    return {
      stock: new Stock(world, home), hour: clock.hour, market: world.placed.some((o) => ['market', 'tradingpost', 'caravanstop'].includes(o.type)), beds: this.beds, warm: heated || (!!fire && isBurning(fire)), era: crafting.era,
      ...this.help(home), hearty: !!this.table, housed: (p) => !this.game.homes || this.game.homes.housed(p),
      cold: Math.min(1, clock.night + survival.weather.rain * 0.6 + survival.seasons.frost * 0.3), stations: new Set(world.stationsNear(home.x, home.y, RANGE)),
    };
  }

  /** What the ages add to the work of the settlement, for people.js. */
  help(home) {
    const { world, progress, herd, survival } = this.game;
    if (!progress) return {};
    const near = (type) => world.placed.some((o) => o.type === type && Math.hypot(o.x - home.x, o.y - home.y) < RANGE);
    const more = progress.has('selection') ? 2 : 0;
    return {
      farm: (stock) => {
        for (const o of world.placed) {
          if (!isHome(o) || Math.hypot(o.x - home.x, o.y - home.y) > RANGE) continue;
          const got = herd.collect(o);
          if (got.length) return got;
          if (herd.inPen(o).length && !(o.feed > 0)) { // hay first, and grass only when nothing grows
            const feed = (survival.seasons.frost > 0.2 ? ['hay', 'drygrass'] : ['hay']).find((item) => stock.take(item, 1));
            if (feed) {
              herd.fodder(o, feed);
              return [];
            }
          }
        }
        return tend(world, home, stock, RANGE, more);
      },
      stoke: (p) => { // a woodcutter back from work looks after the fire
        const { fire } = this;
        if (!fire || !isBurning(fire) || fire.fuel > 160 || !new Stock(world, home).take('firewood', 1)) return;
        fire.fuel += 80;
        if (this.onScreen(p)) survival.feedback.popup(fire.x, fire.y - 40, '+80', { item: 'firewood' });
      },
      rails: near('rail'),
      cheer: herd.pets.cheer(home),
      apprentices: progress.has('apprentices'),
      studies: (near('laboratory') ? 2 : 1) * (progress.has('learning') ? 2 : 1),
      rain: survival.weather.rain,
    };
  }

  // --- Each frame -------------------------------------------------------------------

  update(dt) {
    const { clock, player } = this.game;
    if (!clock.frozen) this.due += dt / DAY_SECONDS;
    this.clock += dt;
    if (this.clock > 0.5) {
      this.clock = 0;
      const { lead } = this.people;
      if (lead) {
        Object.assign(lead, { x: player.x, y: player.y });
        this.dress(lead);
      }
      this.pass(this.due);
      this.due = 0;
      const { cold, warm } = this.env;
      this.freezing = !warm && cold > 0.75;
      this.tendFires();
    }
    const { home } = this;
    const near = Math.hypot(player.x - home.x, player.y - home.y) < AWAKE;
    this.awake = near;
    this.people.people.forEach((p, i) => {
      if (p.id === this.people.leadId) return;
      if (p.member ? near : Math.hypot(player.x - p.x, player.y - p.y) < AWAKE) this.act(p, i, dt);
    });
  }

  /** The player's own body grows up and turns grey too. */
  dress(lead) {
    const key = JSON.stringify([lookAt(lead), sizeAt(lead.age)]);
    if (key === this.dressed) return;
    this.dressed = key;
    this.game.player.setCharacter(lead.character, sizeAt(lead.age), lookAt(lead));
  }

  /** The character screen or a loaded save gave the player a character: is it a new person, or the leader? */
  meet(character) {
    const { people } = this;
    const { player } = this.game;
    const lead = people.lead ?? people.found(character, { x: player.x, y: player.y });
    lead.character = character;
    this.game.hauling?.release(lead);
    // Two people of one name would be hard to tell apart.
    for (const p of people.people) if (p !== lead && p.character.name === character.name) p.character.name = people.freshName(p.sex);
    if (character.look.body !== 'custom') lead.sex = character.look.body;
    this.dressed = '';
    this.dress(lead);
  }

  /** Lets days go by for everyone. from: the hour they start at. */
  pass(days, from = this.game.clock.hour) {
    if (days <= 0) return;
    this.people.years = this.game.progress?.years ?? 0;
    for (const e of this.people.step(days, { ...this.env, hour: from })) this.tell(e);
  }

  /** People feed the fire at home from the stores, and strangers feed their own. */
  tendFires() {
    const { fire, people } = this;
    if (people.members.length > 1) keepPlazas(this.game.world, this.home);
    if (fire && isBurning(fire) && fire.fuel < 45 && people.members.length > 1) {
      const stock = new Stock(this.game.world, this.home);
      if (stock.take('firewood', 1)) fire.fuel += 60;
    }
    for (const p of people.strangers) {
      const own = this.game.world.fires.find((o) => o.id === p.fire);
      if (own) Object.assign(own, { state: 'lit', fuel: 200 });
    }
  }

  /** News from the settlement. */
  tell({ type, person: p, other, got, why, job, recipe }) {
    const { hud, world, survival, player } = this.game;
    const { name } = p.character;
    const spot = (q) => Object.assign(q, world.freeSpot(this.home.x + 60, this.home.y + 60));
    if (type === 'arrived') {
      const a = Math.random() * Math.PI * 2;
      Object.assign(p, world.freeSpot(this.home.x + Math.cos(a) * 640, this.home.y + Math.sin(a) * 640));
    } else if (type === 'born') spot(p);
    else if (type === 'studied') {
      this.game.progress.earn(why);
      if (this.onScreen(p)) survival.feedback.popup(p.x, p.y - 80, `+${why}`, { item: 'ui_research' });
      return;
    }
    else if (type === 'leadDied') {
      if (player.invincible) return;
      player.cause = 'old age';
      player.health = 0;
      return;
    } else if (type === 'brought') {
      if (this.onScreen(p)) got.forEach(([item, n]) => survival.feedback.popup(p.x, p.y - 80, `+${n}`, { item }));
      return;
    }
    else if (type === 'grown' && !p.job && p.gift && JOBS[p.gift] && !(JOBS[p.gift].era > this.game.crafting.era)) p.job = p.gift; // what they learnt at home
    if (type === 'died' || type === 'left') {
      this.bodies.delete(p.id);
      this.game.hauling?.release(p);
      if (type === 'died') this.bury(p);
    }
    const text = {
      arrived: `${name} heard of your camp and wants to stay`, born: `${name} was born!`, walks: `${name} can walk now, and helps to gather`,
      grown: p.job ? `${name} has grown up and works as a ${jobName(p.job, this.game.crafting.era).toLowerCase()}, like the family` : `${name} has grown up. Choose a role in the Family panel.`,
      skilled: `${name} is now ${/^[AE]/.test(why) ? 'an' : 'a'} ${`${why}`.toLowerCase()} ${job && jobName(job, this.game.crafting.era).toLowerCase()}`, built: recipe && `${name} finished: ${recipeName(recipe).toLowerCase()}. Take it from the stores and place it`, elder: `${name} is getting old`, died: `${name} died of old age`,
      left: `${name} was starving and left the settlement`, hungry: `${name} has nothing to eat. Fill the stores.`, cries: `${name} is crying: ${why === 'cold' ? 'too cold' : 'nobody is looking after the baby'}`,
      married: `${name} and ${other?.character.name} got married`, expecting: `${name} is expecting a baby`,
    }[type];
    for (const q of { born: p.parents ?? [], married: [p.id, other?.id], grown: [p.id], expecting: [p.id], built: [p.id] }[type] ?? []) this.cheer(this.people.byId(q));
    if (text) hud.toast(text, 3.5);
    if (['born', 'arrived', 'grown'].includes(type)) this.game.familyPanel?.refresh();
  }

  /** Someone is glad, and shows it. */
  cheer(p) {
    if (!p) return;
    if (p.id === this.people.leadId) return void this.game.player.cheer();
    if (stageOf(p) === 'baby') return;
    const b = this.body(p);
    b.joy = 5;
    if (!b.walking && !b.wading) b.animator.act('celebrate');
  }

  /** How someone feels: {sign, face}, see emotes.js. */
  mood(p) {
    const { player } = this.game;
    if (p.id === this.people.leadId) return moodOf({ hurt: player.health < 30, hungry: player.hunger < 20, cold: player.warmth < 30, joy: player.joy > 0 });
    const b = this.bodies.get(p.id);
    const baby = stageOf(p) === 'baby';
    return moodOf({
      alert: !!b?.alert, hurt: p.health < 35, hungry: p.starving || p.food < 15, cold: baby ? p.warm < 35 : this.freezing && p.member && !!b && !b.asleep,
      joy: b?.joy > 0, asleep: !!b?.asleep, busy: p.member && (!!p.job || !!b?.hammers) && !this.resting,
    });
  }

  bury({ x, y }) {
    const { world } = this.game;
    const p = world.freeSpot(this.home.x - 130 + (x % 60), this.home.y + 30 + (y % 40));
    world.place('grave', p.x, p.y);
  }

  onScreen({ x, y }) {
    const v = this.game.camera.view(40);
    return x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1 + 60;
  }

  body(p) {
    let b = this.bodies.get(p.id);
    if (!b) {
      b = { x: p.x, y: p.y, animator: new Animator(), facing: 'front', goal: null, stuck: 0, still: 0, stroke: 0, lastCycle: p.cycle };
      this.bodies.set(p.id, b);
    }
    return b;
  }

  /** The frames of someone, shared by all who look the same. */
  artOf(p) {
    const outfit = this.outfitOf(p);
    const key = JSON.stringify([lookAt(p), outfit, sizeAt(p.age)]);
    let art = this.art.get(key);
    if (!art) {
      art = composeSurvivor(lookAt(p), outfit, sizeAt(p.age));
      this.art.set(key, art);
      if (this.art.size > 60) this.art.delete(this.art.keys().next().value);
    }
    return art;
  }

  /** People dress for their age and their work. */
  outfitOf(p) {
    return p.member ? dressFor(p, this.game.crafting.era) : p.character.outfit;
  }

  /** Is this a knight? Guards are, in the Middle Ages and the Renaissance. */
  knight(p) {
    const { era } = this.game.crafting;
    return p.job === 'guard' && (era === 4 || era === 5);
  }

  get resting() {
    const { hour } = this.game.clock;
    return hour < 6 || hour >= 19;
  }

  /** Where someone wants to be, and what they do once there. */
  plan(p, i, b) {
    const { home } = this;
    if (!p.member) {
      const fire = this.game.world.fires.find((o) => o.id === p.fire);
      return { x: fire ? fire.x + 44 : p.x, y: fire ? fire.y + 14 : p.y, face: fire && (fire.x < p.x ? 'left' : 'right') };
    }
    const { homes, hauling, clock, raids } = this.game;
    const refuge = homes?.shelterFor(p);
    if (refuge) return { ...homes.door(refuge.home), near: 12, shelter: refuge.home, hurry: refuge.why === 'raid' };
    const around = this.plaza ?? this.fire ?? home;
    const ring = (n, r) => ({ x: around.x + Math.cos(n * 2.4 + 0.6) * r * 1.2, y: around.y + Math.sin(n * 2.4 + 0.6) * r * 0.8 });
    const child = stageOf(p) === 'child';
    const build = this.construction(p, b);
    if (build) return build;
    if (onWatch(p) && !this.game.buildings?.siteOf(p.id)) {
      const { stands } = this;
      const posts = [home, ...stands, ...this.game.world.placed.filter((o) => isHome(o) && Math.hypot(o.x - home.x, o.y - home.y) < RANGE)];
      const wolf = this.game.survival.animals.list.find((a) => isThreat(a) && posts.some((o) => Math.hypot(a.x - o.x, a.y - o.y) < 380));
      if (wolf) return { x: wolf.x, y: wolf.y, act: 'spear', near: p.job === 'archer' ? (stands.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < 110) ? 310 : 230) : 52, wolf };
      if (stands.length && (clock.night > 0.3 || raids?.pack?.length)) { // each has a tower or a gate of their own while there are enough
        const k = this.people.members.filter(onWatch).indexOf(p);
        const o = stands[k % stands.length];
        const side = Math.floor(k / stands.length) % 2 ? -1 : 1;
        return { x: o.x + side * (OBJECTS[o.type].solid + 16), y: o.y + 16, face: side > 0 ? 'right' : 'left' };
      }
      const a = (this.game.clock.hour * 1.2 + i) % (Math.PI * 2);
      return { x: home.x + Math.cos(a) * 210, y: home.y + Math.sin(a) * 160 };
    }
    const { hour } = clock;
    const eats = hour >= NOON[0] && hour < NOON[1] && this.table;
    if (eats && !p.load) {
      if (eats.type === 'plaza') return { ...ring(i, 62 + (i % 3) * 16), face: eats.x < p.x ? 'left' : 'right' };
      return { x: eats.x - 66 + (i % 6) * 26, y: eats.y + OBJECTS[eats.type].solid * 0.55 + 26 + (Math.floor(i / 6) % 3) * 22, face: eats.x < p.x ? 'left' : 'right' };
    }
    const carries = !this.resting && hauling?.plan(p, b);
    if (carries) return carries;
    if (this.resting || (!p.job && !child)) {
      const spot = ring(i, 74 + (i % 3) * 14);
      return { ...spot, face: around.x < p.x ? 'left' : 'right' };
    }
    if (p.cycle < b.lastCycle) b.site = null; // a new round: look for a new place
    b.lastCycle = p.cycle;
    const prey = p.job === 'hunter' && this.prey(p, b);
    if (prey) return { x: prey.x, y: prey.y, act: 'spear', near: 150, prey };
    if (p.cycle > BACK) { // home with the yield, to where it is kept
      if (HAULS[p.job]) b.drop ??= new Stock(this.game.world, home).placeFor(HAULS[p.job]) ?? 'fire';
      const box = b.drop;
      if (!box || box === 'fire' || !this.game.world.placed.includes(box)) return ring(i, 80);
      const side = b.x < box.x ? -1 : 1;
      const r = OBJECTS[box.type].solid;
      return { x: box.x + side * r * 0.7, y: box.y + r * 0.55 + 16, face: side < 0 ? 'right' : 'left', hauls: HAULS[p.job] };
    }
    b.drop = null;
    b.site ??= this.siteFor(p, i);
    const act = child ? 'forage' : { forester: 'chop', miner: 'mine', hunter: 'spear', farmer: 'forage', blacksmith: 'craft', scholar: 'craft', smelter: 'craft', engineer: 'craft', forager: 'forage', builder: 'craft' }[p.job];
    return { ...b.site, act: p.cycle > OUT * 0.5 ? act : null };
  }

  /** Task BUILDING: the free spot beside the site someone is assigned to, or null. */
  construction(p, b) {
    const { buildings, world } = this.game;
    const site = buildings?.siteOf(p.id);
    if (!site || buildings.excuse(p)) {
      b.hammers = b.post = null;
      return null;
    }
    if (b.post?.id !== site.id) {
      const [rx, ry] = footprint(site.type);
      const taken = [...this.bodies.values()].filter((o) => o !== b && o.post?.id === site.id).map((o) => o.post);
      let best = null;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const s = { x: Math.round(site.x + Math.cos(a) * (rx + 20)), y: Math.round(site.y + Math.sin(a) * (ry + 18)) };
        if (world.isBlocked(s.x, s.y) || world.isWater(s.x, s.y) || taken.some((t) => Math.hypot(t.x - s.x, t.y - s.y) < 26)) continue;
        const d = Math.hypot(s.x - b.x, s.y - b.y) + (Math.sin(a) < -0.3 ? 90 : 0) + (Math.abs(Math.cos(a)) < 0.3 ? 40 : 0); // rather where one sees them, from the side
        if (!best || d < best.d) best = { ...s, d };
      }
      const s = best ?? world.freeSpot(site.x + rx + 24, site.y + 8);
      b.post = { id: site.id, x: s.x, y: s.y };
      b.hammers = null;
    }
    return { x: b.post.x, y: b.post.y, tx: site.x, ty: site.y, act: 'craft', site };
  }

  /** Game a hunter goes after: near them and near home. Between two kills they give it a rest. */
  prey(p, b) {
    if (!b || b.fed > 0) return null;
    const { home } = this;
    const fair = (a) => a.hp > 0 && !a.gone && !isThreat(a) && !SPECIES[a.kind].guards && Math.hypot(a.x - home.x, a.y - home.y) < 760;
    if (b.prey && fair(b.prey) && Math.hypot(b.prey.x - b.x, b.prey.y - b.y) < 560) return b.prey;
    b.prey = this.game.survival.animals.list.find((a) => fair(a) && Math.hypot(a.x - b.x, a.y - b.y) < 400) ?? null;
    return b.prey;
  }

  /** A place fit for someone's work, as near home as can be. */
  siteFor(p, i) {
    const { world } = this.game;
    const { home } = this;
    const a = Math.random() * Math.PI * 2;
    const roam = (r) => world.freeSpot(home.x + Math.cos(a) * r, home.y + Math.sin(a) * r * 0.8);
    if (p.job === 'hunter') return roam(420);
    if (stageOf(p) === 'child') return roam(130 + (i % 3) * 30);
    let best = null;
    let bestD = Infinity;
    if (p.job === 'farmer') {
      const beds = bedsOf(world).filter((o) => Math.hypot(o.x - home.x, o.y - home.y) < RANGE);
      const bed = nextBed(beds);
      const pen = Math.random() < 0.3 && this.game.herd.list.length;
      if (bed && !(pen && !ripe(bed))) return { ...world.freeSpot(bed.x + 20, bed.y + 4), tx: bed.x, ty: bed.y };
    }
    const kinds = WORKPLACES[p.job];
    const taken = new Set([...this.bodies.values()].map((b) => b.site?.id));
    const smithy = (o) => PLACES_OF[p.job] ? PLACES_OF[p.job].includes(o.type) : ['kiln', 'smelter', 'forge', 'smithy', 'steamengine', 'windmill', 'bakeoven', 'brewvat', 'loom', 'millstone'].includes(o.type);
    world.eachObject(home.x - RANGE, home.y - RANGE, home.x + RANGE, home.y + RANGE, (o, picked) => {
      if (picked || o.lift || taken.has(o.id) || !(kinds ? kinds.includes(OBJECTS[o.type].like ?? o.type) : smithy(o))) return;
      const d = Math.hypot(o.x - home.x, o.y - home.y) + Math.random() * 120;
      if (d < bestD) [best, bestD] = [o, d];
    });
    if (!best) return ['blacksmith', 'scholar', 'builder', ...Object.keys(PLACES_OF)].includes(p.job) ? { x: home.x + 60, y: home.y + 50 } : roam(260);
    const side = best.x > home.x ? -1 : 1;
    const r = OBJECTS[best.type].solid + 24;
    return { ...world.freeSpot(best.x + side * r, best.y + 6), id: best.id, o: best, tx: best.x, ty: best.y, tall: OBJECTS[best.type].tall };
  }

  act(p, i, dt) {
    if (stageOf(p) === 'baby') return;
    const { world, player } = this.game;
    const b = this.body(p);
    const plan = this.plan(p, i, b);
    if (plan.shelter && !b.inside && !this.onScreen(b) && !this.onScreen(plan)) Object.assign(b, { x: plan.x, y: plan.y }); // nobody sees them walk
    if (b.inside && b.inside === plan.shelter?.id) {
      Object.assign(b, { walking: false, hammers: null, post: null, hauls: null, alert: false, asleep: this.game.homes.bedtime });
      return;
    }
    b.inside = null;
    b.idle = Math.max(0, (b.idle ?? 0) - dt);
    const listening = this.game.familyPanel?.talkingTo === p.id;
    let [dx, dy] = [plan.x - b.x, plan.y - b.y];
    const d = Math.hypot(dx, dy);
    const [x, y] = [b.x, b.y];
    // Start late and stop early, so nobody trembles around a spot.
    b.walking = !listening && d > (b.walking ? plan.near ?? 7 : Math.max(26, plan.near ?? 0));
    if (b.walking) {
      if (b.detour > 0) {
        b.detour -= dt;
        [dx, dy] = [b.turn * dy, -b.turn * dx];
      }
      const pace = WALK * (0.75 + sizeAt(p.age) * 0.25) * (plan.wolf || plan.hurry ? 1.5 : 1) * dt;
      world.move(b, (dx / d) * pace, (dy / d) * pace);
      const moved = Math.hypot(b.x - x, b.y - y);
      b.stuck = moved < pace * 0.4 ? b.stuck + dt : Math.max(0, b.stuck - dt * 0.5);
      if (b.stuck > 0.5 && !(b.detour > 0)) {
        b.turn = Math.random() < 0.5 ? 1 : -1;
        b.detour = 0.9;
      }
      if (b.stuck > 4) { // no way through: be there when nobody looks, or settle for here
        b.stuck = 0;
        if (plan.shelter) Object.assign(b, { x: plan.x, y: plan.y, inside: plan.shelter.id });
        else if (plan.haul) Object.assign(b, { haul: null, idle: 30 });
        else if (!this.onScreen(b) && !this.onScreen(plan)) Object.assign(b, world.freeSpot(plan.x, plan.y));
        else if (plan.site) b.post = Math.hypot(b.x - plan.site.x, b.y - plan.site.y) < OBJECTS[plan.site.type].solid + 60 ? { id: plan.site.id, x: b.x, y: b.y } : (Object.assign(b, world.freeSpot(plan.x, plan.y)), b.post);
        else if (b.site) b.site = { ...b.site, x: b.x, y: b.y };
      }
      if (Math.abs(dx) >= Math.abs(dy) * 0.8) b.facing = dx < 0 ? 'left' : 'right';
      else b.facing = dy < 0 ? 'back' : 'front';
    } else if (listening) b.facing = player.x < b.x ? 'left' : 'right';
    else if (plan.act && plan.tx !== undefined) b.facing = plan.tx < b.x ? 'left' : 'right';
    else if (plan.face) b.facing = plan.face;
    if (!b.walking && !listening && plan.shelter) b.inside = plan.shelter.id;
    else if (!b.walking && !listening && plan.haul) this.game.hauling.arrive(p, b);
    b.hammers = plan.site && !b.walking && !listening ? plan.site.id : null;
    const work = b.walking || listening || !plan.act ? null : this.strokes(p, b, plan, dt);
    if (plan.haul) b.hauls = p.load?.item ?? null;
    else b.hauls = plan.hauls && (b.walking || p.cycle < 0.97) ? plan.hauls : null;
    b.wading = world.isWater(b.x, b.y);
    b.fed = Math.max(0, (b.fed ?? 0) - dt);
    b.joy = Math.max(0, (b.joy ?? 0) - dt);
    b.alert = !!plan.wolf;
    const { hour } = this.game.clock;
    b.asleep = p.member && !onWatch(p) && !b.walking && !listening && !b.wading && !b.joy && (hour < 5.5 || hour >= 21.5);
    Object.assign(p, { x: b.x, y: b.y });
    if (!this.onScreen(b)) return; // nobody sees which foot is forward
    b.animator.mood = this.mood(p).face;
    b.animator.update(dt, { facing: b.facing, moving: b.walking, running: false, moved: Math.min(24, Math.hypot(b.x - x, b.y - y)), rate: 1, work, pose: b.asleep ? 'sleep' : null });
    if (b.animator.landed) this.game.survival.footfall(b, 1);
  }

  /** The rhythm of work: one blow after the other, with chips that fly. */
  strokes(p, b, plan, dt) {
    const { act } = plan;
    const seconds = 0.9;
    b.stroke += dt;
    const beat = b.stroke >= seconds;
    if (beat) b.stroke = 0;
    if (act === 'spear') {
      if (beat && plan.wolf) {
        b.facing = plan.wolf.x < b.x ? 'left' : 'right';
        if (p.job === 'archer') {
          this.game.survival.guarded(plan.wolf, 5 + skillOf(p, 'archer') / 20, 'An archer');
          this.game.audio?.play('throw', p);
        } else this.knight(p) ? this.game.survival.guarded(plan.wolf, 9 + skillOf(p, 'guard') / 25, 'A knight') : this.game.survival.guarded(plan.wolf, 4 + skillOf(p, 'guard') / 25);
        practise(p, p.job, 1);
      }
      if (beat && plan.prey) {
        b.facing = plan.prey.x < b.x ? 'left' : 'right';
        const skill = skillOf(p, 'hunter');
        if (Math.random() < 0.45 + skill / 220 && this.game.survival.shot(plan.prey, 3 + skill / 20, p.character.name, new Stock(this.game.world, this.home))) {
          b.prey = null;
          b.fed = 45; // seconds until the next hunt
          practise(p, 'hunter', 3);
        } else plan.prey.scared = 1.3;
      }
      if (beat) b.animator.act(plan.wolf && p.job !== 'archer' ? 'spear' : 'throw');
      return null;
    }
    if (beat && plan.site && this.onScreen(b)) this.game.civilization.blow(plan.site, b);
    if (beat && (act === 'chop' || act === 'mine')) {
      b.animator.hit();
      if (plan.o && this.onScreen(b)) this.game.renderer.nature.hit(plan.o, b, 0.7);
    }
    return { state: act, t: b.stroke, seconds };
  }

  held(p, b) {
    if (!p.member || stageOf(p) !== 'adult' && stageOf(p) !== 'elder') return null;
    if (b.hammers) return this.game.crafting.era >= 3 ? 'hammer' : 'mallet';
    if (p.job === 'archer') return this.toolOf(p);
    if (p.job === 'guard') return this.resting && b.animator.state !== 'spear' ? (this.game.crafting.era >= 6 ? 'lantern' : 'torch') : this.toolOf(p);
    if (this.resting && this.game.civilization?.lightsWay(p, b)) return this.game.crafting.era >= 6 ? 'lantern' : 'torch';
    if (this.resting || !p.job || b.animator.state === 'throw') return null;
    return this.toolOf(p);
  }

  /** Tools follow the age too. */
  toolOf(p) {
    const { era } = this.game.crafting;
    const { tool, tools } = JOBS[p.job];
    return tools?.findLast(([from]) => era >= from)?.[1] ?? tool;
  }

  // --- For the rest of the game -------------------------------------------------------

  /** Is someone near enough to speak to? */
  within(p, { x, y }) {
    return Math.hypot(p.x - x, p.y - y) < TALK + 20;
  }

  /** The person the player could speak to, or null. */
  nearest(x, y) {
    let best = null;
    let bestD = TALK;
    for (const p of this.people.people) {
      if (p.id === this.people.leadId || this.game.homes?.inside(p)) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) [best, bestD] = [p, d];
    }
    return best;
  }

  /** What wolves keep away from. */
  get fears() {
    return this.people.members.filter((p) => onWatch(p) && p.id !== this.people.leadId).map((p) => ({ x: p.x, y: p.y, r: this.knight(p) || p.job === 'archer' ? 230 : 150 }));
  }

  attach(renderer) {
    const seen = (p, v) => p.x > v.x0 - 60 && p.x < v.x1 + 60 && p.y > v.y0 - 20 && p.y < v.y1 + 90;
    renderer.addSource((view, add) => {
      for (const p of this.people.people) {
        if (p.id === this.people.leadId || !seen(p, view) || this.game.homes?.inside(p)) continue;
        if (stageOf(p) === 'baby') {
          add({ footY: p.y, x: p.x, sprite: `cradle_${p.character.look.skin}`, frame: this.resting && !p.cries ? 1 : 0, shadow: 15, target: { person: p } });
          continue;
        }
        const b = this.body(p);
        const tall = 76 * sizeAt(p.age);
        add({
          footY: p.y, x: p.x, shadow: b.wading ? 0 : b.asleep ? 26 : Math.round(17 * sizeAt(p.age)), target: { person: p },
          box: { x0: p.x - 15, y0: p.y - tall, x1: p.x + 15, y1: p.y + 3 },
          draw: (r) => {
            b.art = this.artOf(p);
            drawBody(r, b, b.hauls ? null : this.held(p, b));
            if (b.hauls) r.sprite(`${b.hauls}_ground`, 0, p.x + (b.facing === 'left' ? -9 : b.facing === 'right' ? 9 : 0), p.y - Math.round(24 * sizeAt(p.age)));
          },
          outline: (r, color, alpha) => outlineBody(r, b, color, alpha),
        });
      }
    });
    renderer.addLayer('top', (r, view) => {
      for (const p of this.people.people) {
        if (p.id === this.people.leadId || !seen(p, view) || !signUp(r.time, p.id) || this.game.homes?.inside(p)) continue;
        const { sign } = this.mood(p);
        const lying = this.bodies.get(p.id)?.asleep;
        if (sign && sign !== 'working') drawEmote(r, sign, p.x - (lying ? 20 : 0), p.y - (stageOf(p) === 'baby' || lying ? 26 : 78 * sizeAt(p.age)), r.time, p.id);
      }
    });
    renderer.addLight((view, add) => {
      for (const p of this.people.members) {
        const b = this.bodies.get(p.id);
        if (b?.inside) continue;
        const lamp = b?.art && this.held(p, b);
        if (lamp !== 'torch' && lamp !== 'lantern') continue;
        const { x, y } = flameOf(b);
        add(x, y + 20, ITEMS[lamp].light, 0.9, lamp);
      }
    });
  }
}
