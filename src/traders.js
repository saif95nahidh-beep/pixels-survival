// Traders on their way from camp to camp. Every few days one walks in, waits half a day beside the
// camp or in front of a trading post, and walks on. What they look like and how they are paid
// follows from the age. What they do is trade.js, the menu is tradePanel.js. No DOM.
import { OBJECTS } from './objects.js';
import { forSale, likedOn, moneyOf, stockFor } from './trade.js';
import { plansFor } from './places.js';
import { hash2 } from './noise.js';

export const VISIT = { first: 1.4, every: 2.6, post: 1.3, stays: 0.55, early: 6.5, late: 17 }; // days, and hours of the day they arrive in
const PACE = 62; // px a second
const START = 760; // px they are first seen at
const FAR = 2400; // px at which nobody watches them walk
const TALK = 78;

/** Who comes in an age: [name, picture, what stands beside them, where]. */
export const LOOKS = [
  [{ name: 'Tribal trader', sprite: 'trader_tribal', with: 'backpack', dx: 34 }, { name: 'Forager', sprite: 'trader_forager', with: 'backpack', dx: 34 }],
  [{ name: 'Forager', sprite: 'trader_forager', with: 'backpack', dx: 34 }, { name: 'Tribal trader', sprite: 'trader_tribal', with: 'backpack', dx: 34 }],
  [{ name: 'Caravan trader', sprite: 'trader_caravan', with: 'donkeycart', dx: 82, walks: true }],
  [{ name: 'Guild merchant', sprite: 'trader_guild', with: 'packdonkey', dx: 66, walks: true }],
  [{ name: 'Royal merchant', sprite: 'trader_king', with: 'marketstall', dx: 84 }],
];
export const lookFor = (era, visit) => {
  const row = LOOKS[Math.min(LOOKS.length - 1, era)];
  return row[visit % row.length];
};

export class Trader {
  constructor(game, rng = Math.random) {
    Object.assign(this, { game, rng });
    this.reset();
  }

  reset(saved) {
    const s = typeof saved === 'object' && saved !== null ? saved : {};
    const num = (v, or) => (Number.isFinite(v) ? v : or);
    this.visit = Math.max(0, Math.floor(num(s.visit, 0)));
    this.next = num(s.next, null); // in days since the world began
    this.state = ['coming', 'here', 'leaving'].includes(s.state) && Number.isFinite(s.x) && Number.isFinite(s.y) ? s.state : 'away';
    Object.assign(this, { x: num(s.x, 0), y: num(s.y, 0), until: num(s.until, 0), era: Math.max(0, Math.min(9, Math.floor(num(s.era, 0)))) });
    this.at = Number.isFinite(s.at?.x) && Number.isFinite(s.at?.y) ? { x: s.at.x, y: s.at.y } : { x: this.x, y: this.y };
    this.sold = {};
    for (const [id, n] of Object.entries(s.sold ?? {})) if (Number.isInteger(n) && n > 0) this.sold[id] = n;
    Object.assign(this, { walked: 0, dir: 1, moving: false, goods: null, joy: 0 });
  }

  toJSON() {
    const { visit, next, state, x, y, until, era, at, sold } = this;
    return { visit, next, state, x: Math.round(x), y: Math.round(y), until, era, at: { x: Math.round(at.x), y: Math.round(at.y) }, sold };
  }

  get day() { const { clock } = this.game; return clock.day + clock.hour / 24; }

  get here() { return this.state === 'here'; }

  get look() { return lookFor(this.state === 'away' ? this.game.crafting.era : this.era, this.visit); }

  get post() { return this.game.world.placed.find((o) => o.type === 'tradingpost') ?? this.game.world.placed.find((o) => o.type === 'caravanstop') ?? null; }

  /** When the next one is due, in words. */
  get news() {
    if (this.state === 'coming') return 'A trader is on the way here';
    if (this.state === 'leaving') return 'The trader has just left';
    const days = (this.next ?? this.day) - this.day;
    return days < 0.4 ? 'One should come today' : days < 1.4 ? 'One should come tomorrow' : `One should come in ${Math.round(days)} days`;
  }

  /** What they brought: made once for each visit. */
  get entries() {
    if (!this.goods || this.goods.visit !== this.visit) {
      const { world, crafting } = this.game;
      this.goods = { visit: this.visit, list: stockFor(world.gen.seed, this.visit, this.era, { plans: plansFor(Math.min(this.era, crafting.era), crafting.plans), more: this.post ? 3 : 0 }) };
    }
    return this.goods.list.map((e) => ({ ...e, left: e.left - (this.sold[e.id] ?? 0) })).filter((e) => e.left > 0 && !(e.kind === 'plan' && this.game.crafting.plans.has(e.plan)));
  }

