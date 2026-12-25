// Pets: a dog that guards, a cat that hunts pests, an owl that scouts. How loyal they are, what they
// are told to do, and how they go about it. They live in Herd.list, without a pen. No DOM.
import { SPECIES, isThreat } from './animals.js';
import { ITEMS } from './items.js';
import { KINDS } from './places.js';

/**
 *   eats    what they are fed        third   the command only this kind knows: {label, note}
 *   near    px they keep from their friend     pace    px a second at most
 */
export const PETS = {
  dog: { name: 'dog', eats: ['meattreat', 'rawmeat', 'cookedmeat', 'smokedmeat', 'bone'], near: 84, pace: 250, sound: 'bark', third: { label: 'Guard here', note: 'Barks at beasts and fights them, all round this place' } },
  cat: { name: 'cat', eats: ['meattreat', 'fish', 'rawmeat', 'cookedmeat', 'milk'], near: 70, pace: 225, sound: 'meow', third: { label: 'Hunt pests here', note: 'Keeps crows, hares and mice off the fields and stores around' } },
  owl: { name: 'owl', eats: ['meattreat', 'rawmeat', 'fish'], near: 96, pace: 260, sound: 'hoot', third: { label: 'Scout the land', note: 'Flies out and shows smoke and hidden places on your small map' } },
};
export const isPet = (a) => !!PETS[a.kind];
export const LOYAL = {
  start: 0.6, meal: 0.25, treat: 0.4, stroke: 0.06, // gained
  fades: 0.12, // a day, half with a collar
  low: 0.25, // below this a pet does what it likes
  most: 6, // pets at once
};
const BITE = { every: 1.1, plain: 2, collar: 3, spiked: 5 };
const ALARM = 520; // px at which a dog hears a beast
const FIGHT = 330; // px it goes for one
const POST = 380; // px around its post that it looks after
const MOUSER = 380; // px around a cat that pests keep away from
const FLIGHT = 7; // seconds a scouting flight takes
const SCOUT = { reach: 9000, spots: 3, shown: 50, rest: 90 };

export class Pets {
  constructor(herd) { this.herd = herd; }

  get game() { return this.herd.game; }

  get list() { return this.herd.list.filter(isPet); }

  /** Fresh from a save or just tamed: every pet has these. */
  static ready(a) {
    a.loyal = Number.isFinite(a.loyal) ? Math.max(0, Math.min(1, a.loyal)) : LOYAL.start;
    a.order = ['follow', 'stay', 'guard'].includes(a.order) ? a.order : 'follow';
    a.collar = ITEMS[a.collar]?.collar >= 0 ? a.collar : null;
    a.post = Number.isFinite(a.post?.x) && Number.isFinite(a.post?.y) ? { x: a.post.x, y: a.post.y } : null;
    return a;
  }

  static save({ loyal, order, collar, post }) {
    return { loyal: Math.round(loyal * 1000) / 1000, order, collar: collar ?? undefined, post: post ? { x: Math.round(post.x), y: Math.round(post.y) } : undefined };
  }

  obeys(a) { return a.loyal >= LOYAL.low; }

  /** Days go by. */
  pass(days) {
    for (const a of this.list) {
      a.loyal = Math.max(0, a.loyal - days * LOYAL.fades * (a.collar ? 0.5 : 1));
      if (a.loyal < LOYAL.low && !a.told) {
        a.told = true;
        this.game.hud?.toast(`Your ${PETS[a.kind].name} feels forgotten and no longer listens. Feed it or stroke it`, 3.4);
      } else if (a.loyal > 0.4) a.told = false;
    }
  }

  // --- What the player does with them ------------------------------------------------

  /** Why a pet cannot be told this now, or ''. */
  bar(a, order) {
    if (!this.obeys(a)) return 'It does not listen. Win its trust back first';
    if (order === 'guard' && a.kind === 'owl') {
      if (a.trip > 0) return 'It is on its way';
      if (a.rest > 0) return `It rests its wings, ${Math.ceil(a.rest)}s`;
      if (this.game.survival.inCave) return 'Not from inside a cave';
    }
    return '';
  }

  order(a, order) {
    if (this.bar(a, order)) return false;
    const { player, audio } = this.game;
    audio?.play(PETS[a.kind].sound, a);
    if (order === 'guard' && a.kind === 'owl') {
      a.trip = FLIGHT;
      a.away = this.game.survival.rng?.() * Math.PI * 2 || 0;
      const [site] = this.spots();
      if (site) a.away = Math.atan2(site.y - player.y, site.x - player.x);
      return true;
    }
    a.order = order;
    a.post = order === 'follow' ? null : { x: a.x, y: a.y };
    return true;
  }

