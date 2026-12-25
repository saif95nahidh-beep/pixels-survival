// Clothes, starting materials and traits: what they cost, give and change.
export const SLOTS = [
  { id: 'head', name: 'Head', empty: 'Nothing' },
  { id: 'torso', name: 'Torso', empty: 'Hide wrap' },
  { id: 'legs', name: 'Legs', empty: 'Bare legs' },
  { id: 'feet', name: 'Feet', empty: 'Barefoot' },
];

export const GARMENTS = {
  fiberTunic: {
    name: 'Plant Fiber Tunic', slot: 'torso', warmth: 1, armor: 0, agility: 1, needs: { fiber: 3 },
    text: 'Light tunic woven from plant fiber. Easy to move in, little help against a cold night.',
  },
  furVest: {
    name: 'Fur Vest', slot: 'torso', warmth: 3, armor: 1, agility: 0, needs: { pelt: 2, fiber: 3, bone: 1 },
    text: 'Rough vest stitched from cured animal pelts. Essential warmth during cold forest nights.',
  },
  barkSandals: {
    name: 'Bark Sandals', slot: 'feet', warmth: 0, armor: 0, agility: 2, needs: { bark: 2, fiber: 1 },
    text: 'Soles cut from tree bark and tied on with fiber. You walk faster than barefoot.',
  },
  hideTrousers: {
    name: 'Hide Trousers', slot: 'legs', warmth: 2, armor: 1, agility: 0, needs: { pelt: 2, fiber: 2 },
    text: 'Thick hide sewn into trousers. Keeps thorns and wind off your legs.',
  },
  wolfHood: {
    name: 'Wolf Pelt Hood', slot: 'head', warmth: 3, armor: 1, agility: -1, needs: { pelt: 3, fiber: 1, bone: 2 },
    text: 'A whole wolf pelt with the head left on. Very warm, a little heavy.',
  },
  // later: made while playing, not on the character screen
  ironHelmet: {
    name: 'Iron Helmet', slot: 'head', warmth: 0, armor: 2, agility: -1, needs: { ironingot: 2, leather: 1 }, later: true, icon: 'ironhelmet',
    text: 'Forged iron with a nose guard. Protects well, warms little.',
  },
  chainmail: {
    name: 'Chainmail', slot: 'torso', warmth: 1, armor: 3, agility: -1, needs: { ironingot: 4, leather: 1 }, later: true,
    text: 'Thousands of iron rings over a leather coat. Turns most bites.',
  },
  breastplate: {
    name: 'Steel Breastplate', slot: 'torso', warmth: 1, armor: 5, agility: -2, needs: { steel: 4, leather: 2 }, later: true,
    text: 'Solid steel. The best protection there is, and you feel its weight.',
  },
  woolTunic: {
    name: 'Wool Tunic', slot: 'torso', warmth: 4, armor: 0, agility: 0, needs: { cloth: 2, fiber: 1 }, later: true,
    text: 'Woven wool with a belt. Warmer than fur, and lighter.',
  },
  leatherArmor: {
    name: 'Leather Armour', slot: 'torso', warmth: 2, armor: 2, agility: 1, needs: { leather: 4, rope: 1, nails: 2 }, later: true, icon: 'leatherarmor',
    text: 'Boiled leather over chest and shoulders. Light enough to run in.',
  },
  hauberk: {
    name: 'Chainmail Hauberk', slot: 'torso', warmth: 1, armor: 4, agility: 0, needs: { steel: 3, leather: 1 }, later: true, icon: 'hauberk',
    text: 'Fine steel rings down to the knee, held by a belt.',
  },
  plateHelm: {
    name: 'Plate Helm', slot: 'head', warmth: 1, armor: 5, agility: -2, needs: { steel: 4, leather: 1 }, later: true, icon: 'platehelm',
    text: 'Polished plate with a visor and a neck guard.',
  },
  strawHat: {
    name: 'Straw Hat', slot: 'head', warmth: 1, armor: 0, agility: 1, needs: { drygrass: 4 }, later: true,
    text: 'Keeps sun and drizzle off your face.',
  },
  leatherBoots: {
    name: 'Leather Boots', slot: 'feet', warmth: 1, armor: 1, agility: 3, needs: { leather: 2, rope: 1 }, later: true,
    text: 'Real soles at last. The fastest shoes for a long way.',
  },
  greatHelm: {
    name: 'Knight Helm', slot: 'head', warmth: 1, armor: 4, agility: -1, needs: { steel: 3, leather: 1 }, later: true,
    text: 'Closed steel with a plume. Only a slit to look through.',
  },
  tabard: {
    name: 'Knight Armour', slot: 'torso', warmth: 2, armor: 6, agility: -1, needs: { steel: 4, cloth: 2 }, later: true,
    text: 'Plate under a white tabard with a red cross.',
  },
  explorerCoat: {
    name: 'Explorer Coat', slot: 'torso', warmth: 5, armor: 1, agility: 1, needs: { cloth: 3, silk: 1, leather: 1 }, later: true,
    text: 'Red wool lined with silk. Made for long journeys.',
  },
  overalls: {
    name: 'Work Overalls', slot: 'torso', warmth: 3, armor: 1, agility: 2, needs: { cloth: 3, copper: 1 }, later: true,
    text: 'Blue cloth with copper rivets, and pockets for everything.',
  },
  labSuit: {
    name: 'Engineer Suit', slot: 'torso', warmth: 6, armor: 2, agility: 2, needs: { cloth: 3, wire: 2, battery: 1 }, later: true,
    text: 'Heated from within, light, and proof against rain.',
  },
  hardHat: {
    name: 'Hard Hat', slot: 'head', warmth: 1, armor: 3, agility: 0, needs: { oil: 2, cloth: 1 }, later: true,
    text: 'White, light and tough, with goggles.',
  },
};