  get liked() { return likedOn(this.game.world.gen.seed, this.visit, this.era); }

  sell(id, n) { this.sold[id] = (this.sold[id] ?? 0) + n; }

  /** The stall of a market: open every day, with goods of its own. */
  stall(o) {
    const { game } = this;
    const { clock, crafting, world } = game;
    if (o.sold?.day !== clock.day) o.sold = { day: clock.day, n: {} };
    const post = o.type === 'tradingpost';
    const goods = () => (post
      ? stockFor(world.gen.seed + 31, clock.day, crafting.era, { more: 2 }).filter((e) => e.kind === 'item')
      : forSale(world.gen.seed, clock.day, crafting.era).map(({ item, n, price }) => ({ id: `i-${item}`, kind: 'item', item, n, price, left: 2 })));
    return {
      object: o, era: crafting.era, look: post ? { name: 'Trading post', sprite: 'tradingpost' } : { name: 'Market stall', sprite: 'market' }, here: true, liked: likedOn(world.gen.seed + 7, clock.day, crafting.era),
      get x() { return o.x; }, get y() { return o.y; },
      get entries() {
        return goods().map((e) => ({ ...e, left: e.left - (o.sold?.n?.[e.id] ?? 0) })).filter((e) => e.left > 0);
      },
      sell(id, n) { o.sold.n[id] = (o.sold.n[id] ?? 0) + n; },
    };
  }

  // --- Coming and going -------------------------------------------------------------------

  /** Where they will stand: before the trading post, or beside the camp. */
  goal() {
    const { world, villagers } = this.game;
    const { post } = this;
    if (post) return world.freeSpot(post.x - 34, post.y + OBJECTS[post.type].solid * 0.6 + 40);
    const { home } = villagers;
    const hidden = ({ x, y }) => { // behind a tree or a house nobody would see them
      let tall = false;
      world.eachObject(x - 90, y + 4, x + 130, y + 170, (o) => { if (OBJECTS[o.type].tall) tall = true; });
      return tall;
    };
    for (let i = 0; i < 28; i++) {
      const a = hash2(world.gen.seed + 920, this.visit, i) * Math.PI * 2;
      const p = { x: home.x + Math.cos(a) * (170 + i * 6), y: home.y + 40 + Math.sin(a) * (110 + i * 5) };
      const open = [[0, 0], [60, 0], [100, 4], [-30, 0], [40, 30]].every(([dx, dy]) => !world.isBlocked(p.x + dx, p.y + dy) && !world.isWater(p.x + dx, p.y + dy));
      if (open && (i > 19 || !hidden(p))) return p;
    }
    return world.freeSpot(home.x + 150, home.y + 90);
  }

  /** A trader sets out. near: they are here at once, for the QA Sandbox. */
  come(near = false) {
    const { world, crafting, player } = this.game;
    this.visit++;
    Object.assign(this, { state: 'coming', era: crafting.era, sold: {}, goods: null, late: 0 });
    this.at = near ? world.freeSpot(player.x + 92, player.y + 26) : this.goal();
    let from = null;
    for (let i = 0; i < 14 && !from; i++) {
      const a = this.rng() * Math.PI * 2;
      const p = { x: this.at.x + Math.cos(a) * START, y: this.at.y + Math.sin(a) * START };
      if (!world.isBlocked(p.x, p.y) && !world.isWater(p.x, p.y)) from = p;
    }
    Object.assign(this, near || !from ? this.at : from);
    if (near || !from) this.arrive();
    return this;
  }

  arrive() {
    const { hud, audio, player } = this.game;
    Object.assign(this, { state: 'here', ...this.at, until: this.day + VISIT.stays, moving: false, dir: player.x < this.at.x ? -1 : 1 });
    hud?.toast(`A ${this.look.name.toLowerCase()} has come to ${this.post ? (this.post.type === 'tradingpost' ? 'your trading post' : 'your caravan stop') : 'your camp'}. ${moneyOf(this.era) === 'barter' ? 'They swap goods' : 'They take coins and goods'}`, 4);
    audio?.play('coins', this);
  }

  leave() {
    const a = this.rng() * Math.PI * 2;
    Object.assign(this, { state: 'leaving', late: 0, at: { x: this.x + Math.cos(a) * START, y: this.y + Math.sin(a) * START * 0.8 } });
    this.plan();
  }

