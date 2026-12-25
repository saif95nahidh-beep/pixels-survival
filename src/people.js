// The people of the settlement: who they are, how they age, marry, have children, work and
// eat, and who leads when the leader dies. Plain data and rules. No DOM, no canvas.
//
// A person is {id, character: {name, look, trait, legacy, outfit, ...}, sex, age, span,
// skills: {job: 0..100}, gift, gen (see skills.js), order (what a builder makes), parents: [id, id], partner, member, job, bond, food, health, due, care, warm, cycle, x, y}.
// The player is one of them: the one whose id is `leadId`.
//
// step(days, env) moves everything on. env tells about the place:
//   stock     {count(item), take(item, n), add(item, n), food()}: what lies in the stores
//   hour      time of day at the start      cold      0..1, how cold it is outside
//   beds      sleeping places               warm      does a fire burn at home?
//   era       index in ERAS                 stations  Set of the workshops at home
import { EMPTY_OUTFIT, TRAITS, traitsOf } from './garments.js';
import { rollDrops } from './gather.js';
import { ITEMS } from './items.js';
import { RECIPES } from './recipes.js';
import { handDown, inherit, luckOf, paceOf, practise, skillOf } from './skills.js';
import { changeOf, isCoin, worth } from './trade.js';
import { BODIES, BUILDS, HAIR_COLORS, SKIN_TONES } from './survivor.js';

export const LIFE = {
  yearsPerDay: 2, // a founder of 20 lives for three to four weeks of game days
  child: 2, // years; babies become children
  heir: 12, // may lead from this age
  adult: 18,
  elder: 56,
  fertile: 46, // no more children from this age
  span: [62, 80],
  pregnancy: 1, // days
  cycle: 1 / 8, // days for one round of work: out, work, and back with the yield
  hunger: { baby: 14, child: 28, adult: 42 }, // food points a day
  surplus: 50, // food points a head that count as plenty
  arrival: 0.3, // days of plenty before someone comes
  most: 40,
  bond: 60, // needed to marry
  fond: 30, // from here on someone waits for the player and marries nobody else
};

