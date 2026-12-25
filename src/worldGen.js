// Procedural world. Pure data and maths: no canvas, no DOM, so it runs in Node tests
// and could move into a worker. Every value depends only on the seed and position,
// so chunks can be built in any order and thrown away freely.
import { TILE, CHUNK_TILES, CHUNK_PX, CELL, CHUNK_CELLS, CLIFF_HEIGHT, CAVE_Y } from './config.js';
import { hashSeed, hash2, makeSimplex } from './noise.js';

/**
 * Worlds made by an older version keep the land they were made with, so nothing built there
 * ends up in a river. The version is kept in the save; saves without one are version 1.
 *   1  many small rivers, four biomes
 *   2  one wide river to a region, larger biomes, wooded clearings, groves and habitats
 *   3  a climate: warmth, moisture and height together make forest, plains, desert, valleys and snow
 */
export const WORLD_VERSION = 3;

export const BIOMES = {
  forest: { name: 'Dense Forest' },
  highlands: { name: 'Rocky Highlands', until: 2 }, // became valleys
  riverbank: { name: 'Riverbanks' },
  meadow: { name: 'Meadows' },
  woodland: { name: 'Wooded Clearings', since: 2 },
  valley: { name: 'Canyon Valleys', since: 3 },
  desert: { name: 'Desert Dunes', since: 3 },
  oasis: { name: 'Desert Oasis', since: 3 },
  snow: { name: 'Snowfields', since: 3 },
};

/** The five core biomes, and which of the kinds of land above belong to each. */
export const CORE = {
  forest: ['forest', 'woodland'], plains: ['meadow'], desert: ['desert', 'oasis'], valleys: ['valley', 'highlands', 'riverbank'], snow: ['snow'],
};

export const coreOf = (biome) => Object.keys(CORE).find((k) => CORE[k].includes(biome));

// What grows where. For each tile the rules are tried in order against one random roll.
// [object type, chance per tile]
export const SCATTER = {
  forest: [
    ['fern', 0.13], ['bush', 0.06], ['berrybush', 0.018], ['tallgrass', 0.1], ['twig', 0.035],
    ['mushroom', 0.02], ['log', 0.012], ['boulder', 0.008], ['stone', 0.008],
  ],
  highlands: [
    ['boulder', 0.06], ['stone', 0.04], ['flint', 0.018], ['tallgrass', 0.1], ['bush', 0.025], ['drygrass', 0.02],
  ],
  riverbank: [
    ['tallgrass', 0.2], ['fern', 0.04], ['stone', 0.03], ['clay', 0.02], ['boulder', 0.02], ['drygrass', 0.03],
    ['bush', 0.03], ['twig', 0.015],
  ],
  meadow: [
    ['tallgrass', 0.17], ['flower', 0.12], ['drygrass', 0.03], ['herb', 0.012], ['blueberry', 0.008],
    ['berrybush', 0.012], ['bush', 0.02], ['stone', 0.012], ['twig', 0.012],
  ],
  cave: [
    ['flintvein', 0.05], ['stone', 0.05], ['mushroom', 0.035], ['pyrite', 0.03], ['flint', 0.02], ['boulder', 0.03], ['bone', 0.012],
  ],
};

// A second roll for tiles left empty, so that adding to this list never moves
// anything in worlds that already exist.
export const EDGE = [['tallgrass', 0.16], ['fern', 0.12], ['flower', 0.03]]; // around clearings and beside trails
export const LATER = {
  highlands: [['flintvein', 0.016], ['pyrite', 0.012]],
  riverbank: [['flint', 0.008], ['pyrite', 0.004]],
  forest: [['flint', 0.003], ['fern', 0.04], ['tallgrass', 0.05]],
};

// What grows between the groves and patches below, from version 2 on.
export const WILD = {
  forest: [
    ['fern', 0.15], ['bush', 0.05], ['berrybush', 0.012], ['tallgrass', 0.12], ['twig', 0.035], ['mushroom', 0.016],
    ['log', 0.006], ['mosslog', 0.009], ['mossboulder', 0.008], ['stone', 0.01], ['flint', 0.003], ['oldstump', 0.008], ['pinecone', 0.008], ['roots', 0.004],
  ],
  woodland: [
    ['tallgrass', 0.17], ['fern', 0.06], ['flower', 0.05], ['bush', 0.035], ['berrybush', 0.016], ['twig', 0.03], ['stone', 0.014],
    ['log', 0.004], ['mosslog', 0.006], ['herb', 0.01], ['mushroom', 0.01], ['drygrass', 0.02], ['oldstump', 0.008], ['flint', 0.003], ['mossboulder', 0.005],
  ],
  highlands: [
    ['boulder', 0.055], ['stone', 0.04], ['flint', 0.016], ['tallgrass', 0.1], ['bush', 0.02], ['drygrass', 0.03], ['flintvein', 0.014], ['pyrite', 0.01], ['cairn', 0.0012],
  ],
  riverbank: [
    ['tallgrass', 0.2], ['fern', 0.04], ['stone', 0.03], ['clay', 0.04], ['boulder', 0.016], ['drygrass', 0.03],
    ['bush', 0.03], ['twig', 0.015], ['driftwood', 0.012], ['flint', 0.008], ['pyrite', 0.004],
  ],
  meadow: [
    ['tallgrass', 0.2], ['flower', 0.12], ['drygrass', 0.03], ['herb', 0.01], ['blueberry', 0.006],
    ['berrybush', 0.008], ['bush', 0.015], ['stone', 0.01], ['twig', 0.01], ['anthill', 0.0015],
  ],
  // From version 3 on.
  valley: [
    ['tallgrass', 0.14], ['flower', 0.05], ['fern', 0.035], ['boulder', 0.035], ['stone', 0.034], ['bush', 0.025], ['drygrass', 0.02], ['clay', 0.014],
    ['claypile', 0.01], ['flint', 0.01], ['berrybush', 0.008], ['herb', 0.008], ['flintvein', 0.007], ['ironvein', 0.006], ['geode', 0.004], ['shale', 0.006], ['cairn', 0.001],
  ],
  desert: [
    ['drytuft', 0.05], ['stone', 0.014], ['sandrock', 0.012], ['prickly', 0.011], ['cactus', 0.013], ['cactusyoung', 0.009], ['agave', 0.01], ['barrelcactus', 0.007],
    ['tumbleweed', 0.009], ['thornbush', 0.009], ['aloe', 0.006], ['flint', 0.006], ['bone', 0.004], ['sandstone', 0.0035], ['houdoo', 0.0022], ['ribs', 0.0012],
  ],
  oasis: [
    ['tallgrass', 0.2], ['fern', 0.05], ['flower', 0.05], ['aloe', 0.03], ['clay', 0.02], ['drytuft', 0.05], ['stone', 0.016], ['agave', 0.02], ['tamarisk', 0.02], ['berrybush', 0.008],
  ],
  snow: [
    ['snowpile', 0.028], ['tallgrass', 0.045], ['bush', 0.022], ['twig', 0.02], ['stone', 0.016], ['boulder', 0.013], ['pinecone', 0.008], ['drygrass', 0.012],
    ['log', 0.004], ['flint', 0.005], ['cranberry', 0.01], ['geode', 0.0012], ['bone', 0.002],
  ],
  cave: SCATTER.cave,
};

