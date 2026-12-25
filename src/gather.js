// What can be chopped and mined: tool, effort and yield. No DOM, no canvas.
export const TOOLS = { axe: 'a stone axe', pickaxe: 'a stone pickaxe' };

const tree = {
  verb: 'Chop', tool: 'axe', hits: 6, seconds: 0.5, stamina: 6, chips: '#b98a58',
  drops: [['firewood', 3], ['twig', 2], ['bark', 2]],
  // what bare hands can get, once
  bare: { verb: 'Strip bark from', seconds: 1.6, stamina: 10, drops: [['bark', 1], ['twig', 1]] },
};

// What can be picked from a tree once, before anything else is done to it, whatever is in the hand.
const pick = (item, n) => ({ verb: 'Pick from', seconds: 1.2, stamina: 4, drops: [[item, n]] });
export const REGROWS = 48; // hours until it can be picked again

export const GATHER = {
  oak: { ...tree, name: 'tree' },
  pine: { ...tree, name: 'pine' },
  pinesapling: { ...tree, name: 'young pine', hits: 1, drops: [['twig', 1]], bare: { ...tree.bare, verb: 'Pull up', drops: [['twig', 1]], clears: true } },
  pineyoung: { ...tree, name: 'young pine', hits: 3, drops: [['firewood', 1], ['twig', 2]] },
  pinemedium: { ...tree, name: 'pine', hits: 5, drops: [['firewood', 2], ['twig', 2], ['bark', 1], ['pinecone', 1, 0.5]] },
  pineancient: { ...tree, name: 'ancient pine', hits: 10, drops: [['firewood', 6], ['twig', 3], ['bark', 3], ['pinecone', 2]] },
  snowpine: { ...tree, name: 'snowy pine', drops: [['firewood', 3], ['twig', 2], ['bark', 1], ['pinecone', 1]] },
  deadpine: { ...tree, name: 'dead pine', hits: 4, drops: [['firewood', 3], ['twig', 3]], bare: { ...tree.bare, verb: 'Break twigs off', drops: [['twig', 2]] } },
  oaksapling: { ...tree, name: 'young oak', hits: 1, drops: [['twig', 1]], bare: { ...tree.bare, verb: 'Pull up', drops: [['twig', 1]], clears: true } },
  oakyoung: { ...tree, name: 'young oak', hits: 3, drops: [['firewood', 1], ['twig', 2]] },
  oakmature: { ...tree, name: 'oak', drops: [['firewood', 3], ['twig', 2], ['bark', 1], ['acorn', 2, 0.6]] },
  oakancient: { ...tree, name: 'ancient oak', hits: 11, drops: [['firewood', 7], ['twig', 4], ['bark', 4], ['acorn', 4]] },
  birch: { ...tree, name: 'birch', hits: 5, drops: [['firewood', 2], ['twig', 2], ['bark', 3]] },
  willow: { ...tree, name: 'willow', drops: [['firewood', 2], ['twig', 4], ['fiber', 2]] },
  hawthorn: { ...tree, name: 'hawthorn', hits: 4, drops: [['firewood', 2], ['twig', 2]], first: pick('redberry', 4) },
  autumntree: { ...tree, name: 'autumn tree' },
  baretree: { ...tree, name: 'bare tree', hits: 5, drops: [['firewood', 3], ['twig', 3]], bare: { ...tree.bare, verb: 'Break twigs off', drops: [['twig', 2]] } },
  appletree: { ...tree, name: 'apple tree', first: pick('apple', 4) },
  peartree: { ...tree, name: 'pear tree', first: pick('pear', 4) },
  cherrytree: { ...tree, name: 'cherry tree', first: pick('cherry', 5) },
  hazeltree: { ...tree, name: 'hazel tree', first: pick('hazelnut', 5) },
  hivetree: { ...tree, name: 'bee tree', hits: 11, drops: [['firewood', 7], ['twig', 4], ['bark', 4], ['acorn', 4]], first: { ...pick('honeycomb', 2), verb: 'Take the honey from', seconds: 2.4 } },
  felledtree: { ...tree, name: 'felled tree', hits: 5, drops: [['firewood', 4], ['twig', 3], ['bark', 2]], bare: { ...tree.bare, verb: 'Break twigs off', drops: [['twig', 3]] } },
  mosslog: { ...tree, name: 'mossy log', hits: 3, drops: [['firewood', 2], ['bark', 1], ['mushroom', 1, 0.3]] },
  oldstump: { ...tree, name: 'old stump', hits: 3, drops: [['firewood', 1], ['twig', 1], ['mushroom', 1, 0.5]] },
  roots: { ...tree, name: 'old roots', hits: 2, drops: [['twig', 3], ['fiber', 1]] },
  log: { ...tree, name: 'fallen log', hits: 3, drops: [['firewood', 2], ['bark', 1]] },
  boulder: {
    name: 'boulder', verb: 'Mine', tool: 'pickaxe', hits: 5, seconds: 0.55, stamina: 7, chips: '#8d96a6',
    drops: [['stone', 3], ['flint', 1, 0.6], ['pyrite', 1, 0.25]],
    // found only by a pickaxe of at least this level: [level, item, amount, chance]
    ores: [[1, 'copperore', 1, 0.4], [1, 'tinore', 1, 0.25], [3, 'ironore', 2, 0.5], [3, 'coal', 2, 0.4], [4, 'saltpeter', 1, 0.3]],
  },
  flintvein: {
    name: 'flint rock', verb: 'Mine', tool: 'pickaxe', hits: 5, seconds: 0.55, stamina: 7, chips: '#c9d2dc',
    drops: [['flint', 3], ['stone', 1], ['pyrite', 1, 0.35]],
    ores: [[1, 'copperore', 2, 0.6], [1, 'tinore', 2, 0.4], [3, 'ironore', 3, 0.7], [3, 'coal', 2, 0.6], [4, 'saltpeter', 2, 0.6]],
    bare: { verb: 'Pry a shard from', seconds: 1.6, stamina: 10, drops: [['flint', 1]] },
  },
};