/** What a round of work brings: [item, amount, chance]. tool is what the worker holds. */
export const JOBS = {
  forester: { name: 'Woodcutter', icon: 'axe', tool: 'axe', tools: [[2, 'bronzeaxe'], [3, 'ironaxe']], text: 'Fells trees for firewood and bark, and feeds the fire at home', drops: [['firewood', 2], ['twig', 2], ['bark', 1, 0.6]] },
  forager: { name: 'Forager', icon: 'blueberry', tool: null, trait: 'forager', text: 'Gathers berries, mushrooms, herbs and fiber', drops: [['redberry', 3], ['blueberry', 2, 0.7], ['mushroom', 1, 0.6], ['herb', 1, 0.5], ['fiber', 2, 0.6], ['drygrass', 2, 0.5]] },
  miner: { name: 'Miner', icon: 'pickaxe', tool: 'pickaxe', tools: [[2, 'bronzepickaxe'], [3, 'ironpickaxe'], [6, 'steelpickaxe']], text: 'Brings stone, flint and ore', drops: [['stone', 3], ['flint', 1, 0.5], ['clay', 1, 0.3]], ores: [[0, 'copperore', 1, 0.4], [1, 'tinore', 1, 0.3], [3, 'ironore', 2, 0.5], [3, 'coal', 2, 0.4]] },
  hunter: { name: 'Hunter', icon: 'flintspear', tool: 'flintspear', tools: [[2, 'bronzespear'], [3, 'ironspear'], [5, 'musket']], trait: 'hunter', text: 'Goes after game near home, and brings meat, pelts and bones', drops: [['rawmeat', 1], ['pelt', 1, 0.5], ['bone', 1, 0.35]] },
  farmer: { name: 'Farmer', icon: 'wheat', tool: null, tools: [[3, 'sickle']], trait: 'forager', text: 'Tends farm plots and pens at home, and gathers when there is nothing to tend', drops: [['redberry', 3], ['blueberry', 1, 0.7], ['mushroom', 1, 0.4], ['fiber', 2, 0.6]] },
  builder: { name: 'Builder', icon: 'workbench', tool: 'mallet', tools: [[3, 'hammer']], text: 'Makes the building you order from the stores, else planks and rope', drops: [] },
  blacksmith: { name: 'Blacksmith', icon: 'hammer', tool: 'hammer', text: 'Turns raw goods in the stores into ingots, bricks and more', drops: [] },
  guard: { name: 'Guard', icon: 'roundshield', tool: 'flintspear', tools: [[2, 'bronzespear'], [3, 'ironspear'], [4, 'longsword'], [6, 'musket']], text: 'Keeps wolves away from people and herds, day and night', drops: [] },
  elder: { name: 'Tribal elder', icon: 'role_elder', tool: null, old: true, text: 'Teaches the children, and brings research points now and then', drops: [] },
  smelter: { name: 'Smelter', icon: 'role_smelter', tool: null, era: 2, text: 'Melts the ore in the stores into bars, twice as fast as a blacksmith', drops: [] },
  merchant: { name: 'Merchant', icon: 'role_caravan', tool: null, era: 2, text: 'Sells what the stores have too much of. A market or a trading post brings better prices', drops: [] },
  engineer: { name: 'Engineer', icon: 'role_engineer', tool: 'hammer', era: 3, text: 'Draws blueprints and makes nails, chains and gears. Builders work half as fast again', drops: [] },
  steward: { name: 'Royal steward', icon: 'role_steward', tool: null, era: 4, text: 'Keeps the books: everyone eats a fifth less from the stores', drops: [] },
  archer: { name: 'Archer', icon: 'role_archer', tool: 'bow', tools: [[4, 'crossbow'], [6, 'musket']], era: 4, text: 'Shoots at wolves from afar, day and night', drops: [] },
  scholar: { name: 'Scholar', icon: 'inkquill', tool: null, era: 5, text: 'Studies, and brings research points', drops: [] },
};
/** What a role is called and looks like from an age on: [age, name, picture]. */
const TITLES = {
  guard: [[0, 'Guard', 'roundshield'], [3, 'Sentry', 'role_guard'], [4, 'Knight', 'role_knight'], [6, 'Guard', 'role_guard']],
  merchant: [[2, 'Caravan merchant', 'role_caravan'], [3, 'Guild trader', 'role_trader'], [4, 'Merchant lord', 'role_lord']],
  hunter: [[2, 'Hunter', 'role_hunter']],
  farmer: [[2, 'Farmer', 'role_farmer']],
  blacksmith: [[3, 'Blacksmith', 'role_blacksmith']],
  elder: [[2, 'Village elder', 'role_elder'], [5, 'Elder', 'role_elder']],
};
const titleAt = (job, era) => TITLES[job]?.findLast(([from]) => era >= from);
export const jobName = (job, era = 0) => titleAt(job, era)?.[1] ?? JOBS[job].name;
export const jobIcon = (job, era = 0) => titleAt(job, era)?.[2] ?? JOBS[job].icon;
/** Those who keep watch at night, too. */
export const onWatch = (p) => p.job === 'guard' || p.job === 'archer';
/** Can this person take up a role in this age? */
export const fitsJob = (p, job, era) => (JOBS[job].era ?? 0) <= era && (!JOBS[job].old || p.age >= LIFE.elder);
const SMELTING = new Set(['smelter', 'blastfurnace']);
const FITTINGS = ['blueprint', 'nails', 'chains', 'gear'];
const SPARE = 24; // of a thing the settlement keeps for itself
const LOT = 5; // sold in one round of work

export const BUILD_ROUND = 3; // seconds of crafting a builder gets done in one round
const CHILD_FINDS = [['twig', 1], ['redberry', 1], ['redberry', 1, 0.5]];
const thingName = (r) => (r.name ?? ITEMS[r.makes].name).toLowerCase();
const MEAT_ROASTED = ITEMS.cookedmeat.food;

const NAMES = {
  female: ['Ayla', 'Brea', 'Cala', 'Dunna', 'Eshe', 'Faya', 'Hesta', 'Isla', 'Juna', 'Kaya', 'Lumi', 'Mira', 'Nara', 'Orla', 'Runa', 'Saru', 'Tala', 'Una', 'Wren', 'Yara'],
  male: ['Aru', 'Borrin', 'Corin', 'Dov', 'Emrik', 'Fenn', 'Garo', 'Hald', 'Iwo', 'Joren', 'Korr', 'Mako', 'Oska', 'Pell', 'Rok', 'Tavi', 'Ulf', 'Vek', 'Yorik', 'Zeb'],
};
const STYLES_FOR = { female: [4, 5, 6, 7, 8, 10], male: [0, 1, 2, 3, 7, 9, 11] };