// From version 3 on plains have their own: tall grass in waves, and flowers in between.
const PLAINS = [
  ['highgrass', 0.1], ['tallgrass', 0.16], ['flower', 0.11], ['sunflower', 0.006], ['drygrass', 0.03], ['herb', 0.01], ['blueberry', 0.006],
  ['berrybush', 0.006], ['bush', 0.012], ['stone', 0.01], ['twig', 0.01], ['anthill', 0.0015],
];

/**
 * Patches: things that belong together, a few tiles across.
 * [weight, radius in tiles, what stands in the middle, [type, chance per tile], ...]
 */
export const PATCHES = {
  forest: {
    berries: [3, 2.2, null, ['berrybush', 0.4], ['fern', 0.2]],
    mushrooms: [3, 2, 'fairyring', ['mushroom', 0.3], ['fern', 0.3]],
    windfall: [3, 3, 'felledtree', ['mosslog', 0.16], ['oldstump', 0.12], ['twig', 0.15], ['mushroom', 0.06]],
    hive: [2, 2, 'hivetree', ['flower', 0.4], ['tallgrass', 0.3]],
    ferns: [3, 3, null, ['fern', 0.6], ['mushroom', 0.05]],
    nest: [2, 1.6, 'nest', ['tallgrass', 0.5], ['fern', 0.2]],
    ruin: [0.5, 2, 'monolith', ['mossboulder', 0.12], ['flower', 0.3]],
  },
  woodland: {
    warren: [3, 2.6, 'burrow', ['burrow', 0.08], ['tallgrass', 0.3], ['flower', 0.25]],
    orchard: [3, 3.4, 'appletree', ['fruittree', 0.3], ['tallgrass', 0.3], ['flower', 0.1]],
    berries: [3, 2.4, null, ['berrybush', 0.35], ['blueberry', 0.12], ['tallgrass', 0.2]],
    hive: [2, 2, 'hivetree', ['flower', 0.5]],
    nest: [2, 1.6, 'nest', ['tallgrass', 0.6]],
    flowers: [2, 3, null, ['flower', 0.55], ['herb', 0.08]],
    windfall: [1, 2.4, 'felledtree', ['mosslog', 0.14], ['oldstump', 0.16], ['twig', 0.2]],
  },
  meadow: {
    flowers: [4, 3.6, null, ['flower', 0.65], ['herb', 0.05]],
    warren: [3, 2.8, 'burrow', ['burrow', 0.1], ['tallgrass', 0.35], ['flower', 0.2]],
    orchard: [1.5, 3, 'peartree', ['fruittree', 0.28], ['tallgrass', 0.3]],
    straw: [2, 2.6, null, ['drygrass', 0.35], ['tallgrass', 0.4]],
    nest: [2, 1.6, 'nest', ['tallgrass', 0.6]],
  },
  highlands: {
    flint: [4, 2.4, 'flintvein', ['flintvein', 0.2], ['flint', 0.16], ['stone', 0.16]],
    scree: [4, 3, null, ['boulder', 0.28], ['stone', 0.24]],
    deadwood: [2, 3, 'deadpine', ['deadpine', 0.16], ['twig', 0.2], ['log', 0.08]],
    cairn: [0.7, 1.6, 'cairn', ['stone', 0.3], ['flower', 0.2]],
  },
  riverbank: {
    clay: [4, 2.2, null, ['clay', 0.36], ['tallgrass', 0.2]],
    willows: [3, 2.6, 'willow', ['willow', 0.1], ['fern', 0.3], ['tallgrass', 0.3]],
    driftwood: [2, 2, null, ['driftwood', 0.3], ['stone', 0.2]],
  },
  valley: {
    ore: [3, 2.4, 'ironvein', ['ironvein', 0.16], ['stone', 0.2], ['boulder', 0.08]],
    crystals: [1.6, 2, 'geode', ['geode', 0.18], ['stone', 0.2]],
    clay: [3, 2.4, 'claypile', ['clay', 0.3], ['claypile', 0.1], ['tallgrass', 0.15]],
    fertile: [3, 3.2, null, ['herb', 0.12], ['berrybush', 0.12], ['flower', 0.3], ['tallgrass', 0.3]],
    orchard: [1.6, 3, 'cherrytree', ['fruittree', 0.28], ['flower', 0.2], ['tallgrass', 0.2]],
    scree: [2, 2.6, null, ['boulder', 0.24], ['stone', 0.24], ['shale', 0.08]],
    flint: [2, 2.2, 'flintvein', ['flintvein', 0.16], ['flint', 0.16]],
  },
  desert: {
    cacti: [3, 3.2, 'cactus', ['cactus', 0.12], ['prickly', 0.16], ['barrelcactus', 0.08], ['drytuft', 0.12]],
    outcrop: [3, 3, 'sandstone', ['sandrock', 0.16], ['stone', 0.16]],
    pillars: [1.4, 3, 'houdoo', ['houdoo', 0.06], ['sandrock', 0.1], ['stone', 0.1]],
    scrub: [2.4, 3, 'thornbush', ['thornbush', 0.12], ['tumbleweed', 0.1], ['drytuft', 0.3]],
    bones: [0.8, 2, 'ribs', ['bone', 0.2]],
  },
  oasis: {
    palms: [4, 3, 'palm', ['palm', 0.2], ['tallgrass', 0.4], ['flower', 0.1]],
    clay: [1.4, 2, null, ['clay', 0.3], ['tallgrass', 0.3]],
  },
  snow: {
    drifts: [3, 2.6, 'snowpile', ['snowpile', 0.24]],
    deadwood: [2, 2.6, 'frosttree', ['twig', 0.22], ['log', 0.1]],
    berries: [1.4, 2, null, ['cranberry', 0.34], ['tallgrass', 0.2]],
    rocks: [2, 2.6, null, ['boulder', 0.2], ['stone', 0.2]],
  },
  cave: {},
};
const PATCH = 8; // tiles: at most one patch in each square this size

