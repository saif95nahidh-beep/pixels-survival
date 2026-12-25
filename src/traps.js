// Snares and deadfalls: small game walks into them while the player does something else.
// A trap is a placed object with {bait, held}: held is the kind that was caught. No DOM.
import { animalFrame } from './animalArt.js';
import { HOMES, SPECIES, animalEntry, inView } from './animals.js';
import { rollDrops } from './gather.js';
import { ITEMS } from './items.js';
import { skillOf } from './skills.js';
import { Stock } from './stock.js';

const SMALL = ['rabbit', 'hare', 'fowl', 'pheasant', 'quail', 'jerboa', 'prairiedog', 'lizard'];
export const TRAPS = {
  snare: { chance: 0.07, takes: SMALL },
  deadfall: { chance: 0.05, takes: [...SMALL, 'fox', 'fennec', 'goat', 'pig', 'boar'] },
};
export const BAITS = ['seeds', 'redberry', 'blueberry', 'drygrass', 'mushroom', 'acorn', 'carrot', 'wheat'];
const BAITED = 2.6; // times as likely
const WALKS_IN = 15; // px
const ROUND = 620; // px from home that hunters look after traps
const STOLEN = 30; // hours until a fox finds what hangs there

/** Chance that a trap catches something in one hour. */
export const trapChance = (type, { bait = null, river = false, skill = 0, frost = 0 } = {}) => Math.min(0.6, TRAPS[type].chance * (bait ? BAITED : 1) * (river ? 1.4 : 1) * (1 + skill / 120) * (1 - 0.35 * frost));

/** What a trap could catch here: [kind, share], from the animals of the land. */
export function quarry(type, biome) {
  const rows = (HOMES[biome] ?? HOMES.forest).filter(([kind]) => TRAPS[type].takes.includes(kind));
  return rows.length ? rows : [['rabbit', 1, 1]];
}

export class Traps {
  constructor(game, rng = Math.random) {
    Object.assign(this, { game, rng });
    this.reset();
  }

  reset() { this.at = null; }

  get list() { return this.game.world.placed.filter((o) => TRAPS[o.type]); }

  update() {
    const { world, survival, player, hud } = this.game;
    this.at ??= world.now;
    const hours = Math.floor(world.now - this.at);
    if (hours < 0) this.at = world.now;
    if (hours > 0) {
      this.at += hours;
      for (const o of this.list) this.pass(o, Math.min(48, hours));
    }
    for (const a of survival.animals.list) {
      if (a.hp <= 0 || a.gone || !(a.vx || a.vy)) continue;
      const o = world.placed.find((p) => TRAPS[p.type] && !p.held && Math.abs(p.x - a.x) < WALKS_IN && Math.abs(p.y - a.y) < WALKS_IN && TRAPS[p.type].takes.includes(a.kind));
      if (!o) continue;
      a.gone = true;
      this.snap(o, a.kind);
      if (Math.hypot(o.x - player.x, o.y - player.y) < 700) hud.toast(`A ${SPECIES[a.kind].name} ran into your trap`, 2.4);
    }
  }

  snap(o, kind) {
    Object.assign(o, { held: kind, bait: null, hung: 0 });
    this.game.survival.burst(o.x, o.y - 8, '#c9b28a', 8);
    this.game.audio?.play('snap', o);
  }

  /** Hours go by for one trap. */
  pass(o, hours) {
    const { world, villagers, survival, hud, player } = this.game;
    const { gen } = world;
    const { people, home } = villagers;
    const hunters = people.members.filter((p) => p.job === 'hunter' && p.id !== people.leadId);
    const skill = Math.max(skillOf(people.lead, 'hunter'), 0);
    for (let h = 0; h < hours; h++) {
      if (o.held) {
        o.hung = (o.hung ?? 0) + 1;
        if (hunters.length && Math.hypot(o.x - home.x, o.y - home.y) < ROUND && this.rng() < 0.35) {
          const stock = new Stock(world, home);
          for (const [item, n] of this.yields(o)) stock.add(item, n);
          hud.toast(`${this.rng() < 0.5 ? hunters[0].character.name : hunters.at(-1).character.name} emptied a trap into the stores`);
          o.held = null;
        } else if (o.hung > STOLEN) o.held = null;
        continue;
      }
      const chance = trapChance(o.type, { bait: o.bait, river: gen.riverDistance(o.x, o.y) < 240, skill, frost: survival.seasons.frost });
      if (this.rng() >= chance) continue;
      this.snap(o, survival.animals.pick(quarry(o.type, gen.biomeAt(o.x, o.y)), 0.3));
      if (Math.hypot(o.x - player.x, o.y - player.y) > 700) hud.toast(`Your ${ITEMS[o.type].name.toLowerCase()} caught something`);
    }
  }

  yields(o) { return rollDrops(SPECIES[o.held].drops, this.rng); }

  /** What the panel of a trap offers. */
  options(o, add) {
    const { inventory, hud } = this.game;
    if (o.held) {
      const { name } = SPECIES[o.held];
      add('take', 'rawmeat', `Take the ${name}`, 'The trap is set again at once', '', () => {
        const got = this.yields(o);
        for (const [item, n] of got) this.game.give(item, n, o);
        this.game.renderer?.nature.gain(got, o.x, o.y, this.game.player);
        this.game.practise?.('hunter', 4);
        this.game.progress?.deed('trapped');
        this.game.quests?.note('hunt');
        o.held = null;
        hud.toast(got.length ? got.map(([item, n]) => `+${n} ${ITEMS[item].name}`).join(', ') : 'There was not much left of it');
      });
      return;
    }
    if (o.bait) add('baited', o.bait, `Baited with ${ITEMS[o.bait].name.toLowerCase()}`, '', 'Set and waiting', () => {});
    else {
      for (const item of BAITS.filter((i) => inventory.count(i)).slice(0, 4)) {
        add(`bait-${item}`, item, `Bait it with ${ITEMS[item].name.toLowerCase()}`, 'Game comes more than twice as often', '', () => { if (inventory.take(item, 1)) o.bait = item; });
      }
      if (!BAITS.some((i) => inventory.count(i))) add('nobait', 'seeds', 'Bait it', '', 'Needs berries, seeds, grass, a mushroom or an acorn', () => {});
    }
  }

  /** What was caught lies in the trap. */
  addTo(add, time, art, view) {
    for (const o of this.list) {
      if (!inView(o, view)) continue;
      if (o.held) add({ ...animalEntry({ x: o.x, y: o.y }, animalFrame({ kind: o.held, x: o.x, y: o.y, vx: 0, vy: 0, dir: 1, walked: 0, asleep: true, look: 0 }, 0), 0, art), footY: o.y + 0.5 });
      else if (o.bait) add({ footY: o.y + 0.5, x: o.x, sprite: `${ITEMS[o.bait].icon ?? o.bait}_ground`, frame: 0, lift: 2 });
    }
  }
}