/** What everyone has before making anything. */
export const STARTING_MATERIALS = { fiber: 9, pelt: 4, bone: 2, bark: 2 };

export const TRAITS = {
  hunter: { name: 'Hunter', short: 'Extra pelt and bone', text: 'Starts with one more pelt and bone. Bows do 25% more damage.', materials: { pelt: 1, bone: 1 }, bowDamage: 1.25 },
  forager: { name: 'Forager', short: 'Extra berries', text: 'Finds one more each time you pick berries, mushrooms or herbs.', forage: 1 },
  hardy: { name: 'Hardy', short: 'Cold resistance', text: 'Loses warmth 35% more slowly.', chill: 0.65 },
};
/** Every trait that works for someone: their own, and what earlier leaders handed down. */
export const traitsOf = (c) => [...new Set([c?.trait, ...(c?.legacy ?? [])])].filter((t) => TRAITS[t]);

export const EMPTY_OUTFIT = { head: null, torso: null, legs: null, feet: null };

/** Adds up what is worn. */
export function outfitStats(outfit) {
  const sum = { warmth: 0, armor: 0, agility: 0 };
  for (const id of Object.values(outfit)) {
    if (!GARMENTS[id]) continue;
    for (const k of Object.keys(sum)) sum[k] += GARMENTS[id][k];
  }
  return sum;
}

/** How worn clothes and traits change the numbers the player runs on. trait: one id, or a list with inherited ones. */
export function survivalEffects(outfit, trait) {
  const s = outfitStats(outfit);
  const traits = [...new Set([trait].flat())].map((t) => TRAITS[t]).filter(Boolean);
  return {
    chill: Math.max(0.2, 1 - s.warmth * 0.08) * traits.reduce((v, t) => v * (t.chill ?? 1), 1), // share of the cold that gets through
    speed: 1 + s.agility * 0.03,
    armor: s.armor, // used once something can hit the player
    bowDamage: traits.reduce((v, t) => v * (t.bowDamage ?? 1), 1),
    forage: traits.reduce((v, t) => v + (t.forage ?? 0), 0),
  };
}

/** The clothes made on the character screen, and the materials left over. */
export class Wardrobe {
  /** sewn: garments made while playing, already paid for from the bag. */
  constructor({ made = [], outfit = {}, sewn = [] } = {}, trait = 'hunter') {
    this.sewn = sewn.filter((id) => GARMENTS[id]);
    this.made = [...new Set([...made, ...this.sewn])].filter((id) => GARMENTS[id]);
    this.outfit = { ...EMPTY_OUTFIT };
    for (const id of Object.values(outfit)) if (this.made.includes(id)) this.outfit[GARMENTS[id].slot] = id;
    this.trait = trait;
  }

  left(item) {
    let n = (STARTING_MATERIALS[item] ?? 0) + (TRAITS[this.trait]?.materials?.[item] ?? 0);
    for (const id of this.made) if (!this.sewn.includes(id)) n -= GARMENTS[id].needs[item] ?? 0;
    return n;
  }

  get leftovers() {
    return Object.fromEntries(Object.keys(STARTING_MATERIALS).map((item) => [item, this.left(item)]).filter(([, n]) => n > 0));
  }

  status(id) {
    if (this.outfit[GARMENTS[id].slot] === id) return 'worn';
    if (this.made.includes(id)) return 'made';
    return Object.entries(GARMENTS[id].needs).every(([item, n]) => this.left(item) >= n) ? 'craftable' : 'short';
  }

  /** Makes it if needed, and puts it on. */
  wear(id) {
    const status = this.status(id);
    if (status === 'short') return false;
    if (status === 'craftable') this.made.push(id);
    this.outfit[GARMENTS[id].slot] = id;
    return true;
  }

  takeOff(id) {
    const { slot } = GARMENTS[id];
    if (this.outfit[slot] === id) this.outfit[slot] = null;
  }

  /** Back into its materials, all of them. */
  unmake(id) {
    if (this.sewn.includes(id)) return;
    this.takeOff(id);
    this.made = this.made.filter((m) => m !== id);
  }

  /** Changing trait can take materials away. Returns what had to be unmade to pay for that. */
  setTrait(trait) {
    this.trait = trait;
    const undone = [];
    for (;;) {
      const missing = Object.keys(STARTING_MATERIALS).find((item) => this.left(item) < 0);
      if (!missing) return undone;
      const id = [...this.made].reverse().find((m) => GARMENTS[m].needs[missing]);
      this.unmake(id);
      undone.push(id);
    }
  }
}