const FRUIT = ['appletree', 'peartree', 'cherrytree', 'hazeltree'];

// Chance that a tile may hold a tree. A tree also has to win against its eight
// neighbours, so 1.0 means "as dense as trees can stand", not one on every tile.
const TREE_CHANCE = { cave: 0, forest: 0.8, highlands: 0.1, riverbank: 0.1, meadow: 0.035 };
const TREES = { cave: 0, forest: 0.85, woodland: 0.2, highlands: 0.12, riverbank: 0.1, meadow: 0.03, valley: 0.07, desert: 0.004, oasis: 0.2, snow: 0.2 };
const VALLEY_EDGE = 0.2;
const COLD = -0.34; // the middle of the way from grass to snow, and from grass to sand
const HOT = 0.33;
const EASE = 0.2; // how wide those ways are, on the scale of warmth
const MILD = { hot: 0, cold: 0 };
// What stands for a plant where grassland dries out or freezes, so one biome grows into the next.
const DRIED = { highgrass: 'drytuft', sunflower: 'drytuft', tallgrass: 'drytuft', fern: 'drytuft', flower: 'drytuft', bush: 'thornbush', berrybush: 'thornbush', boulder: 'sandrock' };
const FROZEN = { highgrass: 'tallgrass', sunflower: 'tallgrass', fern: 'snowpile', flower: 'tallgrass', berrybush: 'cranberry', mushroom: 'twig' };

const HIGHLAND_EDGE = 0.15;
const FORD_EDGE = 0.42;
const WADE_DEPTH = 9; // px of water at the bank that can always be walked
const BANK_WIDTH = 95;

const BLOCK = CELL * 2; // rock comes in blocks
const REGION = 36; // blocks; at most one cave mouth in each square this size

/** The outline of cliffs, see rim(): the px between its points, how many there are along a chunk, and the share of rock at the edge. */
export const RIM_STEP = 4;
export const RIM_SIZE = CHUNK_PX / RIM_STEP + 3; // one point more on the near side, two on the far side
export const RIM = 0.55; // over a half, so the edge keeps inside the cells and nobody who stood free is walled in
/** How much each of the seven cells round a point counts, for the four places of a point in its cell. */
const LENS = [0, 1, 2, 3].map((k) => {
  const bell = (d) => 1 / (1 + Math.exp((-1.7 * d) / 14)); // close to the sum under a bell curve 14 px wide
  return [0, 1, 2, 3, 4, 5, 6].map((o) => bell((o - 2) * CELL - k * RIM_STEP) - bell((o - 3) * CELL - k * RIM_STEP));
});

export class WorldGen {
  constructor(seed, version = WORLD_VERSION) {
    this.version = version;
    this.old = version < 2;
    this.seedText = String(seed);
    this.seed = hashSeed(seed);
    const n = (k) => makeSimplex(this.seed + k * 7919);
    this.nRiver = n(1);
    this.nWarp = n(2);
    this.nWidth = n(3);
    this.nFord = n(4);
    this.nHigh = n(5);
    this.nForest = n(6);
    this.nCliff = n(7);
    this.nDirt = n(8);
    this.nWarm = n(9);
    this.climates = version > 2;
    this.rockCache = new Map();
    this.rims = new Map();
    this.camp = null;
    this.mouths = new Map();
    this.patches = new Map();
    this.camp = this.findCamp();
    this.rockCache.clear(); // the camp keeps rock away
    this.rims.clear();
    this.mouths.clear();
    this.patches.clear();
  }

  // --- Continuous fields, in world px -------------------------------------

  /**
   * Rivers run where this is 0. The scale is what makes them rare: about one to a region.
   * Each warp moves the line by less than a sixth of its own wave length, so a river
   * winds but never closes a loop around an island.
   */
  riverNoise(x, y) {
    if (!this.old) {
      const u = x / TILE;
      const v = y / TILE;
      const du = this.nWarp(u / 64, v / 64) * 9 + this.nWarp(u / 19 + 60, v / 19) * 2.2;
      const dv = this.nWarp(u / 64 + 31, v / 64) * 9 + this.nWarp(u / 19 + 91, v / 19) * 2.2;
      return this.nRiver((u + du) / 250, (v + dv) / 250);
    }
    return this.oldRiverNoise(x, y);
  }

  oldRiverNoise(x, y) {
    const u = x / (TILE * 78);
    const v = y / (TILE * 78);
    // Two independent warps, wide and tight, turn smooth curves into meanders.
    const du = this.nWarp(u * 2.3, v * 2.3) * 0.2 + this.nWarp(u * 7, v * 7) * 0.05;
    const dv = this.nWarp(u * 2.3 + 31, v * 2.3) * 0.2 + this.nWarp(u * 7 + 31, v * 7) * 0.05;
    return this.nRiver(u + du, v + dv);
  }