  stroke(a) {
    if (a.stroked > 0) return false;
    a.stroked = 40;
    this.gain(a, LOYAL.stroke);
    return true;
  }

  gain(a, n) {
    a.loyal = Math.min(1, a.loyal + n);
    const { survival, audio } = this.game;
    survival.feedback.popup(a.x, a.y - 34, `+${Math.round(n * 100)}`, { item: 'ui_heart', color: '#ff9a9a' });
    audio?.play(PETS[a.kind].sound, a);
    a.joy = 4;
  }

  meal(a) { return PETS[a.kind].eats.find((i) => this.game.inventory.count(i)); }

  feed(a) {
    const item = this.meal(a);
    if (!item || !this.game.inventory.take(item, 1)) return false;
    this.gain(a, item === 'meattreat' ? LOYAL.treat : LOYAL.meal);
    return true;
  }

  /** The whistle: everyone comes. */
  call() {
    const { player, world, audio, hud } = this.game;
    audio?.play('whistle');
    const all = this.list;
    if (!all.length) return hud.toast('No pet hears you. Tame a wolf, a cat or an owl');
    let n = 0;
    for (const a of all) {
      if (!this.obeys(a)) continue;
      Object.assign(a, { order: 'follow', post: null, trip: 0 });
      if (Math.hypot(a.x - player.x, a.y - player.y) > 700) Object.assign(a, world.freeSpot(player.x + 60 + n * 20, player.y + 30));
      n++;
    }
    return hud.toast(n < all.length ? `${n} of ${all.length} come. The others do not listen` : n > 1 ? `All ${n} come running` : `Your ${PETS[all[0].kind].name} comes running`, 2.6);
  }

  /** What the panel of a pet offers. */
  options(a, add) {
    const { hud } = this.game;
    const p = PETS[a.kind];
    const food = this.meal(a);
    const here = (order) => (a.order === order ? 'It does this now' : '');
    const tell = (id, icon, label, note, text) => add(id, icon, label, note, (a.kind !== 'owl' || id !== 'guard') && here(id) || this.bar(a, id), () => this.order(a, id) && hud.toast(text));
    tell('follow', 'barkSandals', 'Follow me', 'Stays at your side', `The ${p.name} follows you`);
    tell('stay', 'ui_night', 'Stay here', a.kind === 'cat' ? 'Lies down. Food in stores near it keeps longer' : 'Waits right here', `The ${p.name} stays here`);
    tell('guard', { dog: 'roundshield', cat: 'crow', owl: 'spyglass' }[a.kind], p.third.label, p.third.note, { dog: 'The dog guards this place', cat: 'The cat is on the hunt', owl: 'The owl flies out' }[a.kind]);
    add('feed', food ?? p.eats[0], food ? `Give it ${ITEMS[food].name.toLowerCase()}` : 'Feed it', `+${Math.round((food === 'meattreat' ? LOYAL.treat : LOYAL.meal) * 100)} loyalty`, !food ? `Eats ${p.eats.slice(0, 3).map((i) => ITEMS[i].name.toLowerCase()).join(', ')}` : a.loyal > 0.98 ? 'It is full and happy' : '', () => this.feed(a));
    add('stroke', 'ui_heart', 'Stroke it', 'A little more loyalty', a.stroked > 0 ? 'It had enough of that for now' : '', () => this.stroke(a));
    for (const id of ['collar', 'spikedcollar']) {
      const n = this.game.inventory.count(id);
      if (a.collar === id || !n || (id === 'spikedcollar' && a.kind !== 'dog')) continue;
      add(id, id, `Put on the ${ITEMS[id].name.toLowerCase()}`, id === 'collar' ? 'Its loyalty fades half as fast' : 'Fades half as slowly, and it bites much harder', '', () => {
        this.game.inventory.take(id, 1);
        if (a.collar) this.game.give(a.collar, 1);
        a.collar = id;
      });
    }
    if (a.collar) add('uncollar', a.collar, 'Take the collar off', 'Back into your bag', '', () => {
      this.game.give(a.collar, 1);
      a.collar = null;
    });
  }

  /** How it is, for the chips above the options: [{icon, share, text, low}] */
  status(a) {
    const doing = !this.obeys(a) ? 'Does what it likes' : a.trip > 0 ? 'Scouting' : { follow: 'Follows you', stay: 'Stays', guard: a.kind === 'cat' ? 'Hunts pests' : 'On guard' }[a.order];
    return [
      { icon: 'ui_heart', share: a.loyal, text: `Loyalty ${Math.round(a.loyal * 100)}%`, low: !this.obeys(a) },
      { icon: { follow: 'barkSandals', stay: 'ui_night', guard: 'roundshield' }[a.order], text: doing },
      ...(a.collar ? [{ icon: a.collar, text: 'Collar' }] : []),
    ];
  }