/** Which recipes the makers among the villagers see to. */
const CRAFTS = {
  blacksmith: (r) => r.cat === 'resources' && !!r.at,
  smelter: (r) => r.cat === 'resources' && SMELTING.has(r.at),
  engineer: (r) => FITTINGS.includes(r.id),
};

export const stageOf = (p) => (p.age < LIFE.child ? 'baby' : p.age < LIFE.adult ? 'child' : p.age < LIFE.elder ? 'adult' : 'elder');
export const isAdult = (p) => p.age >= LIFE.adult;
export const roman = (n) => [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((out, [v, s]) => {
  while (n >= v) { out += s; n -= v; }
  return out;
}, '');
export { traitsOf };

export class Settlement {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.reset();
  }

  reset() {
    this.people = [];
    this.gone = []; // {id, name, age, parents}: those who led or lived here before
    this.nextId = 1;
    this.leadId = null;
    this.generation = 1; // one more each time an heir takes over
    this.plenty = 0; // days in a row with beds and food to spare
    this.years = 0; // everyone lives this much longer, thanks to research
    this.season = 0; // days until people next look for a partner
  }

  // --- Who is who ---------------------------------------------------------------

  get lead() { return this.byId(this.leadId); }

  get members() { return this.people.filter((p) => p.member); }

  get strangers() { return this.people.filter((p) => !p.member); }

  byId(id) { return this.people.find((p) => p.id === id) ?? null; }

  childrenOf(p) { return this.people.filter((c) => c.parents.includes(p.id)); }

  /** Everyone a person descends from, themselves included, up to grandparents. */
  roots(id, depth = 2) {
    const p = this.byId(id) ?? this.gone.find((g) => g.id === id);
    return [id, ...(depth && p ? p.parents.flatMap((q) => this.roots(q, depth - 1)) : [])];
  }

  related(a, b) {
    const mine = new Set(this.roots(a.id));
    return this.roots(b.id).some((id) => mine.has(id));
  }

  /** What someone is to the leader, in a word or two. */
  relation(p) {
    const { lead } = this;
    if (!lead) return 'Settler';
    if (p === lead) return 'You';
    if (!p.member) return 'Stranger';
    if (p.partner === lead.id) return 'Your partner';
    if (p.parents.includes(lead.id)) return 'Your child';
    if (lead.parents.includes(p.id)) return 'Your parent';
    if (p.parents.some((id) => lead.parents.includes(id))) return 'Your sibling';
    return this.related(p, lead) ? 'Your kin' : 'Settler';
  }

  // --- New people ---------------------------------------------------------------

  pick(list) { return list[Math.floor(this.rng() * list.length) % list.length]; }

  freshName(sex) {
    const used = new Set(this.people.map((p) => p.character.name));
    const free = NAMES[sex].filter((n) => !used.has(n));
    return this.pick(free.length ? free : NAMES[sex]);
  }

  add(props) {
    const [lo, hi] = LIFE.span;
    const p = {
      id: this.nextId++, sex: 'female', age: 20, span: lo + this.rng() * (hi - lo), parents: [], partner: null, member: true,
      job: null, bond: 0, food: 80, health: 100, due: null, care: 100, warm: 100, cycle: 0, skills: {}, gift: null, gen: 1, order: null, x: 0, y: 0, ...props,
    };
    this.people.push(p);
    return p;
  }

  /** The player's own survivor. */
  found(character, at) {
    const sex = character.look.body === 'female' ? 'female' : character.look.body === 'male' ? 'male' : this.pick(['female', 'male']);
    const p = this.add({ character, sex, ...at });
    this.leadId = p.id;
    return p;
  }

  /** A grown-up nobody here is related to. */
  stranger(at, member = false) {
    const single = (sex) => this.members.filter((p) => p.sex === sex && !p.partner && isAdult(p)).length;
    const sex = single('female') === single('male') ? this.pick(['female', 'male']) : single('female') < single('male') ? 'female' : 'male';
    const colors = HAIR_COLORS.slice(0, 6).map((c) => c.id);
    const look = {
      body: sex, skin: this.pick(SKIN_TONES).id, hair: this.pick(STYLES_FOR[sex]), hairColor: this.pick(colors),
      beard: sex === 'male' && this.rng() < 0.7 ? 1 + Math.floor(this.rng() * 5) : 0, build: this.pick(BUILDS).id,
    };
    const outfit = { ...EMPTY_OUTFIT, torso: this.pick(['fiberTunic', 'fiberTunic', 'furVest']), legs: this.pick([null, 'hideTrousers']), feet: this.pick([null, 'barkSandals']) };
    const character = { name: this.freshName(sex), look, trait: this.pick(Object.keys(TRAITS)), outfit, made: Object.values(outfit).filter(Boolean) };
    const p = this.add({ character, sex, age: 19 + this.rng() * 13, member, ...at });
    p.gift = this.pick(['forager', 'hunter', 'forester', 'farmer', 'builder', 'guard']); // something they did before
    p.skills = { [p.gift]: 8 + Math.floor(this.rng() * 22) };
    return p;
  }

  /** A baby with something of both parents. */
  bear(mother, other) {
    const sex = this.pick(['female', 'male']);
    const [a, b] = [mother.character, (other ?? mother).character];
    const from = (k) => this.pick([a.look[k], b.look[k]]);
    const hairColor = this.pick([a, b].map((c) => c.look.hairColor).map((c) => (['grey', 'silver', 'white'].includes(c) ? 'darkbrown' : c)));
    const grows = sex === 'male' ? 1 + Math.floor(this.rng() * 5) : 0; // the beard of later years
    const look = { body: sex, skin: from('skin'), hair: this.pick(STYLES_FOR[sex]), hairColor, beard: 0, grows, build: from('build') };
    const outfit = { ...EMPTY_OUTFIT, torso: 'fiberTunic' };
    const trait = this.pick([...traitsOf(a), ...traitsOf(b)]);
    return this.add({
      character: { name: this.freshName(sex), look, trait, outfit, made: ['fiberTunic'] }, sex, age: 0, bond: 50,
      parents: other ? [mother.id, other.id] : [mother.id], ...inherit(...[mother, other].filter(Boolean)), member: true, x: mother.x, y: mother.y,
    });
  }

  // --- Bonds --------------------------------------------------------------------

  /** Why these two cannot marry, or ''. */
  marriageBar(a, b) {
    if (a === b || !isAdult(a) || !isAdult(b)) return 'Only two adults can marry';
    if (a.partner || b.partner) return `${(a.partner ? a : b).character.name} is married`;
    return this.related(a, b) ? 'You are close kin' : '';
  }

  /** Why the leader's proposal would be turned down, or ''. */
  proposalBar(p) {
    return this.marriageBar(this.lead, p) || (!p.member ? 'Invite them to settle first' : p.bond < LIFE.bond ? `Get closer first (${Math.floor(p.bond)} of ${LIFE.bond})` : '');
  }

  marry(a, b) {
    if (this.marriageBar(a, b)) return false;
    a.partner = b.id;
    b.partner = a.id;
    return true;
  }

  /** Which of a couple carries the child. */
  carrier(a, b) {
    return [a, b].find((p) => p.sex === 'female' && p.age < LIFE.fertile) ?? (a.id === this.leadId ? b : a);
  }

  /** Why this couple cannot have a child now, or ''. */
  familyBar(a, b, env) {
    if (!b || a.partner !== b.id) return 'Marry first';
    if (a.due !== null || b.due !== null) return 'A baby is on the way';
    if (this.carrier(a, b).age >= LIFE.fertile) return 'Too old to have children';
    if (this.childrenOf(a).some((c) => stageOf(c) === 'baby')) return 'Your baby is still small';
    if (this.members.length >= LIFE.most) return 'The settlement is full';
    if (env.beds !== undefined && this.bedsWanted >= env.beds) return 'No free bed at home. Build or upgrade a house';
    return this.surplus(env, 1) ? '' : 'Not enough food in the stores';
  }

  expect(a, b, env) {
    if (this.familyBar(a, b, env)) return null;
    const c = this.carrier(a, b);
    c.due = LIFE.pregnancy;
    return c;
  }

  /** Beds for everyone here, and for the babies on their way. */
  get bedsWanted() { return this.members.length + this.members.filter((p) => p.due !== null).length; }

  /** Is there plenty to eat, also for `more` new mouths? */
  surplus({ stock }, more = 0) {
    return stock.food() >= LIFE.surplus * (this.members.length + more);
  }

  /** Why nobody new comes, or ''. */
  arrivalBar(env) {
    if (!env.beds) return 'Build a shelter';
    if (this.members.length >= LIFE.most) return 'The settlement is full';
    if (this.bedsWanted >= env.beds) return 'Every bed is taken. Build another shelter';
    if (!this.surplus(env, 1)) return `Store more food: ${Math.floor(env.stock.food())} of ${LIFE.surplus * (this.members.length + 1)}`;
    return '';
  }

  // --- Time -----------------------------------------------------------------------

  /** Returns what happened: [{type, person, ...}]. */
  step(days, env) {
    const events = [];
    let { hour } = env;
    for (let left = days; left > 1e-9;) {
      const d = Math.min(left, 1 / 48);
      left -= d;
      this.tick(d, { ...env, light: hour >= 6 && hour < 19 }, events);
      hour = (hour + d * 24) % 24;
    }
    return events;
  }

  tick(d, env, events) {
    for (const p of [...this.members]) this.live(p, d, env, events);
    this.plenty = this.arrivalBar(env) ? 0 : this.plenty + d;
    if (this.plenty >= LIFE.arrival) {
      this.plenty = 0;
      events.push({ type: 'arrived', person: this.stranger({}, true) });
    }
    this.season -= d;
    if (this.season <= 0) {
      this.season = 0.25;
      this.court(env, events);
    }
  }

  live(p, d, env, events) {
    const stage = stageOf(p);
    const mine = p.id === this.leadId;
    const neglected = stage === 'baby' && (p.care <= 0 || p.warm <= 0);
    if (!neglected) p.age += d * LIFE.yearsPerDay; // a baby nobody looks after does not grow
    const now = stageOf(p);
    if (now !== stage) events.push({ type: { child: 'walks', adult: 'grown', elder: 'elder' }[now], person: p });
    if (p.age >= p.span + this.years) {
      if (mine) events.push({ type: 'leadDied', person: p });
      else this.leave(p, 'died', events);
      return;
    }
    if (p.due !== null && (p.due -= d) <= 0) {
      p.due = null;
      events.push({ type: 'born', person: this.bear(p, this.byId(p.partner)), mother: p });
    }
    if (mine) return; // hunger and cold of the player are in vitals.js
    this.feed(p, d, env, events);
    if (!this.people.includes(p)) return;
    this.tire(p, d, env);
    if (now === 'baby') this.nurse(p, d, env, events);
    else if (env.light || onWatch(p)) this.work(p, d, env, events);
  }

  feed(p, d, env, events) {
    const stage = stageOf(p);
    p.food = Math.max(0, p.food - (LIFE.hunger[stage] ?? LIFE.hunger.adult) * d * (this.has('steward') ? 0.8 : 1));
    for (let bites = 0; p.food < 60 && bites < 6; bites++) {
      const meal = this.meal(env);
      if (!meal) break;
      env.stock.take(meal.item, 1);
      p.food = Math.min(100, p.food + meal.food * (env.hearty ? 1.1 : 1));
    }
    if (p.food > 0) {
      p.health = Math.min(100, p.health + 60 * d * (env.light !== false || onWatch(p) ? 1 : this.housed(p, env) ? 1.6 : 0.5));
      p.starving = false;
      return;
    }
    if (!p.starving) events.push({ type: 'hungry', person: p });
    p.starving = true;
    p.health -= 60 * d;
    if (p.health > 0) return;
    if (isAdult(p)) this.leave(p, 'left', events);
    else p.health = 1; // children stay, weak and waiting for food
  }

  /** Work makes tired, and a night in a bed of one's own gives the strength back. Those on watch rest in turns. */
  tire(p, d, env) {
    if (onWatch(p)) return;
    const change = env.light ? (p.job ? -100 : 40) : this.housed(p, env) ? 260 : 110;
    p.stamina = Math.max(0, Math.min(100, (p.stamina ?? 100) + change * d));
  }

  housed(p, env) { return env.housed?.(p) ?? true; }

  /** The plainest food in the stores. Raw meat only counts if there is a fire to roast it. */
  meal({ stock, warm }) {
    const all = Object.entries(ITEMS)
      .filter(([id, i]) => i.food && (!i.risky || warm) && stock.count(id))
      .map(([item, i]) => ({ item, food: i.risky ? MEAT_ROASTED : i.food }));
    return all.sort((a, b) => a.food - b.food)[0] ?? null;
  }

  nurse(p, d, env, events) {
    const carer = this.members.some((q) => isAdult(q) && q.id !== this.leadId && !q.job && q.food > 0);
    p.care = Math.max(0, Math.min(100, p.care + (carer ? 500 : -150) * d));
    const chill = env.warm ? -500 : env.cold * (env.housed?.(p) ? 70 : env.beds ? 130 : 320) - (env.cold < 0.2 ? 200 : 0);
    p.warm = Math.max(0, Math.min(100, p.warm - chill * d));
    const cries = p.care < 25 || p.warm < 25;
    if (cries && !p.cries) events.push({ type: 'cries', person: p, why: p.warm < p.care ? 'cold' : 'care' });
    p.cries = cries;
  }

  /** The leader takes the baby in their arms. */
  hold(p) {
    p.care = Math.min(100, p.care + 60);
    p.warm = Math.min(100, p.warm + 35);
    p.bond = Math.min(100, p.bond + 4);
    p.cries = p.care < 25 || p.warm < 25;
  }

  work(p, d, env, events) {
    const child = stageOf(p) === 'child';
    if (!child && !p.job) return;
    p.cycle += (d / LIFE.cycle) * (env.cheer ?? 1) * (env.apprentices && p.job === 'blacksmith' ? 2 : 1) * (p.job === 'smelter' ? 2 : 1) * paceOf(p, p.job) * (p.food > 0 ? 1 : 0.4) * ((p.stamina ?? 100) < 25 && !onWatch(p) ? 0.8 : 1) * (p.age >= LIFE.elder ? 0.7 : 1);
    if (p.cycle < 1) return;
    p.cycle -= 1;
    this.learn(p, child ? this.trade(p) : p.job, child ? 2 : 4, events);
    if (p.job === 'forester') env.stoke?.(p);
    if (p.job === 'scholar') {
      events.push({ type: 'studied', person: p, why: env.studies ?? 1 });
      return;
    }
    if (p.job === 'elder') {
      for (const c of this.members) if (stageOf(c) === 'child' && this.trade(c)) this.learn(c, this.trade(c), 1.5, events);
      if (this.rng() < 0.35) events.push({ type: 'studied', person: p, why: 1 });
      return;
    }
    const got = child ? rollDrops(CHILD_FINDS, this.rng) : CRAFTS[p.job] ? this.smith(env, p.job) : p.job === 'merchant' ? this.sell(env) : p.job === 'builder' ? this.build(p, env, events) : this.yield(p, env);
    for (const [item, n] of got) env.stock.add(item, n);
    if (got.length) events.push({ type: 'brought', person: p, got });
  }

  /** Does anyone here do this? */
  has(job) { return this.people.some((p) => p.member && p.job === job); }

  /** What a merchant would sell next: the thing there is most of, by worth. */
  surplusGoods({ stock }) {
    const all = stock.all ?? Object.fromEntries(Object.keys(ITEMS).map((id) => [id, stock.count(id)]));
    const plenty = stock.food() > LIFE.surplus * (this.members.length + 1);
    return Object.entries(all).filter(([id, n]) => n >= SPARE + LOT && !isCoin(id) && !ITEMS[id].places && id !== 'rot' && (!ITEMS[id].food || plenty))
      .sort((a, b) => (b[1] - SPARE) * worth(b[0]) - (a[1] - SPARE) * worth(a[0]))[0]?.[0] ?? null;
  }

  /** A round of trade. Returns the coins it brought. */
  sell(env) {
    const item = this.surplusGoods(env);
    if (!item) return [];
    env.stock.take(item, LOT);
    return changeOf(Math.max(1, Math.round(worth(item) * LOT * (env.market ? 0.9 : 0.6))), env.era);
  }

  /** What a child learns beside its parents: the work of whoever is best at theirs. */
  trade(p) {
    return p.parents.map((id) => this.byId(id)).filter((q) => q?.job).sort((a, b) => skillOf(b, b.job) - skillOf(a, a.job))[0]?.job ?? p.gift;
  }

  learn(p, job, n, events) {
    const level = practise(p, job, n);
    if (level) events.push({ type: 'skilled', person: p, why: level, job });
  }

  /** What a builder does next: {recipe, short}. short: the first thing the stores lack, or ''. */
  building(p, { stock, era }) {
    const recipe = RECIPES.find((r) => r.id === p.order && r.era <= era) ?? null;
    if (!recipe || p.built > 0) return { recipe, short: '' };
    return { recipe, short: Object.entries(recipe.needs).find(([item, n]) => stock.count(item) < n)?.[0] ?? '' };
  }

  /** A round of building. The materials go in at the start. Returns what comes into the stores. */
  build(p, env, events) {
    const { recipe, short } = this.building(p, env);
    if (recipe && !short) {
      if (!(p.built > 0)) for (const [item, n] of Object.entries(recipe.needs)) env.stock.take(item, n);
      p.built = (p.built ?? 0) + BUILD_ROUND * (this.has('engineer') ? 1.5 : 1);
      if (p.built < recipe.time) return [];
      Object.assign(p, { built: 0, order: null });
      events.push({ type: 'built', person: p, recipe });
      return [[recipe.makes, recipe.amount ?? 1]];
    }
    const spare = { firewood: 6 };
    const next = ['plank', 'rope'].map((id) => RECIPES.find((r) => r.id === id))
      .filter((r) => env.stock.count(r.makes) < 20 && Object.entries(r.needs).every(([item, n]) => env.stock.count(item) >= n + (spare[item] ?? 0)))
      .sort((a, b) => env.stock.count(a.makes) - env.stock.count(b.makes))[0];
    if (!next) return [];
    for (const [item, n] of Object.entries(next.needs)) env.stock.take(item, n);
    return [[next.makes, next.amount ?? 1]];
  }

  /** Gives a builder something else to make, or null. What was begun comes back into the stores. */
  assign(p, id, stock) {
    const old = p.built > 0 && RECIPES.find((r) => r.id === p.order);
    if (old) for (const [item, n] of Object.entries(old.needs)) stock.add(item, n);
    Object.assign(p, { order: p.order === id ? null : id, built: 0 });
  }

  yield(p, { era, farm, rails, stock }) {
    const lucky = (got) => {
      if (got.length && luckOf(p, p.job, this.rng)) got[0] = [got[0][0], got[0][1] + 1];
      return got;
    };
    const done = p.job === 'farmer' && farm?.(stock);
    if (done) return lucky(done);
    const { drops, ores = [], trait } = JOBS[p.job];
    const rows = [...drops, ...ores.filter(([from]) => era >= from).map(([, ...row]) => row)];
    const got = rollDrops(rows, this.rng);
    if (rails && p.job === 'miner' && got.length > 1) got[got.length - 1] = [got.at(-1)[0], got.at(-1)[1] + 1];
    if (got.length && trait && traitsOf(p.character).includes(trait)) got[0] = [got[0][0], got[0][1] + 1];
    return lucky(got);
  }

  /** What a blacksmith would make next: the thing the stores have least of. */
  smithing({ stock, stations, era }, job = 'blacksmith') {
    const spare = { firewood: 6 }; // left for the fires
    return RECIPES
      .filter((r) => CRAFTS[job](r) && (!r.at || stations.has(r.at)) && r.at !== 'fire' && r.era <= era && stock.count(r.makes) < 20
        && Object.entries(r.needs).every(([item, n]) => stock.count(item) >= n + (spare[item] ?? 0)))
      .sort((a, b) => stock.count(a.makes) - stock.count(b.makes))[0] ?? null;
  }

  smith(env, job) {
    const r = this.smithing(env, job);
    if (!r) return [];
    for (const [item, n] of Object.entries(r.needs)) env.stock.take(item, n);
    return [[r.makes, r.amount ?? 1]];
  }

  /** What stands in the way of someone's work, or ''. */
  workBar(p, env) {
    if (p.job === 'scholar') return env.stations.has('printingpress') || env.stations.has('laboratory') ? '' : 'Learns faster beside a laboratory';
    if (p.job === 'builder') {
      const { recipe, short } = this.building(p, env);
      return short ? `Waits for more ${ITEMS[short].name.toLowerCase()} in the stores` : recipe ? `Makes ${thingName(recipe)}, ${Math.round(((p.built ?? 0) / recipe.time) * 100)}% done` : '';
    }
    if (p.job === 'merchant') return this.surplusGoods(env) ? env.market ? '' : 'Sells far away, for less. A market or a trading post would help' : `Nothing to spare: sells what there are more than ${SPARE + LOT - 1} of`;
    if (p.job === 'smelter') return !env.stations.has('smelter') && !env.stations.has('blastfurnace') ? 'Needs a smelter' : this.smithing(env, 'smelter') ? '' : 'No ore and coal in the stores';
    if (p.job === 'engineer') return this.smithing(env, 'engineer') ? '' : 'Needs bark and coal for blueprints, or iron and a forge for fittings';
    if (p.job !== 'blacksmith') return '';
    if (![...env.stations].some((s) => s !== 'fire')) return 'Needs a kiln, smelter or forge';
    return this.smithing(env) ? '' : 'Nothing in the stores to work with';
  }

  /** The others find partners and have children on their own. */
  court(env, events) {
    const free = this.members.filter((p) => p.id !== this.leadId && isAdult(p) && p.age < 50 && !p.partner);
    for (const a of free) {
      const b = free.find((q) => q.sex !== a.sex && !q.partner && q.bond < LIFE.fond && a.bond < LIFE.fond && !this.marriageBar(a, q));
      if (a.partner || !b || this.rng() > 0.2) continue;
      this.marry(a, b);
      events.push({ type: 'married', person: a, other: b });
    }
    for (const a of this.members) {
      const b = this.byId(a.partner);
      if (!b || a.id > b.id || a.id === this.leadId || b.id === this.leadId || this.rng() > 0.12) continue;
      const waiting = this.members.filter((p) => p.due !== null).length;
      if (this.members.length + waiting >= env.beds || this.childrenOf(a).length >= 3) continue;
      const carrier = this.expect(a, b, env);
      if (carrier) events.push({ type: 'expecting', person: carrier });
    }
  }

  /** Someone dies or goes away. */
  leave(p, type, events) {
    this.people = this.people.filter((q) => q !== p);
    this.gone.push({ id: p.id, name: p.character.name, age: Math.floor(p.age), parents: p.parents });
    for (const q of this.people) if (q.partner === p.id) q.partner = null;
    events?.push({ type, person: p });
  }

  // --- Heirs ------------------------------------------------------------------------

  /** Who can lead next, best first: [{person, relation, ok, why}]. */
  heirs() {
    const { lead } = this;
    if (!lead) return [];
    const rank = (p) => ['Your child', 'Your kin', 'Your sibling', 'Your partner', 'Your parent', 'Settler'].indexOf(this.relation(p));
    const list = this.members.filter((p) => p !== lead).map((person) => ({
      person, relation: this.relation(person), ok: person.age >= LIFE.heir, why: person.age >= LIFE.heir ? '' : 'Too young to lead',
    })).sort((a, b) => b.ok - a.ok || rank(a.person) - rank(b.person) || b.person.age - a.person.age);
    // With nobody else left, the oldest child has to grow up fast.
    if (list.length && !list[0].ok) Object.assign(list[0], { ok: true, why: 'Has to grow up fast' });
    return list;
  }

  /** Hands the settlement on. The new leader keeps the traits of the old one. Returns the heir. */
  succeed(id) {
    const old = this.lead;
    const heir = this.heirs().find((h) => h.person.id === id && h.ok)?.person;
    if (!heir) return null;
    handDown(old, heir);
    heir.character = { ...heir.character, legacy: traitsOf({ legacy: [...(heir.character.legacy ?? []), ...traitsOf(old.character)] }).filter((t) => t !== heir.character.trait) };
    heir.age = Math.max(heir.age, LIFE.heir);
    Object.assign(heir, { job: null, order: null, built: 0 });
    this.leave(old, 'died');
    this.leadId = heir.id;
    this.generation++;
    for (const p of this.people) if (p !== heir) p.bond = Math.max(p.bond, p.parents.includes(heir.id) || p.partner === heir.id ? 70 : 20);
    return heir;
  }

  // --- Saving -----------------------------------------------------------------------

  toJSON() {
    const { people, gone, nextId, leadId, generation, plenty } = this;
    return { people, gone, nextId, leadId, generation, plenty };
  }

  load(s) {
    this.reset();
    if (!Array.isArray(s?.people)) return false;
    this.people = s.people.filter((p) => p?.character?.look && BODIES[p.character.look.body]);
    this.gone = s.gone ?? [];
    this.nextId = s.nextId ?? 1 + Math.max(0, ...this.people.map((p) => p.id));
    this.leadId = s.leadId ?? null;
    this.generation = s.generation ?? 1;
    this.plenty = s.plenty ?? 0;
    return !!this.lead;
  }
}