  /** Signed distance to the nearest river edge in px. Negative is water. */
  riverDistance(x, y) {
    if (this.isCave(y)) return 600;
    const h = 12;
    const n = this.riverNoise(x, y);
    const gx = (this.riverNoise(x + h, y) - n) / h;
    const gy = (this.riverNoise(x, y + h) - n) / h;
    const toCentre = Math.abs(n) / Math.max(Math.hypot(gx, gy), 1e-5);
    const half = this.old ? 88 + 26 * this.nWidth(x / 900, y / 900) : 122 + 34 * this.nWidth(x / 1300, y / 1300);
    return Math.min(toCentre - half, 600);
  }

  /** Which way the river runs at a point: [dx, dy], one px long. The same way along its whole course. */
  flow(x, y) {
    const n = this.riverNoise(x, y);
    const gx = this.riverNoise(x + 12, y) - n;
    const gy = this.riverNoise(x, y + 12) - n;
    const len = Math.hypot(gx, gy) || 1;
    return [-gy / len, gx / len];
  }

  /** Above FORD_EDGE the river is shallow enough to cross. */
  ford(x, y) {
    return this.nFord(x / (TILE * 13), y / (TILE * 13));
  }

  highland(x, y) {
    const s = TILE * (this.old ? 105 : 150);
    return this.nHigh(x / s, y / s) * 0.85 + this.nHigh(x / s * 3.7 + 40, y / s * 3.7) * 0.15;
  }

  forest(x, y) {
    if (!this.old) {
      const s = TILE * 92;
      return this.nForest(x / s, y / s) * 0.82 + this.nForest(x / s * 4 + 90, y / s * 4) * 0.2;
    }
    const s = TILE * 48;
    return this.nForest(x / s, y / s) * 0.8 + this.nForest(x / s * 4 + 90, y / s * 4) * 0.25;
  }

  /** How warm a place is, about -1..1. Uplands are colder. */
  warmth(x, y) {
    const s = TILE * 200;
    return this.nWarm(x / s, y / s) * 0.86 + this.nWarm(x / s * 5 + 40, y / s * 5) * 0.1;
  }

  /**
   * The climate of a place: {hot, cold}, both 0..1. Over a half it is desert or snow; what lies
   * between is the way there. Moist land stays green for longer. Older worlds are mild everywhere.
   */
  climate(x, y) {
    if (!this.climates || this.isCave(y)) return MILD;
    const w = this.warmth(x, y);
    if (w > HOT - EASE * 2) {
      const dry = w - this.forest(x, y) * 0.14;
      return { hot: Math.max(0, Math.min(1, (dry - HOT) / EASE + 0.5)), cold: 0 };
    }
    if (w > COLD + EASE * 2) return MILD;
    const chill = w - Math.max(0, this.highland(x, y)) * 0.12;
    return { hot: 0, cold: Math.max(0, Math.min(1, (COLD - chill) / EASE + 0.5)) };
  }

  /** Over 0 there is a frozen pond, if this is snow country. */
  pond(x, y) {
    return this.nDirt(x / 760 + 300, y / 600) * 0.86 + this.nDirt(x / 190 + 300, y / 190) * 0.1 - 0.56;
  }

  isIce(x, y) {
    return this.climates && this.pond(x, y) > 0 && this.climate(x, y).cold > 0.8 && this.riverDistance(x, y) > 60;
  }

  /** Bare earth where positive. The starting camp sits on a worn patch. */
  dirt(x, y) {
    let v = this.nDirt(x / 420, y / 420) * 0.7 + this.nDirt(x / 130 + 50, y / 130) * 0.3 - 0.55;
    if (this.camp) {
      const r = Math.hypot(x - this.camp.x, (y - this.camp.y) * 1.35);
      v = Math.max(v, 0.55 - r / 260 + this.nDirt(x / 90, y / 90) * 0.12);
    }
    return Math.max(v, this.path(x, y));
  }

  /** Narrow game trails that wind through the land: about 0.2 along the middle, falling to nothing at the sides. */
  path(x, y) {
    const n = Math.abs(this.nDirt(x / 1500 + 70, y / 1500) + this.nDirt(x / 260 + 20, y / 260) * 0.06);
    if (n > 0.075) return -1;
    const fade = this.nDirt(x / 800 + 120, y / 800); // trails come and go
    const v = 0.2 - n * 5.2 + Math.min(0, fade + 0.15);
    return v;
  }

  // --- Caves -----------------------------------------------------------------

  isCave(y) {
    return y > CAVE_Y / 2;
  }

  /** The cave mouth of a region, or null: a spot at the foot of a flat stretch of cliff, in surface coordinates. */
  mouth(rx, ry) {
    const key = `${rx},${ry}`;
    let m = this.mouths.get(key);
    if (m === undefined) {
      m = null;
      let best = 0.55; // some regions have cliffs but no cave
      for (let j = 2; j < REGION - 3; j++) {
        for (let i = 3; i < REGION - 3; i++) {
          const roll = hash2(this.seed + 40, rx * REGION + i, ry * REGION + j);
          if (roll < best && this.fitsMouth(rx * REGION + i, ry * REGION + j)) {
            best = roll;
            m = { id: `cave${key}`, x: (rx * REGION + i + 0.5) * BLOCK, y: (ry * REGION + j + 1) * BLOCK + 2 };
          }
        }
      }
      if (this.mouths.size > 4000) this.mouths.clear();
      this.mouths.set(key, m);
    }
    return m;
  }

  fitsMouth(bi, bj) {
    for (let a = -1; a <= 1; a++) {
      if (!this.isRock(bi + a, bj) || !this.isRock(bi + a, bj - 1)) return false;
      for (let b = 1; b <= 3; b++) if (this.isRock(bi + a, bj + b)) return false;
    }
    return true;
  }