  // --- What they are good for --------------------------------------------------------

  /** Does a cat keep small thieves away from here? */
  mouser(x, y) {
    return this.list.some((a) => a.kind === 'cat' && this.obeys(a) && Math.hypot(a.x - x, a.y - y) < (a.order === 'guard' ? MOUSER : MOUSER * 0.7));
  }

  /** How much livelier people work with a cat around their home. */
  cheer(home) { return this.mouser(home.x, home.y) ? 1.08 : 1; }

  /** Places and smoke nobody has found yet, nearest first. */
  spots() {
    const { player, places, villagers } = this.game;
    const out = (places?.around(player.x, player.y, SCOUT.reach) ?? []).filter((p) => p.state !== 'found').map(({ x, y, kind }) => ({ x, y, glyph: KINDS[kind].glyph, name: KINDS[kind].name }));
    for (const p of villagers?.people?.strangers ?? []) if (!p.stranded) out.push({ x: p.x, y: p.y, glyph: 'people', name: 'Smoke' });
    return out.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y)).slice(0, SCOUT.spots);
  }

  /** The owl is back and tells what it saw. */
  report(a) {
    const { minimap, map, hud, audio, progress } = this.game;
    const spots = this.spots();
    a.rest = SCOUT.rest;
    audio?.play('hoot', a);
    a.joy = 3;
    if (!spots.length) return hud.toast('Your owl found nothing new around here');
    minimap?.spy(spots, SCOUT.shown);
    map?.reveal(spots[0].x, spots[0].y, 1);
    progress?.deed('scouted');
    return hud.toast(`Your owl saw ${spots.length > 1 ? `${spots.length} places` : 'a place'}: ${[...new Set(spots.map((s) => s.name.toLowerCase()))].join(', ')}. Look at the small map`, 4);
  }

  // --- Each frame -----------------------------------------------------------------------

  update(a, dt) {
    for (const k of ['stroked', 'rest', 'joy', 'quiet', 'lunge']) if (a[k] > 0) a[k] -= dt;
    a.alert = Math.max(0, (a.alert ?? 0) - dt);
    a.bite = Math.max(0, (a.bite ?? 0) - dt);
    if (a.trip > 0) return this.fly(a, dt);
    const { player } = this.game;
    const centre = a.order === 'follow' || !a.post ? player : a.post;
    const [raider] = this.game.raids?.pack ?? []; // a pack is at home: that is where dogs are needed
    if (a.kind === 'dog' && this.obeys(a) && this.fight(a, dt, raider?.raid && a.order !== 'stay' ? raider.raid : centre)) return undefined;
    if (a.kind === 'cat' && a.order === 'guard' && this.obeys(a) && this.mouse(a, dt)) return undefined;
    if (!this.obeys(a)) return this.stray(a, dt);
    if (a.order === 'follow') return this.follow(a, dt);
    const d = Math.hypot(centre.x - a.x, centre.y - a.y);
    a.asleep = a.order === 'stay' && a.kind !== 'owl' && this.game.clock.night > 0.7 && d < 12;
    if (d > 10) return this.go(a, centre, Math.min(PETS[a.kind].pace * 0.7, 50 + d), dt);
    return this.rest(a);
  }

  rest(a) {
    a.vx = a.vy = 0;
    a.running = false;
  }

  /** One step towards a point. Owls fly over everything. Returns how far it got. */
  go(a, to, pace, dt) {
    const d = Math.hypot(to.x - a.x, to.y - a.y) || 1;
    const [x, y] = [a.x, a.y];
    const [dx, dy] = [((to.x - x) / d) * Math.min(d, pace * dt), ((to.y - y) / d) * Math.min(d, pace * dt)];
    a.asleep = false;
    if (a.kind === 'owl') Object.assign(a, { x: x + dx, y: y + dy });
    else this.game.world.move(a, dx, dy);
    a.vx = (a.x - x) / dt;
    a.vy = (a.y - y) / dt;
    const gone = Math.hypot(a.x - x, a.y - y);
    a.walked += gone;
    if (Math.abs(a.vx) > 4) a.dir = Math.sign(a.vx);
    a.lost = gone < pace * dt * 0.25 && d > 20 ? (a.lost ?? 0) + dt : 0;
    return gone;
  }

  follow(a, dt) {
    const { player, world } = this.game;
    // Each has its own place around its friend, so they do not all sit in one spot.
    const nth = this.list.indexOf(a);
    const at = { x: player.x + [-46, 46, 0, -70, 70, 24][nth % 6], y: player.y + [10, 14, 40, 34, 38, -34][nth % 6] };
    const d = Math.hypot(player.x - a.x, player.y - a.y);
    a.asleep = false;
    if (d > 900 || a.lost > 3) return Object.assign(a, world.freeSpot(player.x + 40, player.y + 20), { lost: 0, vx: 0, vy: 0 });
    const { near, pace } = PETS[a.kind];
    const off = Math.hypot(at.x - a.x, at.y - a.y);
    if (off < 10 || (!a.running && d <= near)) return this.rest(a);
    a.running = true;
    if (a.lost > 0.6 && d < near * 1.4) return this.rest(a);
    this.go(a, at, Math.min(pace, 60 + off * 1.2), dt);
    return undefined;
  }

  /** One that does not listen walks about on its own, not too far from home. */
  stray(a, dt) {
    const { world, player } = this.game;
    a.post ??= { x: a.x, y: a.y };
    if (Math.hypot(player.x - a.x, player.y - a.y) > 1500) return this.rest(a);
    a.wait -= dt;
    if (a.wait <= 0 || a.lost > 1) {
      a.wait = 3 + this.herd.rng() * 5;
      a.lost = 0;
      Object.assign(a, { tx: a.post.x + (this.herd.rng() - 0.5) * 220, ty: a.post.y + (this.herd.rng() - 0.5) * 150 });
      if (world.isWater(a.tx, a.ty)) Object.assign(a, { tx: a.x, ty: a.y });
    }
    if (Math.hypot(a.tx - a.x, a.ty - a.y) < 6) return this.rest(a);
    return this.go(a, { x: a.tx, y: a.ty }, SPECIES[a.kind].walk, dt);
  }

  /** The dog: it hears beasts first, then goes for them. True while it is at it. */
  fight(a, dt, centre) {
    a.fights = false; // beasts keep their distance from a dog, until it comes for them
    const { survival, hud, audio } = this.game;
    let foe = null;
    let best = ALARM;
    for (const w of survival.animals.list) {
      if (!isThreat(w) || w.trust || w.hp <= 0) continue;
      const d = Math.hypot(w.x - centre.x, w.y - centre.y);
      if (d < best) [foe, best] = [w, d];
    }
    if (!foe) return false;
    if (!(a.quiet > 0)) {
      a.quiet = 24;
      a.alert = 2;
      audio?.play('bark', a);
      hud.toast(`Your dog barks! A ${SPECIES[foe.kind].name} is near`, 2.6);
    }
    const reach = a.order === 'follow' ? FIGHT : POST;
    if (best > reach || a.order === 'stay') {
      a.dir = foe.x < a.x ? -1 : 1;
      return false;
    }
    a.fights = true;
    const d = Math.hypot(foe.x - a.x, foe.y - a.y);
    if (d > 30) this.go(a, foe, PETS.dog.pace, dt);
    else this.rest(a);
    if (d < 44 && !a.bite) {
      Object.assign(a, { bite: BITE.every, lunge: 0.45, dir: foe.x < a.x ? -1 : 1 });
      survival.guarded(foe, a.collar === 'spikedcollar' ? BITE.spiked : a.collar ? BITE.collar : BITE.plain, 'Your dog');
      if (foe.hp > 0) foe.scared = Math.max(foe.scared ?? 0, 2);
      else a.loyal = Math.min(1, a.loyal + 0.03);
    }
    return true;
  }

  /** The cat goes for crows and hares in the fields. */
  mouse(a, dt) {
    const prey = this.game.pests?.list.find((p) => !p.leaves && p.z < 40 && Math.hypot(p.x - a.post.x, p.y - a.post.y) < MOUSER);
    if (!prey) return false;
    this.go(a, prey, PETS.cat.pace, dt);
    return true;
  }

  /** Out and back again. The first half away from the player, the second home. */
  fly(a, dt) {
    const { player } = this.game;
    a.trip -= dt;
    a.lost = 0;
    const out = a.trip > FLIGHT / 2;
    const to = out ? { x: a.x + Math.cos(a.away) * 200, y: a.y + Math.sin(a.away) * 200 } : player;
    if (Math.hypot(to.x - a.x, to.y - a.y) > 50) this.go(a, to, 300, dt);
    else a.trip = Math.min(a.trip, 0.01);
    if (a.trip <= 0) {
      a.trip = 0;
      this.report(a);
    }
  }
}