const fruit = { ...pick('cactusfruit', 2), verb: 'Pick fruit from', seconds: 1.6 };
Object.assign(GATHER, {
  cactus: { ...tree, name: 'cactus', hits: 4, chips: '#7da34a', drops: [['fiber', 3], ['cactusfruit', 1]], first: fruit },
  cactusyoung: { ...tree, name: 'small cactus', hits: 2, chips: '#7da34a', drops: [['fiber', 1], ['cactusfruit', 1]], bare: null },
  barrelcactus: { ...tree, name: 'barrel cactus', hits: 2, chips: '#7da34a', drops: [['fiber', 2]], first: { ...fruit, drops: [['cactusfruit', 1]] } },
  palm: { ...tree, name: 'palm', hits: 5, drops: [['firewood', 2], ['fiber', 3], ['bark', 1]], first: pick('dates', 4) },
  palmyoung: { ...tree, name: 'young palm', hits: 3, drops: [['firewood', 1], ['fiber', 2]] },
  tamarisktree: { ...tree, name: 'tamarisk', hits: 3, drops: [['firewood', 1], ['twig', 3], ['salt', 1, 0.6]] },
  frostpine: { ...tree, name: 'frosted pine', hits: 5, drops: [['firewood', 3], ['twig', 2], ['bark', 1], ['pinecone', 1]] },
  frosttree: { ...tree, name: 'frozen tree', hits: 4, drops: [['firewood', 2], ['twig', 3]], bare: { ...tree.bare, verb: 'Break twigs off', drops: [['twig', 2]] } },
  sandrock: { ...GATHER.boulder, name: 'desert rock', chips: '#c79a63', drops: [['stone', 2], ['sandstone', 1], ['flint', 1, 0.5]] },
  sandstone: { ...GATHER.boulder, name: 'sandstone', hits: 8, chips: '#d08a4c', drops: [['sandstone', 5], ['salt', 1, 0.5]] },
  houdoo: { ...GATHER.boulder, name: 'sandstone pillar', hits: 7, chips: '#d08a4c', drops: [['sandstone', 4], ['salt', 1, 0.5]] },
  shale: { ...GATHER.boulder, name: 'shale', hits: 4, chips: '#5a5d68', drops: [['stone', 3], ['flint', 1, 0.6]], ores: [[1, 'coal', 1, 0.4], [3, 'coal', 2, 0.7]] },
  ironvein: { ...GATHER.flintvein, name: 'ore vein', chips: '#b5713a', drops: [['stone', 2]], bare: null, ores: [[1, 'copperore', 3, 0.8], [1, 'tinore', 2, 0.6], [3, 'ironore', 4], [3, 'coal', 1, 0.6]] },
  geode: { ...GATHER.flintvein, name: 'crystal', chips: '#a98fe0', drops: [['quartz', 2], ['stone', 1]], ores: [], bare: { ...GATHER.flintvein.bare, verb: 'Break a piece off', drops: [['quartz', 1]] } },
});
GATHER.mossboulder = { ...GATHER.boulder, name: 'mossy boulder' };