  /** Nearest cave mouth to a surface point. */
  findMouth(x, y) {
    const size = REGION * BLOCK;
    let best = null;
    let bestD = Infinity;
    for (let ring = 0; ring < 9 && !(best && ring > 1 && bestD < (ring - 1) * size); ring++) {
      for (let j = -ring; j <= ring; j++) {
        for (let i = -ring; i <= ring; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
          const m = this.mouth(Math.floor(x / size) + i, Math.floor(y / size) + j);
          const d = m && Math.hypot(m.x - x, m.y - y);
          if (m && d < bestD) [best, bestD] = [m, d];
        }
      }
    }
    return best;
  }

  /** Below ground everything is rock except halls, tunnels and the way in. y is a surface coordinate. */
  computeCaveRock(x, y) {
    const size = REGION * BLOCK;
    for (let j = -1; j <= 0; j++) {
      for (let i = -1; i <= 1; i++) {
        const m = this.mouth(Math.floor(x / size) + i, Math.floor(y / size) + j);
        if (!m) continue;
        const dx = x - m.x;
        const dy = y - m.y;
        if (Math.abs(dx) < BLOCK * 2.6 && dy < 0 && dy > -BLOCK * 3) return true; // the wall the exit stands in
        if (Math.hypot(dx * 0.8, dy - 110) < 130) return false; // first hall
        if (dy > 0 && dy < 900 && Math.abs(dx - Math.sin(dy / 110) * 90) < 60) return false; // winding passage
        if (Math.hypot((dx + 120) * 0.7, dy - 640) < 170) return false; // deep hall
      }
    }
    const tunnel = this.nCliff(x / 620 + 200, y / 520) * 0.85 + this.nCliff(x / 170 + 200, y / 170) * 0.15;
    return Math.abs(tunnel) > 0.13 && this.nHigh(x / 760 + 300, y / 640) < 0.48;
  }

  // --- Yes/no questions ----------------------------------------------------

  isWater(x, y) {
    return this.riverDistance(x, y) < 0;
  }

  isDeepWater(x, y) {
    return this.riverDistance(x, y) < -WADE_DEPTH && this.ford(x, y) < FORD_EDGE;
  }

  /** Is this 16px cell part of a cliff? Cliffs are decided on the cell grid so art, sorting and collision agree. */
  isCliffCell(ci, cj) {
    const bi = ci >> 1;
    const bj = cj >> 1;
    // Rock comes in 2x2 blocks that need company both ways, so there are no thin slivers.
    return this.isRock(bi, bj)
      && (this.isRock(bi - 1, bj) || this.isRock(bi + 1, bj))
      && (this.isRock(bi, bj - 1) || this.isRock(bi, bj + 1));
  }