  /** When the next one comes. */
  plan() {
    const wait = (this.post ? VISIT.post : VISIT.every) * (0.8 + hash2(this.game.world.gen.seed + 921, this.visit, 1) * 0.4);
    this.next = this.day + wait;
  }

  update(dt) {
    const { player, clock, survival } = this.game;
    this.joy = Math.max(0, this.joy - dt);
    if (this.state === 'away') {
      this.next ??= this.day + VISIT.first;
      if (this.post && this.next - this.day > VISIT.post * 1.2) this.next = this.day + VISIT.post;
      const hour = clock.hour;
      if (clock.frozen || this.day < this.next || hour < VISIT.early || hour > VISIT.late || survival.weather.rain > 0.8 || player.dead) return;
      this.come();
      return;
    }
    if (this.state === 'here') {
      if (this.day > this.until && !this.game.tradePanel?.isOpen) this.leave();
      return;
    }
    const d = Math.hypot(this.at.x - this.x, this.at.y - this.y);
    this.late = (this.late ?? 0) + dt;
    const seen = Math.hypot(this.x - player.x, this.y - player.y) < FAR;
    if (d < 6 || !seen || this.late > 45) {
      if (this.state === 'coming') this.arrive();
      else Object.assign(this, { state: 'away', moving: false });
      return;
    }
    const step = PACE * dt;
    const { world } = this.game;
    const [x, y] = [this.x, this.y];
    world.move(this, ((this.at.x - x) / d) * step, ((this.at.y - y) / d) * step);
    const gone = Math.hypot(this.x - x, this.y - y);
    if (gone < step * 0.3) { // round a tree: a step aside, and in the end straight through
      this.side ??= 1;
      world.move(this, (-(this.at.y - y) / d) * step * this.side, ((this.at.x - x) / d) * step * this.side);
      this.stuck = (this.stuck ?? 0) + dt;
      if (this.stuck > 1.6) this.side = -this.side;
      if (this.stuck > 3) Object.assign(this, { x: x + ((this.at.x - x) / d) * 40, y: y + ((this.at.y - y) / d) * 40, stuck: 0 });
    } else this.stuck = 0;
    this.walked += Math.max(gone, step * 0.5);
    this.moving = true;
    if (Math.abs(this.at.x - this.x) > 4) this.dir = this.at.x < this.x ? -1 : 1;
  }

  within({ x, y }) { return this.state === 'here' && Math.hypot(this.x - x, this.y - y) < TALK; }

  addTo(add, view) {
    if (this.state === 'away' || this.x < view.x0 - 140 || this.x > view.x1 + 140 || this.y < view.y0 - 60 || this.y > view.y1 + 110) return;
    const { look, moving } = this;
    const beat = Math.floor(this.walked / 11) % 4;
    const target = this.here ? { trader: this } : undefined;
    if (!moving && moneyOf(this.era) === 'barter') { // their goods lie on a hide before them
      const visit = hash2(this.game.world.gen.seed + 922, this.visit, 1) < 0.5 ? ['flintknife_ground', 'salt_ground', 'pelt_ground'] : ['bonecharm_ground', 'rope_ground', 'flint_ground'];
      add({ footY: this.y + 1, x: this.x, sprite: 'hidemat', frame: 0, lift: -40, flat: true, alpha: 1 });
      visit.forEach((sprite, i) => add({ footY: this.y + 2 + i * 0.01, x: this.x - 19 + i * 19, sprite, frame: 0, lift: -28 - (i % 2) * 5, alpha: 1 }));
    }
    add({ footY: this.y, x: this.x, sprite: look.sprite, frame: 0, flip: this.dir < 0, lift: moving ? [0, 2, 0, 1][beat] : 0, shadow: 17, target, alpha: 1 });
    if (moving && !look.walks) return;
    const side = moving ? -this.dir : 1;
    add({ footY: this.y - 3, x: this.x + side * look.dx, sprite: look.with, frame: 0, flip: moving ? this.dir < 0 : false, lift: moving ? [0, 1, 0, 1][(beat + 1) % 4] : 0, shadow: look.with === 'backpack' ? 10 : look.with === 'packdonkey' ? 24 : 0, target, alpha: 1 });
  }

  attach(renderer) {
    renderer.addSource((view, add) => this.addTo(add, view));
    renderer.addLight?.((view, add) => {
      if (this.here && this.game.clock.night > 0.3) add(this.x + 20, this.y - 26, 120, 0.8, 'torch');
    });
  }
}
