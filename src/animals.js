// Wild animals: small game that runs, wolves that hunt at night and fear fire, and
// thrown weapons. No DOM. Animals live around the player and are not saved.
import { LUNGE, animalFrame, footOf } from './animalArt.js';
import { posed } from './animalRig.js';
import { ITEMS } from './items.js';

/**
 *   shy      how near the player may come before it runs     most, herds   how many there are, and come together
 *   eats     plants it walks to and nibbles                   chases        small game it runs after
 *   hunts    comes for the player: 'night' or 'always'        pack          hunts with its kind, from several sides
 *   guards   px around it that it defends, after a warning    boss          leads a pack: when it falls, the pack runs
 */
export const SPECIES = {
  rabbit: { name: 'rabbit', hp: 1, walk: 45, run: 215, shy: 125, size: 12, shadow: 11, most: 5, eats: ['tallgrass', 'flower', 'fern', 'herb', 'drygrass'], drops: [['rawmeat', 1], ['pelt', 1, 0.5]] },
  deer: { name: 'deer', hp: 5, walk: 40, run: 225, shy: 185, size: 24, shadow: 24, most: 4, herds: 2, eats: ['bush', 'berrybush', 'tallgrass', 'fern', 'oaksapling'], drops: [['rawmeat', 3], ['pelt', 2], ['bone', 2], ['antler', 1, 0.6]] },
  sheep: { name: 'sheep', hp: 4, walk: 26, run: 150, shy: 110, size: 22, shadow: 22, most: 2, herds: 2, eats: ['tallgrass', 'flower'], drops: [['rawmeat', 3], ['wool', 1]] },
  goat: { name: 'goat', hp: 4, walk: 34, run: 180, shy: 130, size: 22, shadow: 20, most: 2, herds: 2, eats: ['bush', 'tallgrass', 'drygrass'], drops: [['rawmeat', 2], ['pelt', 1]] },
  fowl: { name: 'wild fowl', hp: 1, walk: 40, run: 160, shy: 100, size: 12, shadow: 9, most: 3, herds: 2, eats: ['drygrass', 'tallgrass'], drops: [['rawmeat', 1], ['feather', 1, 0.7]] },
  cow: { name: 'wild cow', hp: 9, walk: 24, run: 140, shy: 80, size: 28, shadow: 30, most: 2, herds: 2, eats: ['tallgrass', 'flower'], drops: [['rawmeat', 5], ['pelt', 2], ['tallow', 1]] },
  pig: { name: 'wild pig', hp: 5, walk: 32, run: 165, shy: 95, size: 22, shadow: 20, most: 2, herds: 2, eats: ['mushroom', 'acorn', 'fern'], drops: [['rawmeat', 4], ['tallow', 1]] },
  pheasant: { name: 'pheasant', hp: 1, walk: 36, run: 210, shy: 140, size: 13, shadow: 11, most: 2, eats: ['drygrass', 'berrybush'], drops: [['rawmeat', 1], ['feather', 3]] },
  fox: { name: 'fox', hp: 3, walk: 58, run: 225, shy: 150, size: 18, shadow: 18, most: 1, chases: ['rabbit', 'hare', 'fowl', 'pheasant', 'quail', 'prairiedog'], drops: [['pelt', 1]] },
  dog: { name: 'dog', hp: 9, walk: 60, run: 230, shy: 0, size: 18, shadow: 16, most: 0, drops: [] },
  cat: { name: 'cat', hp: 4, walk: 42, run: 210, shy: 105, size: 14, shadow: 12, most: 1, chases: ['rabbit', 'hare', 'quail', 'jerboa'], drops: [['pelt', 1]] },
  owl: { name: 'owl', hp: 2, walk: 46, run: 190, shy: 95, size: 14, shadow: 10, most: 1, eats: ['log'], drops: [['feather', 3]] },
  boar: { name: 'boar', hp: 9, walk: 36, run: 195, shy: 0, size: 22, shadow: 24, most: 2, guards: 105, bite: 10, eats: ['mushroom', 'fern', 'roots'], drops: [['rawmeat', 3], ['pelt', 1], ['tusk', 1, 0.7]] },
  wolf: { name: 'wolf', hp: 8, walk: 60, run: 205, shy: 0, size: 22, shadow: 24, most: 3, hunts: 'night', pack: true, bite: 14, drops: [['rawmeat', 2], ['pelt', 2], ['bone', 1]] },
  alpha: { name: 'pack leader', hp: 16, walk: 60, run: 212, shy: 0, size: 24, shadow: 26, most: 1, hunts: 'night', pack: true, boss: true, bite: 19, drops: [['rawmeat', 3], ['pelt', 3], ['claw', 2]] },
  lynx: { name: 'lynx', hp: 9, walk: 50, run: 222, shy: 0, size: 20, shadow: 22, most: 1, hunts: 'night', bite: 13, drops: [['rawmeat', 1], ['pelt', 2], ['claw', 1]] },
  polarwolf: { name: 'white wolf', hp: 11, walk: 60, run: 208, shy: 0, size: 22, shadow: 24, most: 3, hunts: 'always', pack: true, bite: 15, drops: [['rawmeat', 2], ['pelt', 3], ['bone', 1]] },
  hare: { name: 'snow hare', hp: 1, walk: 45, run: 225, shy: 130, size: 12, shadow: 11, most: 4, eats: ['tallgrass', 'cranberry', 'drygrass'], drops: [['rawmeat', 1], ['pelt', 1]] },
  camel: { name: 'camel', hp: 10, walk: 28, run: 170, shy: 70, size: 30, shadow: 32, most: 3, herds: 2, eats: ['thornbush', 'drytuft', 'tamarisk'], drops: [['rawmeat', 5], ['pelt', 3], ['tallow', 1]] },
  fennec: { name: 'fennec', hp: 2, walk: 55, run: 220, shy: 150, size: 14, shadow: 13, most: 2, chases: ['jerboa', 'lizard'], drops: [['pelt', 1]] },
  jerboa: { name: 'jerboa', hp: 1, walk: 50, run: 215, shy: 110, size: 10, shadow: 8, most: 3, eats: ['drytuft', 'aloe'], drops: [['rawmeat', 1]] },
  lizard: { name: 'lizard', hp: 1, walk: 30, run: 190, shy: 95, size: 12, shadow: 11, most: 2, drops: [['rawmeat', 1]] },
  vulture: { name: 'vulture', hp: 3, walk: 30, run: 200, shy: 130, size: 16, shadow: 15, most: 2, eats: ['ribs', 'bone'], drops: [['rawmeat', 1], ['feather', 3]] },
  scorpion: { name: 'scorpion', hp: 3, walk: 26, run: 120, shy: 0, size: 14, shadow: 14, most: 3, guards: 62, bite: 9, venom: 25, drops: [['claw', 1, 0.6]] },
  viper: { name: 'viper', hp: 2, walk: 22, run: 130, shy: 0, size: 14, shadow: 13, most: 2, guards: 58, bite: 7, venom: 45, drops: [['rawmeat', 1], ['pelt', 1, 0.3]] },
  quail: { name: 'quail', hp: 1, walk: 40, run: 190, shy: 115, size: 11, shadow: 9, most: 3, herds: 3, eats: ['drygrass', 'tallgrass'], drops: [['rawmeat', 1], ['feather', 1]] },
  prairiedog: { name: 'prairie dog', hp: 1, walk: 40, run: 200, shy: 130, size: 11, shadow: 10, most: 3, herds: 2, eats: ['tallgrass', 'flower'], drops: [['rawmeat', 1], ['pelt', 1, 0.4]] },
  bear: { name: 'bear', hp: 24, walk: 34, run: 188, shy: 0, size: 32, shadow: 36, most: 1, guards: 175, bite: 24, eats: ['berrybush', 'hivetree', 'blueberry'], drops: [['rawmeat', 6], ['pelt', 3], ['claw', 2], ['tallow', 2]] },
};
/** Who lives where: [kind, share by day, share at night]. */
export const HOMES = {
  forest: [['rabbit', 3, 2], ['deer', 3, 1.5], ['boar', 1.2, 0.8], ['pig', 0.8, 0.3], ['fox', 0.9, 1], ['pheasant', 1.2, 0.2], ['fowl', 0.7, 0.2], ['bear', 0.4, 0.3], ['owl', 0, 1.4], ['cat', 0.35, 0.2], ['wolf', 0, 5]],
  woodland: [['cat', 0.5, 0.3], ['owl', 0, 1.1], ['rabbit', 3, 2], ['deer', 2.4, 1], ['pig', 1, 0.4], ['fowl', 1.2, 0.3], ['pheasant', 1.2, 0.2], ['fox', 0.9, 1], ['goat', 0.8, 0.4], ['boar', 0.7, 0.5], ['bear', 0.2, 0.2], ['wolf', 0, 4]],
  valley: [['goat', 2.2, 1], ['sheep', 1.2, 0.6], ['deer', 1.4, 0.8], ['cow', 0.8, 0.4], ['rabbit', 1.2, 0.8], ['bear', 0.6, 0.5], ['lynx', 0, 1.6], ['wolf', 0, 3]],
  desert: [['camel', 1.8, 1], ['jerboa', 1.4, 2], ['lizard', 1.8, 0.3], ['fennec', 0.7, 1.6], ['vulture', 1, 0.2], ['scorpion', 1.1, 2], ['viper', 0.8, 1]],
  oasis: [['camel', 2, 1], ['quail', 2, 0.6], ['fowl', 1, 0.3], ['lizard', 1, 0.3], ['fennec', 0.6, 1.4], ['viper', 0.5, 0.8]],
  snow: [['hare', 3, 2], ['deer', 2, 1], ['fox', 0.8, 0.8], ['polarwolf', 0.45, 4], ['bear', 0.4, 0.4], ['lynx', 0, 1]],
  meadow: [['cat', 0.5, 0.3], ['quail', 1, 0.4], ['prairiedog', 1.3, 0.3], ['sheep', 2.2, 1], ['cow', 1.6, 0.8], ['rabbit', 2.6, 1.6], ['fowl', 1.4, 0.3], ['deer', 1, 0.6], ['fox', 0.5, 0.8], ['wolf', 0, 3]],
  highlands: [['goat', 2.4, 1], ['sheep', 1, 0.5], ['rabbit', 0.8, 0.6], ['bear', 0.5, 0.4], ['lynx', 0, 1.6], ['wolf', 0, 3]],
  riverbank: [['cat', 0.6, 0.3], ['deer', 2, 1], ['fowl', 1.6, 0.3], ['rabbit', 1.6, 1], ['cow', 0.6, 0.3], ['wolf', 0, 3]],
};
/** Is it after the player, or would it be if they came near? */
export const isThreat = (a) => !!SPECIES[a.kind].hunts || a.angry > 0;
const QUIET = 900; // px around the camp without bears and boars
const CROWD = 13; // animals around the player at most
const FORGET = 1500; // px: further away than this, animals are gone
const THROW = { speed: 470, range: 330 };