  /**
   * The true outline of the cliffs in a chunk: how much rock there is round each point, 0..1, every RIM_STEP px.
   * The land is rock where it is over RIM. It is the grid of cells seen through a soft lens, so the
   * corners of the cells melt into curves, and a little noise wears the straight edges. Null without rock nearby.
   * It is worked out from the cells, so worlds made before it keep the same cliffs, only rounder.
   */
  rim(cx, cy) {
    const key = `${cx},${cy}`;
    let f = this.rims.get(key);
    if (f !== undefined) return f;
    const span = CHUNK_CELLS + 8;
    const cells = new Float32Array(span * span);
    let any = false;
    for (let j = 0; j < span; j++) {
      for (let i = 0; i < span; i++) {
        if (!this.isCliffCell(cx * CHUNK_CELLS + i - 4, cy * CHUNK_CELLS + j - 4)) continue;
        cells[j * span + i] = 1;
        any = true;
      }
    }
    f = null;
    if (any) {
      const n = RIM_SIZE;
      const rows = new Float32Array(n * span);
      f = new Float32Array(n * n);
      const soften = (from, to, step, lines, stride, out) => {
        for (let line = 0; line < lines; line++) {
          for (let k = 0; k < n; k++) {
            const p = (k - 1) * RIM_STEP + 4 * CELL;
            const w = LENS[(p % CELL) / RIM_STEP];
            let sum = 0;
            for (let o = 0; o < 7; o++) sum += w[o] * from[line * stride + (Math.floor(p / CELL) + o - 3) * step];
            to[out(line, k)] = sum;
          }
        }
      };
      soften(cells, rows, 1, span, span, (line, k) => line * n + k);
      soften(rows, f, n, n, 1, (line, k) => k * n + line);
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const v = f[j * n + i];
          if (v < 0.02 || v > 0.995) continue;
          const [x, y] = [cx * CHUNK_PX + (i - 1) * RIM_STEP, cy * CHUNK_PX + (j - 1) * RIM_STEP];
          f[j * n + i] = v + (this.nCliff(x / 58 + 700, y / 58) * 0.17 + this.nCliff(x / 17 + 900, y / 17) * 0.05) * Math.min(1, v * 6, (1 - v) * 9);
        }
      }
    }
    if (this.rims.size > 160) this.rims.delete(this.rims.keys().next().value);
    this.rims.set(key, f);
    return f;
  }

  /** How much rock there is round a point: see rim(). */
  rimAt(x, y) {
    const [cx, cy] = [Math.floor(x / CHUNK_PX), Math.floor(y / CHUNK_PX)];
    const f = this.rim(cx, cy);
    if (!f) return 0;
    const u = (x - cx * CHUNK_PX) / RIM_STEP + 1;
    const v = (y - cy * CHUNK_PX) / RIM_STEP + 1;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const k = j * RIM_SIZE + i;
    const [a, b] = [u - i, v - j];
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + RIM_SIZE] * (1 - a) + f[k + RIM_SIZE + 1] * a) * b;
  }

  isRock(bi, bj) {
    const key = bi * 4194304 + bj;
    let v = this.rockCache.get(key);
    if (v === undefined) {
      v = this.computeRock((bi + 0.5) * CELL * 2, (bj + 0.5) * CELL * 2);
      if (this.rockCache.size > 60000) this.rockCache.clear();
      this.rockCache.set(key, v);
    }
    return v;
  }

  computeRock(x, y) {
    if (this.isCave(y)) return this.computeCaveRock(x, y - CAVE_Y);
    if (this.camp && Math.hypot(x - this.camp.x, y - this.camp.y) < 300) return false;
    const high = Math.min(this.highland(x, y), 0.5);
    const n = this.nCliff(x / (TILE * 12), y / (TILE * 9)) * 0.85 + this.nCliff(x / 170 + 30, y / 170) * 0.15;
    const canyon = this.climates ? Math.max(0, Math.min(0.13, (high - VALLEY_EDGE) * 1.3)) : 0; // valleys have more walls
    if (0.55 * n + 0.7 * high - 0.43 + canyon <= 0) return false;
    return this.riverDistance(x, y) > 80;
  }

  biomeAt(x, y) {
    if (this.isCave(y)) return 'cave';
    if (this.climates) {
      const { hot, cold } = this.climate(x, y);
      if (cold > 0.5) return 'snow';
      const bank = this.riverDistance(x, y) < BANK_WIDTH * 1.4;
      if (hot > 0.5) return bank ? 'oasis' : 'desert';
      if (bank) return 'riverbank';
      if (this.highland(x, y) > VALLEY_EDGE) return 'valley';
      const f = this.forest(x, y);
      return f > 0.04 ? 'forest' : f > -0.34 ? 'woodland' : 'meadow';
    }
    if (this.riverDistance(x, y) < BANK_WIDTH) return 'riverbank';
    if (this.highland(x, y) > (this.old ? HIGHLAND_EDGE : 0.27)) return 'highlands';
    const f = this.forest(x, y);
    if (this.old) return f > -0.05 ? 'forest' : 'meadow';
    return f > 0.04 ? 'forest' : f > -0.38 ? 'woodland' : 'meadow';
  }

  // --- Chunks --------------------------------------------------------------

  /** Builds the data for one chunk: cliff cells and scattered objects. */
  generateChunk(cx, cy) {
    const cliff = new Uint8Array(CHUNK_CELLS * CHUNK_CELLS);
    let hasCliff = false;
    for (let j = 0; j < CHUNK_CELLS; j++) {
      for (let i = 0; i < CHUNK_CELLS; i++) {
        if (this.isCliffCell(cx * CHUNK_CELLS + i, cy * CHUNK_CELLS + j)) {
          cliff[j * CHUNK_CELLS + i] = 1;
          hasCliff = true;
        }
      }
    }
    const objects = [];
    for (let j = 0; j < CHUNK_TILES; j++) {
      for (let i = 0; i < CHUNK_TILES; i++) {
        const o = this.objectForTile(cx * CHUNK_TILES + i, cy * CHUNK_TILES + j);
        if (o) objects.push(o);
      }
    }
    // Cave mouths above ground, and the way out right below each.
    const deep = this.isCave(cy * CHUNK_PX);
    const top = deep ? CAVE_Y : 0;
    const size = REGION * BLOCK;
    const m = this.mouth(Math.floor((cx * CHUNK_PX) / size), Math.floor((cy * CHUNK_PX - top) / size));
    if (m) { // nothing grows right in front of it
      for (let i = objects.length - 1; i >= 0; i--) {
        const o = objects[i];
        if (Math.abs(o.x - m.x) < 72 && o.y - m.y - top > -20 && o.y - m.y - top < 190) objects.splice(i, 1);
      }
    }
    if (m && Math.floor(m.x / CHUNK_PX) === cx && Math.floor((m.y + top) / CHUNK_PX) === cy) {
      objects.push({ id: m.id + (deep ? 'x' : ''), type: deep ? 'caveexit' : 'caveentrance', x: m.x, y: m.y + top, variant: 0, flip: false });
    }
    return { cx, cy, cliff, hasCliff, objects };
  }

  treeRoll(tx, ty) {
    const x = (tx + 0.5) * TILE;
    const y = (ty + 0.5) * TILE;
    const roll = hash2(this.seed + 11, tx, ty);
    const glade = this.nDirt(x / 700 + 9, y / 700) > 0.45 ? 0.25 : 1; // clearings in the forest
    const biome = this.biomeAt(x, y);
    const taiga = biome === 'snow' ? 0.3 + Math.max(0, Math.min(2.6, this.forest(x, y) * 7 + 1.4)) : 1; // forests go on under the snow
    return roll < (this.old ? TREE_CHANCE : TREES)[biome] * glade * taiga ? hash2(this.seed + 12, tx, ty) : -1;
  }

  // --- Groves and patches (version 2) -----------------------------------------------

  /** Which tree stands at a point: kinds grow in groves, with old and young ones side by side. */
  treeAt(x, y, biome, kind, age) {
    const grove = this.nWidth(x / 1700, y / 1700) + (kind - 0.5) * 0.35;
    const season = this.nWarp(x / 2300 + 200, y / 2300);
    if (biome === 'snow') return age < 0.5 ? 'frostpine' : age < 0.72 ? 'snowpine' : age < 0.9 ? 'frosttree' : 'deadpine';
    if (biome === 'oasis') return age < 0.66 ? 'palm' : 'palmyoung';
    if (biome === 'desert') return age < 0.7 ? 'baretree' : 'palmyoung';
    if (this.climates) {
      const { hot, cold } = this.climate(x, y);
      if (cold > 0.1 && kind < cold * 1.7) return age < 0.4 ? 'snowpine' : age < 0.6 ? 'frostpine' : age < 0.8 ? 'pinemedium' : 'pine';
      if (hot > 0.1 && kind < hot * 1.6) return age < 0.45 ? 'baretree' : age < 0.75 ? 'tamarisktree' : 'palmyoung';
      if (biome === 'valley' && kind < 0.4) return age < 0.3 ? 'pineyoung' : age < 0.8 ? 'pine' : 'pinemedium';
    }
    if (biome === 'highlands') {
      const cold = this.highland(x, y) + (kind - 0.5) * 0.12;
      if (cold > 0.5) return age < 0.7 ? 'snowpine' : 'baretree';
      if (age > 0.9) return 'deadpine';
      return age < 0.12 ? 'pinesapling' : age < 0.35 ? 'pineyoung' : age < 0.6 ? 'pinemedium' : 'pine';
    }
    if (biome === 'riverbank') return kind < 0.4 ? 'willow' : kind < 0.7 ? 'birch' : 'oakyoung';
    if (season > 0.52) return age < 0.72 ? 'autumntree' : age < 0.88 ? 'birch' : 'baretree';
    if (biome === 'meadow') return age < 0.25 ? 'oakyoung' : age < 0.4 ? 'hawthorn' : age < 0.6 ? 'birch' : 'oakmature';
    if (grove > 0.12) return age < 0.07 ? 'pinesapling' : age < 0.24 ? 'pineyoung' : age < 0.46 ? 'pinemedium' : age < 0.86 ? 'pine' : age < 0.97 ? 'pineancient' : 'deadpine';
    if (grove < -0.5) return age < 0.8 ? 'birch' : 'oakyoung';
    return age < 0.07 ? 'oaksapling' : age < 0.24 ? 'oakyoung' : age < 0.5 ? 'oakmature' : age < 0.9 ? 'oak' : 'oakancient';
  }

  /** The patch in a square of PATCH tiles, or null: {tx, ty, r, middle, grows}. */
  patchIn(px, py) {
    const key = `${px},${py}`;
    let p = this.patches.get(key);
    if (p !== undefined) return p;
    p = null;
    const roll = (k) => hash2(this.seed + 60 + k, px, py);
    if (roll(0) < 0.62) {
      const tx = px * PATCH + 2 + Math.floor(roll(1) * (PATCH - 4));
      const ty = py * PATCH + 2 + Math.floor(roll(2) * (PATCH - 4));
      const [x, y] = [(tx + 0.5) * TILE, (ty + 0.5) * TILE];
      const kinds = Object.values(PATCHES[this.biomeAt(x, y)]);
      let at = roll(3) * kinds.reduce((sum, k) => sum + k[0], 0);
      const kind = kinds.find((k) => (at -= k[0]) < 0);
      // Not on the camp, and not where the ground is in the way.
      if (kind && Math.hypot(x - this.camp.x, y - this.camp.y) > 420 && this.riverDistance(x, y) > 40) {
        const [, r, middle, ...grows] = kind;
        p = { tx, ty, r, middle, grows, fruit: FRUIT[Math.floor(roll(4) * FRUIT.length)] };
      }
    }
    if (this.patches.size > 6000) this.patches.clear();
    this.patches.set(key, p);
    return p;
  }

  /** The patch a tile lies in, and how far from its middle in tiles, or null. */
  patchAt(tx, ty) {
    const px = Math.floor(tx / PATCH);
    const py = Math.floor(ty / PATCH);
    for (let b = -1; b <= 1; b++) {
      for (let a = -1; a <= 1; a++) {
        const p = this.patchIn(px + a, py + b);
        const d = p ? Math.hypot(tx - p.tx, ty - p.ty) : Infinity;
        if (p && d <= p.r) return { ...p, d };
      }
    }
    return null;
  }

  objectForTile(tx, ty) {
    const r = (k) => hash2(this.seed + 20 + k, tx, ty);
    const x = Math.round((tx + 0.2 + r(1) * 0.6) * TILE);
    const y = Math.round((ty + 0.2 + r(2) * 0.6) * TILE);
    const variant = Math.floor(r(3) * 60);
    const zoned = this.climates && !this.isCave(y);
    const biome = this.biomeAt(x, y);
    const make = (type, extra) => ({ ...(zoned && { zone: biome }),  id: `${tx},${ty}`, type, x, y, variant, flip: r(4) < 0.5, ...extra });

    const d = this.riverDistance(x, y);
    if (d < 0) {
      if (this.ford(x, y) > FORD_EDGE) return r(5) < 0.4 ? make('steppingstone') : null;
      return d > -26 && r(5) < 0.4 ? make('reeds') : null;
    }
    if (d < 16) return r(5) < 0.25 ? make('reeds') : null;

    const ci = Math.floor(x / CELL);
    const cj = Math.floor(y / CELL);
    if (zoned && biome === 'snow' && this.isIce(x, y)) return null;
    if (this.isCliffCell(ci, cj)) {
      if (this.isCave(y)) return null;
      // The top of a cliff is out of reach, but should not look bare.
      const inside = [[-2, 0], [2, 0], [0, -2], [0, 2]].every(([a, b]) => this.isCliffCell(ci + a, cj + b));
      if (!inside) return null;
      if (biome === 'desert' || biome === 'oasis') return r(5) < 0.16 ? make(r(5) < 0.05 ? 'cactus' : 'drytuft', { lift: CLIFF_HEIGHT }) : null;
      const type = r(5) < 0.07 ? (biome === 'snow' ? 'frostpine' : 'pine') : r(5) < 0.2 ? 'tallgrass' : r(5) < 0.26 ? 'bush' : null;
      return type && make(type, { lift: CLIFF_HEIGHT });
    }
    for (let a = -2; a <= 2; a++) {
      if (this.isCliffCell(ci + a, cj - 1) || this.isCliffCell(ci + a, cj + 1)) return null;
    }

    const toCamp = Math.hypot(x - this.camp.x, y - this.camp.y);
    const mine = this.treeRoll(tx, ty);
    const patch = this.old || biome === 'cave' ? null : this.patchAt(tx, ty);
    if (mine >= 0 && toCamp > 210 && d > 30 && !patch) {
      let wins = true;
      for (let b = -1; b <= 1 && wins; b++) {
        for (let a = -1; a <= 1; a++) {
          if ((a || b) && this.treeRoll(tx + a, ty + b) > mine) wins = false;
        }
      }
      if (wins) {
        if (!this.old) return make(this.treeAt(x, y, biome, r(6), r(10)));
        const pineShare = biome === 'highlands' ? 0.9 : biome === 'forest' ? 0.5 + 0.45 * this.nWidth(x / 1500, y / 1500) : 0.15;
        return make(r(6) < pineShare ? 'pine' : 'oak');
      }
    }
    if (toCamp < 90) return null;
    let roll = r(7);
    if (patch) {
      if (tx === patch.tx && ty === patch.ty && patch.middle) return make(patch.middle);
      for (const [type, chance] of patch.grows) {
        // Trees and burrows keep their distance from each other.
        const apart = type !== 'fruittree' && type !== 'willow' && type !== 'burrow' && type !== 'deadpine' || ((tx + ty * 2) % 4 === 0 && patch.d > 1.5);
        if (roll < chance) return apart ? make(type === 'fruittree' ? patch.fruit : type) : null;
        roll -= chance;
      }
      return null;
    }
    if (toCamp < 300) { // enough lying around the camp to craft something straight away
      if (roll < 0.07) return make('twig');
      if (roll < 0.13) return make('stone');
      if (roll < 0.18) return make('drygrass');
      roll = r(8);
    }
    const { hot, cold } = zoned && biome !== 'desert' && biome !== 'snow' ? this.climate(x, y) : MILD;
    const turn = hot > 0 && r(11) < hot * 1.7 ? DRIED : cold > 0 && r(11) < cold * 1.7 ? FROZEN : null;
    for (const [type, chance] of this.climates && biome === 'meadow' ? PLAINS : (this.old ? SCATTER : WILD)[biome]) {
      if (roll < chance) return make(turn?.[type] ?? type);
      roll -= chance;
    }
    roll = r(9);
    const bare = biome === 'cave' ? -1 : this.dirt(x, y);
    if (bare > 0.06 || biome === 'desert' || biome === 'snow') return null; // trails stay clear
    for (const [type, chance] of [...(this.old && LATER[biome] || []), ...(bare > -0.16 ? EDGE : [])]) {
      if (roll < chance) return make(type);
      roll -= chance;
    }
    return null;
  }

  // --- Searches ------------------------------------------------------------

  /** Walks outwards from a point until test(x, y) passes. */
  searchFrom(x0, y0, test, step = TILE * 2, rings = 160) {
    for (let ring = 0; ring < rings; ring++) {
      const n = Math.max(1, ring * 6);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const x = x0 + Math.cos(a) * ring * step;
        const y = y0 + Math.sin(a) * ring * step;
        if (test(x, y)) return { x: Math.round(x), y: Math.round(y) };
      }
    }
    return null;
  }

  /** The camp is on open ground with trees around it. The river is a short walk away, never close by. */
  findCamp() {
    if (this.old) return this.oldCamp();
    if (this.climates) return this.mildCamp();
    const wet = (x, y, r, n) => { for (let k = 0; k < n; k++) if (this.isWater(x + Math.cos((k / n) * 6.283) * r, y + Math.sin((k / n) * 6.283) * r)) return true; return false; };
    const dry = (x, y) => this.riverDistance(x, y) > 400 && !wet(x, y, 380, 16) && !wet(x, y, 700, 26) && !wet(x, y, 960, 36);
    const flat = (x, y) => this.highland(x, y) < 0.05 && Math.abs(this.forest(x, y) + 0.05) < 0.16;
    return this.searchFrom(0, 0, (x, y) => flat(x, y) && dry(x, y) && (wet(x, y, 1250, 44) || wet(x, y, 1650, 56)), TILE * 5, 140)
      ?? this.searchFrom(0, 0, (x, y) => flat(x, y) && dry(x, y), TILE * 5) ?? this.oldCamp();
  }

  /** As above, in a mild place from which the desert and the snow can both be walked to. */
  mildCamp() {
    const wet = (x, y, r, n) => { for (let k = 0; k < n; k++) if (this.isWater(x + Math.cos((k / n) * 6.283) * r, y + Math.sin((k / n) * 6.283) * r)) return true; return false; };
    const mild = (x, y) => Math.abs(this.warmth(x, y)) < 0.13 && this.highland(x, y) < 0.05 && Math.abs(this.forest(x, y) + 0.05) < 0.18;
    const dry = (x, y) => this.riverDistance(x, y) > 400 && !wet(x, y, 380, 16) && !wet(x, y, 700, 26) && !wet(x, y, 960, 36);
    const near = (x, y) => {
      const found = new Set();
      for (const r of [3600, 5400, 7200]) for (let k = 0; k < 20; k++) found.add(this.biomeAt(x + Math.cos(k * 0.314) * r, y + Math.sin(k * 0.314) * r));
      return found.has('desert') && found.has('snow');
    };
    const river = (x, y) => wet(x, y, 1250, 44) || wet(x, y, 1650, 56);
    return this.searchFrom(0, 0, (x, y) => mild(x, y) && dry(x, y) && river(x, y) && near(x, y), TILE * 6, 260)
      ?? this.searchFrom(0, 0, (x, y) => mild(x, y) && dry(x, y) && near(x, y), TILE * 6, 260)
      ?? this.searchFrom(0, 0, (x, y) => mild(x, y) && dry(x, y), TILE * 6) ?? this.oldCamp();
  }

  oldCamp() {
    const dry = (x, y) => this.riverDistance(x, y) > 200 && this.highland(x, y) < 0.05;
    return this.searchFrom(0, 0, (x, y) => dry(x, y) && this.riverDistance(x, y) < 330 && this.forest(x, y) > 0.05)
      ?? this.searchFrom(0, 0, dry) ?? { x: 0, y: 0 };
  }

  /** Is there such land in worlds of this version? */
  has(biome) {
    const { since = 1, until = 99 } = BIOMES[biome];
    return this.version >= since && this.version <= until;
  }

  findBiome(biome, x0, y0) {
    if (!this.has(biome)) return null;
    const half = CHUNK_PX / 3;
    return this.searchFrom(x0, y0, (x, y) => this.biomeAt(x, y) === biome
      && !this.isWater(x, y)
      && !this.isCliffCell(Math.floor(x / CELL), Math.floor(y / CELL))
      && (biome === 'riverbank' || biome === 'oasis' || this.biomeAt(x + half, y) === biome && this.biomeAt(x - half, y) === biome));
  }
}