// A grown tree falls whole: its firewood lies there as a trunk to be cut up, and the stump stays to be dug out.
const SMALL = ['cactus', 'cactusyoung', 'barrelcactus', 'palmyoung', 'pinesapling', 'oaksapling', 'pineyoung', 'oakyoung', 'log', 'felledtree', 'mosslog', 'oldstump', 'roots'];
for (const [type, g] of Object.entries(GATHER)) if (g.tool === 'axe' && !SMALL.includes(type)) g.falls = true;
for (const type of ['pine', 'pinemedium', 'pineancient', 'snowpine', 'deadpine', 'frostpine']) GATHER[type].drops = [...GATHER[type].drops, ['resin', type === 'pineancient' ? 3 : 1, 0.5]];
GATHER.trunk = { ...tree, name: 'felled trunk', hits: 2, seconds: 0.45, stamina: 4, drops: [['firewood', 3]], bare: { ...tree.bare, seconds: 1.4, drops: [['bark', 1]] } };
GATHER.stump = { ...tree, name: 'stump', hits: 3, drops: [['firewood', 1], ['twig', 1]], bare: null };

const EFFORT = [1, 1, 0.83, 0.66, 0.5, 0.4]; // share of the strikes a tool of each level needs

const MORE = [0, 0, 0, 0.2, 0.4, 0.75]; // chance of one more of the main thing, by the level of the tool

/**
 * The job a player with these tools can do on an object, or {needs: tool} if none.
 * toolLevel(kind) is the best tool in the bag, 0 for none.
 */
export function jobFor(type, toolLevel, stripped) {
  const g = GATHER[type];
  const level = Number(toolLevel(g.tool));
  if (g.first && !stripped) return { ...g.first, name: g.name, chips: g.chips, hits: 1, strips: true };
  if (level) {
    const ores = (g.ores ?? []).filter(([from]) => level >= from).map(([, ...drop]) => drop);
    return { ...g, bare: null, usesTool: g.tool, hits: Math.ceil(g.hits * EFFORT[level]), drops: [...g.drops, ...(MORE[level] ? [[g.drops[0][0], 1, MORE[level]]] : []), ...ores], strips: false };
  }
  if (g.bare && !stripped) return { ...g.bare, name: g.name, chips: g.chips, hits: 1, strips: !g.bare.clears };
  return { needs: g.tool, name: g.name };
}

/** [item, amount, chance = 1] rows -> what this one gave. */
export function rollDrops(drops, rng = Math.random) {
  return drops.filter(([, , chance = 1]) => rng() < chance).map(([item, n]) => [item, n]);
}

/**
 * What the land adds to a job: [core biome, tool or 'hunt', item, amount, chance].
 * Forests give more timber and resin, valleys clay and quartz, deserts salt, and cold makes thick pelts.
 */
export const LAND_GIVES = [
  ['forest', 'axe', 'resin', 1, 0.3], ['forest', 'axe', 'firewood', 1, 0.35],
  ['valleys', 'pickaxe', 'clay', 1, 0.35], ['valleys', 'pickaxe', 'quartz', 1, 0.12],
  ['desert', 'pickaxe', 'salt', 1, 0.3],
  ['snow', 'hunt', 'pelt', 1, 0.8],
];
export const landGives = (core, work) => LAND_GIVES.filter(([c, w]) => c === core && w === work).map(([, , ...drop]) => drop);