export const inView = (a, v) => a.x > v.x0 - 90 && a.x < v.x1 + 90 && a.y > v.y0 - 60 && a.y < v.y1 + 110;

/** What the renderer needs to draw an animal. Its shadow stays on the ground and shrinks when it leaps. */
export function animalEntry(a, shown, shadow, art) {
  const sprite = posed(art, shown, a.wading);
  return {
    footY: a.y, x: a.x + shown.dx, sprite, frame: shown.frame, flip: shown.flip, lift: a.wading ? 0 : shown.lift,
    shadow: a.wading ? 0 : Math.round(shadow * (shown.state === 'sleep' ? 1.12 : 1 - Math.min(0.35, shown.lift * 0.03))),
  };
}

export class Animals {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.clear();
  }

  clear() {
    this.list = [];
    this.flying = [];
    this.next = 1;
  }

  add(kind, x, y) {
    const s = SPECIES[kind];
    const a = { kind, x, y, hp: s.hp, vx: 0, vy: 0, dir: 1, walked: 0, wait: this.rng() * 2, scared: 0, bite: 0, tx: x, ty: y };
    this.list.push(a);
    return a;
  }

  /** env: {world, player, night, rain, scares: [{x, y, r}], spawnAt, onBite(n, animal), onHit(animal, damage), onKill(animal), onLand(item, x, y, used)} */
  update(dt, env) {
    const { player } = env;
    this.next -= dt;
    if (this.next <= 0) {
      this.next = 2.5;
      this.spawn(env);
    }
    this.list = this.list.filter((a) => a.hp > 0 && !a.gone && Math.hypot(a.x - player.x, a.y - player.y) < FORGET);
    for (const a of this.list) {
      a.scared = Math.max(0, a.scared - dt);
      a.bite = Math.max(0, a.bite - dt);
      a.eating = Math.max(0, (a.eating ?? 0) - dt);
      a.hurt = Math.max(0, (a.hurt ?? 0) - dt);
      a.lunge = Math.max(0, (a.lunge ?? 0) - dt);
      a.flash = Math.max(0, (a.flash ?? 0) - dt);
      a.alert = Math.max(0, (a.alert ?? 0) - dt);
      a.stalking = false;
      const s = SPECIES[a.kind];
      if (s.hunts) this.hunt(a, dt, env);
      else if (s.guards) this.guard(a, dt, env);
      else this.graze(a, dt, env);
      this.pace(a, env.world);
    }
    this.fly(dt, env);
  }

  /** Which foot came down, and is it in the water? For dust, grass and foam. */
  pace(a, world) {
    const foot = footOf(a);
    a.landed = a.foot !== undefined && foot !== a.foot;
    a.foot = foot;
    a.wading = world.isWater ? world.isWater(a.x, a.y) : world.gen.isWater(a.x, a.y);
  }

  spawn({ world, player, night, spawnAt }) {
    if (world.gen.isCave(player.y) || this.list.length >= CROWD) return;
    const angle = this.rng() * Math.PI * 2;
    let x = player.x + Math.cos(angle) * spawnAt;
    let y = player.y + Math.sin(angle) * spawnAt;
    if (world.isBlocked(x, y, true) || world.gen.isWater(x, y)) return;
    const kind = this.pick(HOMES[world.gen.biomeAt(x, y)] ?? HOMES.forest, night);
    const s = SPECIES[kind];
    if (this.list.filter((a) => a.kind === kind).length >= s.most) return;
    const { camp } = world.gen;
    if (s.guards && camp && Math.hypot(x - camp.x, y - camp.y) < QUIET) return;
    const lair = { rabbit: 'burrow', fowl: 'nest', pheasant: 'nest' }[kind];
    const home = lair && this.homeOf(world, lair, player, spawnAt);
    if (home) [x, y] = [home.x, home.y + 12];
    const first = this.add(kind, x, y);
    if (home && kind === 'rabbit') first.home = { x: home.x, y: home.y };
    // Wolves come in packs, now and then with a leader.
    const wolves = kind === 'wolf' || kind === 'polarwolf';
    const leader = kind === 'wolf' && this.rng() < 0.3 && !this.list.some((a) => a.kind === 'alpha');
    const more = wolves ? 1 + Math.floor(this.rng() * 2) : (s.herds ?? 1) - 1;
    for (let i = 1; i <= more; i++) {
      const [u, v] = [x + 40 * i * (i % 2 ? 1 : -0.5), y + 18 * i];
      if (!world.isBlocked(u, v, true) && !world.gen.isWater(u, v)) this.add(leader && i === 1 ? 'alpha' : kind, u, v);
    }
  }

  /** One of the kinds in a list of HOMES. */
  pick(rows, night) {
    const share = ([, day, dark]) => day + (dark - day) * Math.min(1, Math.max(0, night * 1.4 - 0.2));
    let at = this.rng() * rows.reduce((sum, r) => sum + share(r), 0);
    return (rows.find((r) => (at -= share(r)) < 0) ?? rows[0])[0];
  }

  /** A burrow or nest just out of sight, or null. */
  homeOf(world, type, { x, y }, far) {
    const homes = [];
    const r = far * 1.3;
    world.eachObject(x - r, y - r, x + r, y + r, (o, picked) => {
      const d = Math.hypot(o.x - x, o.y - y);
      if (o.type === type && !picked && d > far * 0.8 && d < r && !world.isBlocked(o.x, o.y + 12, true)) homes.push(o);
    });
    return homes[Math.floor(this.rng() * homes.length)] ?? null;
  }

  step(a, dx, dy, speed, dt, world) {
    const len = Math.hypot(dx, dy);
    if (len < 0.01) return true;
    const [x, y] = [a.x, a.y];
    world.move(a, (dx / len) * speed * dt, (dy / len) * speed * dt, true);
    const moved = Math.hypot(a.x - x, a.y - y);
    a.vx = (a.x - x) / dt;
    a.vy = (a.y - y) / dt;
    a.walked += moved;
    if (Math.abs(dx) > 1) a.dir = dx < 0 ? -1 : 1;
    return moved > speed * dt * 0.3;
  }

  rest(a) {
    a.vx = 0;
    a.vy = 0;
  }

  wander(a, dt, world, speed, range = 150) {
    if (a.wait > 0) {
      a.wait -= dt;
      return this.rest(a);
    }
    const arrived = Math.hypot(a.tx - a.x, a.ty - a.y) < 8;
    if (arrived || !this.step(a, a.tx - a.x, a.ty - a.y, speed, dt, world)) {
      a.wait = 0.8 + this.rng() * 3;
      if (arrived && a.food) {
        a.eating = a.wait = 3 + this.rng() * 4;
        a.food = null;
        return undefined;
      }
      const plant = this.rng() < 0.6 && this.food(a, world);
      if (plant) Object.assign(a, { food: plant.id, tx: plant.x + (plant.x > a.x ? -20 : 20), ty: plant.y + 3 });
      else Object.assign(a, { food: null, tx: a.x + (this.rng() - 0.5) * range * 2, ty: a.y + (this.rng() - 0.5) * range * 1.4 });
    }
    return undefined;
  }

  /** A plant nearby that it likes, or null. */
  food(a, world) {
    const { eats } = SPECIES[a.kind];
    if (!eats || !world.eachObject) return null;
    const found = [];
    world.eachObject(a.x - 190, a.y - 130, a.x + 190, a.y + 130, (o, picked) => {
      if (!picked && !o.lift && eats.includes(o.type) && Math.hypot(o.x - a.x, o.y - a.y) > 30) found.push(o);
    });
    return found[Math.floor(this.rng() * found.length)] ?? null;
  }

  /** A fox after small game. Returns true while it is at it. */
  stalk(a, dt, world) {
    const { chases, run } = SPECIES[a.kind];
    a.rested = (a.rested ?? 0) + dt;
    if (!chases || a.scared || a.rested < 0) return false;
    const prey = this.list.find((b) => chases.includes(b.kind) && b.hp > 0 && Math.hypot(b.x - a.x, b.y - a.y) < 260);
    if (!prey) return false;
    const d = Math.hypot(prey.x - a.x, prey.y - a.y);
    prey.scared = Math.max(prey.scared, 0.8);
    prey.from = { x: a.x, y: a.y };
    a.chasing = (a.chasing ?? 0) + dt;
    if (d < 20) {
      prey.gone = true;
      Object.assign(a, { eating: 5, wait: 5, rested: -40, chasing: 0, tx: a.x, ty: a.y });
    } else if (a.chasing > 5) Object.assign(a, { rested: -15, chasing: 0 }); // it got away
    this.step(a, prey.x - a.x, prey.y - a.y, run, dt, world);
    return true;
  }

  graze(a, dt, { world, player, tempted, calm = null, night = 0 }) {
    const s = SPECIES[a.kind];
    if (!a.scared) a.from = null;
    let dx = a.x - player.x;
    let dy = a.y - player.y;
    if (a.full > 0) return this.rest(a);
    if (!a.scared && tempted?.(a) && Math.hypot(dx, dy) < 230) { // it smells the food in the player's hand
      if (Math.hypot(dx, dy) > 52) this.step(a, -dx, -dy, s.walk * 2, dt, world);
      else this.rest(a);
      return undefined;
    }
    const near = player.dead ? Infinity : Math.hypot(dx, dy);
    const easy = calm && calm(a);
    if (!easy && near < s.shy * (a.asleep ? 0.6 : 1)) a.scared = Math.max(a.scared, 1.3); // one asleep notices later
    else if (!easy && near < s.shy * 1.45 && !a.scared) { // it heard something: head up, ears round
      if (!(a.heard > 0) && this.rng() < dt * 1.6) Object.assign(a, { alert: 1.4, heard: 5, dir: dx < 0 ? 1 : -1 });
      if (a.alert > 0) return this.rest(a);
    }
    a.heard = Math.max(0, (a.heard ?? 0) - dt);
    a.asleep = !a.scared && !s.chases && night > 0.7 && (a.look ?? 0) % 4 !== 0; // one in four keeps watch
    if (a.asleep) return this.rest(a);
    if (!a.scared) return this.stalk(a, dt, world) || this.wander(a, dt, world, s.walk);
    a.food = null;
    a.eating = 0;
    if (a.from && Math.hypot(dx, dy) > s.shy) [dx, dy] = [a.x - a.from.x, a.y - a.from.y]; // it runs from a fox, not from the player
    if (a.home) { // down the hole, unless that means running at who scared it
      const [hx, hy] = [a.home.x - a.x, a.home.y - a.y];
      const far = Math.hypot(hx, hy);
      if (far < 12) a.gone = true;
      else if (far < 320 && hx * dx + hy * dy > -0.4 * far * Math.hypot(dx, dy)) return this.step(a, hx, hy, s.run, dt, world);
    }
    if (a.dodge > 0) { // blocked just now: go round
      a.dodge -= dt;
      if (!this.step(a, a.ox, a.oy, s.run, dt, world)) a.dodge = 0;
    } else if (!this.step(a, dx, dy, s.run, dt, world)) {
      const side = this.rng() < 0.5 ? 1 : -1;
      Object.assign(a, { dodge: 0.35, ox: -dy * side, oy: dx * side });
    }
    a.wait = 0;
    [a.tx, a.ty] = [a.x, a.y];
    return undefined;
  }

  /** The fire or torch an animal at (x, y) is most afraid of: {dx, dy, depth}, depth in px inside its reach. */
  fear(scares, x, y) {
    let worst = null;
    for (const s of scares) {
      const depth = s.r - Math.hypot(x - s.x, y - s.y);
      if (depth > (worst?.depth ?? 0)) worst = { dx: x - s.x || 1, dy: y - s.y, depth };
    }
    return worst;
  }

  /**
   * Boars and bears mind their own business until someone comes too near. They stop and warn first;
   * who backs away is left alone. Fire and walls keep them off, like all beasts.
   */
  guard(a, dt, env) {
    const s = SPECIES[a.kind];
    const { world, player, scares } = env;
    const [dx, dy] = [player.x - a.x, player.y - a.y];
    const d = Math.hypot(dx, dy);
    const fear = this.fear(scares, a.x, a.y);
    a.angry = Math.max(0, (a.angry ?? 0) - dt);
    if (fear) {
      a.angry = 0;
      return this.step(a, fear.dx, fear.dy, s.run * 0.8, dt, world);
    }
    if (a.scared && a.hp <= s.hp * 0.25) return this.step(a, -dx, -dy, s.run, dt, world); // it has had enough
    if (player.dead || d > 460 || this.fear(scares, player.x, player.y)) a.angry = 0;
    if (a.struckNow) Object.assign(a, { struckNow: false, angry: 9 });
    if (a.angry) {
      a.warn = 0;
      a.eating = 0;
      if (d > 30 + s.size * 0.4) {
        if (!this.step(a, dx, dy, s.run, dt, world)) a.angry = Math.max(0, a.angry - dt * 2); // a wall in the way tires it
        return undefined;
      }
      return this.snap(a, env, 1.7);
    }
    if (!player.dead && d < s.guards) {
      if (!a.warn) env.onWarn?.(a);
      a.warn = (a.warn ?? 0) + dt;
      a.dir = dx < 0 ? -1 : 1;
      this.rest(a);
      if (a.warn > (d < s.guards * 0.5 ? 0.5 : 1.5)) a.angry = 7;
      return undefined;
    }
    a.warn = Math.max(0, (a.warn ?? 0) - dt);
    return this.wander(a, dt, world, s.walk);
  }

  /** Stands and bites, then takes breath. */
  snap(a, env, pause = 1.4) {
    this.rest(a);
    if (a.bite) return undefined;
    a.bite = pause;
    a.lunge = LUNGE;
    if (Math.abs(env.player.x - a.x) > 2) a.dir = env.player.x < a.x ? -1 : 1;
    env.onBite(SPECIES[a.kind].bite, a);
    return undefined;
  }

  /** Where in the ring around the player a pack animal goes: each comes from its own side. */
  flank(a, player) {
    const pack = this.list.filter((b) => SPECIES[b.kind].pack && b.hp > 0 && Math.hypot(b.x - player.x, b.y - player.y) < 640);
    if (pack.length < 2) return player;
    const lead = pack.find((b) => SPECIES[b.kind].boss) ?? pack[0];
    const at = Math.atan2(lead.y - player.y, lead.x - player.x) + (pack.indexOf(a) * Math.PI * 2) / pack.length - (pack.indexOf(lead) * Math.PI * 2) / pack.length;
    return { x: player.x + Math.cos(at) * 95, y: player.y + Math.sin(at) * 80 };
  }

  /** One of a pack that came for the settlement, see raids.js. False: it goes about it like any other wolf. */
  raid(a, dt, env, fear) {
    const { world, night } = env;
    const { run } = SPECIES[a.kind];
    if (night < 0.3 || a.hp <= 2) return void (a.raid = null);
    if (a.scared) return false;
    if (fear) { // fire, a guard or a dog: it tries from another side, and gives up after a while
      a.turned = (a.turned ?? 0) + dt;
      if (a.turned > 7) Object.assign(a, { raid: null, scared: 14 });
      a.side ??= this.rng() < 0.5 ? 1 : -1;
      return this.step(a, fear.dx - fear.dy * a.side, fear.dy + fear.dx * a.side, run * 0.8, dt, world) || true;
    }
    const prey = env.raidPrey?.(a);
    if (!prey) return false;
    const [dx, dy] = [prey.x - a.x, prey.y - a.y];
    if (prey.done && Math.hypot(dx, dy) < 60) return void Object.assign(a, { raid: null, scared: 10 }); // nothing to get here
    if (Math.hypot(dx, dy) > 28) {
      if (!this.step(a, dx, dy, Math.hypot(dx, dy) > 300 ? run * 0.45 : run * 0.85, dt, world)) { // at a trot, then a rush // along the wall, looking for a way in
        a.turned = (a.turned ?? 0) + dt * 0.4;
        a.side ??= this.rng() < 0.5 ? 1 : -1;
        this.step(a, -dy * a.side, dx * a.side, run * 0.7, dt, world);
        if (a.turned > 7) Object.assign(a, { raid: null, scared: 14 });
      }
      return true;
    }
    this.rest(a);
    if (a.bite) return true;
    Object.assign(a, { bite: 1.3, lunge: LUNGE, dir: dx < 0 ? -1 : 1 });
    env.onRaid?.(a, prey);
    return true;
  }

  hunt(a, dt, env) {
    const s = SPECIES[a.kind];
    const { world, player, scares, night } = env;
    const dx = player.x - a.x;
    const dy = player.y - a.y;
    const d = Math.hypot(dx, dy);
    const fear = this.fear(scares, a.x, a.y);
    if (a.full > 0) return this.rest(a);
    if (a.raid && this.raid(a, dt, env, fear)) return undefined;
    if (env.tempted?.(a) && d < 260 && !a.scared) {
      if (d > 58) this.step(a, dx, dy, s.walk, dt, world);
      else this.rest(a);
      return undefined;
    }
    if (fear) return this.step(a, fear.dx, fear.dy, s.run, dt, world); // out of the firelight first
    if (a.scared || (night < 0.3 && s.hunts !== 'always') || a.hp <= 2) return this.step(a, -dx, -dy, s.run * 0.85, dt, world);
    if (player.dead || d > 620) return this.wander(a, dt, world, s.walk, 260);
    if (this.fear(scares, player.x, player.y) || this.fear(scares, a.x + (dx / d) * 14, a.y + (dy / d) * 14)) {
      // The player is safe by the fire: circle just outside its reach.
      if (a.wait > 0) {
        a.wait -= dt;
        this.rest(a);
      } else {
        a.stalking = true;
        if (this.rng() < dt * 0.4) a.wait = 1 + this.rng() * 2;
        a.side ??= this.rng() < 0.5 ? 1 : -1;
        const ok = this.step(a, -dy * a.side + dx * (d > 330 ? 0.6 : -0.1), dx * a.side + dy * (d > 330 ? 0.6 : -0.1), s.walk, dt, world);
        if (!ok) a.side = -a.side;
      }
      return undefined;
    }
    if (d > 420) a.circled = 0;
    if (s.pack && d < 420 && (a.circled ?? 0) < 3) { // take up a place around the prey, and only then close in
      const at = this.flank(a, player);
      a.stalking = true;
      a.circled = at === player || Math.hypot(at.x - a.x, at.y - a.y) < 26 ? 3 : (a.circled ?? 0) + dt;
      return this.step(a, at.x - a.x, at.y - a.y, d > 260 ? s.walk * 1.4 : s.run, dt, world);
    }
    a.stalking = d > 260;
    if (d > 34) return this.step(a, dx, dy, d > 260 ? s.walk * 1.4 : s.run, dt, world);
    return this.snap(a, env);
  }

  // --- Weapons ---------------------------------------------------------------

  nearest(x, y, range) {
    let best = null;
    let bestD = range;
    for (const a of this.list) {
      const d = Math.hypot(a.x - x, a.y - y);
      if (d < bestD) [best, bestD] = [a, d];
    }
    return best;
  }

  /** Everything runs from a loud noise. */
  scare(x, y, range) {
    for (const a of this.list) if (Math.hypot(a.x - x, a.y - y) < range) a.scared = Math.max(a.scared, 6);
  }

  hit(a, damage, env) {
    a.hp -= damage;
    a.struck = true;
    a.struckNow = true;
    a.scared = SPECIES[a.kind].hunts ? 1.6 : 4;
    a.flash = 0.15;
    a.hurt = 0.28;
    a.asleep = false;
    env.onHit?.(a, damage);
    if (a.hp > 0) return;
    if (SPECIES[a.kind].boss) for (const b of this.list) if (SPECIES[b.kind].pack && b !== a) b.scared = 12; // without its leader the pack runs
    env.onKill(a);
  }

  /** Throws at an animal, leading it, or at a point. */
  launch(item, from, at, { damage = ITEMS[item].throws?.damage, speed = THROW.speed, range = THROW.range, used = 0 } = {}) {
    const d0 = Math.hypot(at.x - from.x, at.y - from.y);
    const t = d0 / speed;
    let x = at.x + (at.vx ?? 0) * t;
    let y = at.y + (at.vy ?? 0) * t;
    const spread = Math.min(1, d0 / range) * 26; // near throws are true, far ones drift
    x += (this.rng() - 0.5) * spread;
    y += (this.rng() - 0.5) * spread;
    const d = Math.hypot(x - from.x, y - from.y) || 1;
    const reach = Math.min(range, at.hp ? d + 24 : d);
    this.flying.push({ item, x: from.x, y: from.y, dx: (x - from.x) / d, dy: (y - from.y) / d, gone: 0, reach, damage, speed, used });
  }

  fly(dt, env) {
    this.flying = this.flying.filter((p) => {
      const step = p.speed * dt;
      p.gone += step;
      p.x += p.dx * step;
      p.y += p.dy * step;
      const struck = this.list.find((a) => a.hp > 0 && Math.hypot(a.x - p.x, (a.y - p.y) * 1.2) < SPECIES[a.kind].size);
      const wall = env.world.isCliff(p.x, p.y);
      if (struck) this.hit(struck, p.damage, env);
      if (!struck && !wall && p.gone < p.reach) return true;
      if (!ITEMS[p.item].spent) env.onLand(p.item, p.x - (wall ? p.dx * 26 : 0), p.y - (wall ? p.dy * 26 : 0), p.used);
      return false;
    });
  }

  height(p) {
    return 26 * (1 - p.gone / p.reach) + Math.sin((p.gone / p.reach) * Math.PI) * p.reach * 0.08;
  }

  /** art: the renderer's pictures; missing poses are made there. */
  addTo(add, time, art = {}, view = null) {
    for (const a of this.list) {
      a.look ??= Math.floor(this.rng() * 12);
      if (view && !inView(a, view)) continue;
      add({ ...animalEntry(a, animalFrame(a, time), SPECIES[a.kind].shadow, art), flash: a.flash > 0 ? 1 : 0, target: { animal: a } });
    }
    for (const p of this.flying) {
      add({ footY: p.y, x: p.x, shadow: 6, sprite: `${p.item}_ground`, frame: 0, lift: this.height(p), flip: p.dx < 0 });
    }
  }
}
