import { newFire } from './fire.js';
import { ITEMS } from './items.js';

// Everything that can stand in the world. `solid` is the collision radius in px;
// `sprite` names an art set in sprites.js or a cut-out in the atlas.
// A later phase adds a row here and a placement rule in worldGen.js.
// use: what the action button does here: 'gather', 'fire' or 'cave'.
// make: extra state for a newly placed one.
// Buildings (use: 'building') can also have
//   station   what recipes call it          store   how many stacks it holds
//   rest      {health, warmth} from a rest; it also keeps rain and cold off
//   beds      how many people can live there; with a rest it is a home, see homes.js
//   grows     {item, n, seconds}            fear    how far wolves stay away
//   heat      {reach, rate} warmth it gives light   how far it shines, glow its kind in LIGHTS
//   also      other stations it can do the work of
//   looks     [age, sprite], ...: the picture from that age on
//   door      px to each side of its middle where people, but not beasts, walk through
//   site      where it may stand, see build.js: 'grid', 'shore', 'river', 'track' or 'cross'
//   empty     its picture once it was picked, until it has grown back
//   own       drawn by ageBuildings.js instead of as one sprite
//   lift      px its picture reaches below its foot, for houses seen from a corner
export const OBJECTS = {
  oak: { sprite: 'oak', picked: 'stump', variants: 4, solid: 17, shadow: 62, tall: true, use: 'gather' },
  pine: { sprite: 'pine', picked: 'stump', variants: 4, solid: 13, shadow: 44, tall: true, use: 'gather' },
  boulder: { sprite: 'boulder', variants: 4, solid: 26, shadow: 34, use: 'gather' },
  flintvein: { sprite: 'flintvein', variants: 2, solid: 22, shadow: 28, use: 'gather' },
  log: { sprite: 'log', variants: 2, solid: 26, shadow: 40, use: 'gather' },
  bush: { sprite: 'bush', variants: 3, solid: 0, shadow: 24 },
  berrybush: { sprite: 'berrybush', picked: 'bush', variants: 2, solid: 0, shadow: 24, item: 'redberry', amount: 3 },
  fern: { sprite: 'fern', variants: 3, solid: 0, shadow: 0 },
  tallgrass: { sprite: 'tallgrass', variants: 4, solid: 0, shadow: 0 },
  flower: { sprite: 'flower', variants: 4, solid: 0, shadow: 0 },
  reeds: { sprite: 'reeds', variants: 3, solid: 0, shadow: 0 },
  steppingstone: { sprite: 'steppingstone', variants: 3, solid: 0, shadow: 0, flat: true },
  campfire: { solid: 20, shadow: 34, use: 'fire', make: newFire }, // drawn by its state, see fire.js
  caveentrance: { sprite: 'cave_mouth', solid: 0, shadow: 0, use: 'cave' },
  caveexit: { sprite: 'cave_exit', solid: 0, shadow: 0, use: 'cave', light: 170 },
  grave: { sprite: 'grave', solid: 9, shadow: 14 },
  // Things lying on the ground, waiting to be picked up.
  twig: { item: 'twig', sprite: 'twig_ground', solid: 0, shadow: 11 },
  stone: { item: 'stone', sprite: 'stone_ground', solid: 0, shadow: 11 },
  flint: { item: 'flint', sprite: 'flint_ground', solid: 0, shadow: 10 },
  drygrass: { item: 'drygrass', extra: 'fiber', sprite: 'drygrass_ground', solid: 0, shadow: 10 },
  mushroom: { item: 'mushroom', sprite: 'mushroom_ground', solid: 0, shadow: 10 },
  herb: { item: 'herb', sprite: 'herb_ground', solid: 0, shadow: 10 },
  clay: { item: 'clay', sprite: 'clay_ground', solid: 0, shadow: 11 },
  blueberry: { item: 'blueberry', sprite: 'blueberry_ground', solid: 0, shadow: 10 },
  redberry: { item: 'redberry', sprite: 'redberry_ground', solid: 0, shadow: 10 },
  fiber: { item: 'fiber', sprite: 'fiber_ground', solid: 0, shadow: 11 },
  pelt: { item: 'pelt', sprite: 'pelt_ground', solid: 0, shadow: 12 },
  bone: { item: 'bone', sprite: 'bone_ground', solid: 0, shadow: 10 },
  bark: { item: 'bark', sprite: 'bark_ground', solid: 0, shadow: 12 },
  torch: { item: 'torch', sprite: 'torch_ground', solid: 0, shadow: 10 },
  unlitTorch: { item: 'unlitTorch', sprite: 'torch_unlit', solid: 0, shadow: 10 },
  pyrite: { item: 'pyrite', sprite: 'pyrite_ground', solid: 0, shadow: 10 },
  plank: { item: 'plank', sprite: 'plank_ground', solid: 0, shadow: 11 },
  firewood: { item: 'firewood', sprite: 'firewood_ground', solid: 0, shadow: 14 },
  rawmeat: { item: 'rawmeat', sprite: 'rawmeat_ground', solid: 0, shadow: 12 },
  cookedmeat: { item: 'cookedmeat', sprite: 'cookedmeat_ground', solid: 0, shadow: 10 },
  burntmeat: { item: 'burntmeat', sprite: 'burntmeat_ground', solid: 0, shadow: 10 },
  axe: { item: 'axe', sprite: 'axe_ground', solid: 0, shadow: 11 },
  pickaxe: { item: 'pickaxe', sprite: 'pickaxe_ground', solid: 0, shadow: 11 },
  woodspear: { item: 'woodspear', sprite: 'woodspear_ground', solid: 0, shadow: 11 },
  flintspear: { item: 'flintspear', sprite: 'flintspear_ground', solid: 0, shadow: 11 },
};

// Trees of all ages and kinds. `like` says which of the two it moves, sheds and is worked as.
const wood = (sprite, like, solid, shadow, more = {}) => ({ sprite, like, picked: 'stump', solid, shadow, tall: true, use: 'gather', ...more });

Object.assign(OBJECTS, {
  pinesapling: { sprite: 'pine_sapling', like: 'pine', solid: 0, shadow: 10, use: 'gather' },
  pineyoung: wood('pine_young', 'pine', 8, 24),
  pinemedium: wood('pine_medium', 'pine', 11, 36),
  pineancient: wood('pine_ancient', 'pine', 18, 48),
  snowpine: wood('pine_snow', 'pine', 12, 38),
  deadpine: wood('pine_dead', 'baretree', 13, 26),
  oaksapling: { sprite: 'oak_sapling', like: 'oak', solid: 0, shadow: 10, use: 'gather' },
  oakyoung: wood('oak_young', 'oak', 8, 26),
  oakmature: wood('oak_mature', 'oak', 15, 54),
  oakancient: wood('oak_ancient', 'oak', 26, 66),
  birch: wood('birch', 'oak', 9, 36),
  willow: wood('willow', 'oak', 15, 50),
  hawthorn: wood('hawthorn', 'oak', 11, 38, { empty: 'hawthorn_picked' }),
  autumntree: wood('autumn', 'autumntree', 12, 40),
  baretree: wood('bare', 'baretree', 14, 28),
  appletree: wood('apple_tree', 'oak', 12, 44, { empty: 'apple_tree_picked' }),
  peartree: wood('pear_tree', 'oak', 11, 36, { empty: 'pear_tree_picked' }),
  cherrytree: wood('cherry_tree', 'cherrytree', 11, 40, { empty: 'cherry_tree_picked' }),
  hazeltree: wood('hazel_tree', 'oak', 10, 40, { empty: 'hazel_tree_picked' }),
  hivetree: wood('hivetree', 'oak', 26, 66, { empty: 'oak_ancient' }),
  stump: { sprite: 'stump', variants: 3, solid: 0, shadow: 20, use: 'gather' },
  trunk: { sprite: 'log', like: 'log', variants: 2, solid: 0, shadow: 40, use: 'gather' },
  // What the forest leaves lying about.
  felledtree: { sprite: 'tree_felled', like: 'log', solid: 34, shadow: 60, use: 'gather' },
  mosslog: { sprite: 'mosslog', like: 'log', solid: 24, shadow: 32, use: 'gather' },
  oldstump: { sprite: 'oldstump', like: 'log', solid: 18, shadow: 26, use: 'gather' },
  roots: { sprite: 'roots', like: 'log', solid: 18, shadow: 26, use: 'gather' },
  mossboulder: { sprite: 'boulder_moss', like: 'boulder', solid: 24, shadow: 30, use: 'gather' },
  driftwood: { sprite: 'driftwood', item: 'firewood', solid: 0, shadow: 18 },
  fairyring: { sprite: 'fairyring', item: 'mushroom', amount: 4, solid: 0, shadow: 0 },
  // Where animals live. Rabbits and birds come out of these, see animals.js.
  burrow: { sprite: 'burrow', solid: 0, shadow: 0 },
  nest: { sprite: 'nest_eggs', item: 'egg', amount: 2, solid: 0, shadow: 12 },
  anthill: { sprite: 'anthill', solid: 20, shadow: 30 },
  // Signs of people who were here before.
  cairn: { sprite: 'cairn', solid: 16, shadow: 24 },
  monolith: { sprite: 'monolith', solid: 14, shadow: 22 },
});

// What grows and stands in deserts, valleys and snow.
Object.assign(OBJECTS, {
  cactus: { sprite: 'cactus', variants: 2, solid: 12, shadow: 26, tall: true, use: 'gather' },
  cactusyoung: { sprite: 'cactus_2', like: 'cactus', solid: 9, shadow: 18, use: 'gather' },
  prickly: { sprite: 'prickly', variants: 2, item: 'cactusfruit', amount: 2, solid: 0, shadow: 18 },
  barrelcactus: { sprite: 'barrelcactus', like: 'cactus', solid: 14, shadow: 24, use: 'gather' },
  agave: { sprite: 'agave', like: 'bush', item: 'fiber', amount: 2, solid: 0, shadow: 24 },
  aloe: { sprite: 'aloe', like: 'fern', item: 'herb', solid: 0, shadow: 16 },
  tumbleweed: { sprite: 'tumbleweed', variants: 2, item: 'drygrass', amount: 2, solid: 0, shadow: 20 },
  thornbush: { sprite: 'thornbush', like: 'bush', item: 'twig', amount: 2, solid: 0, shadow: 20 },
  tamarisk: { sprite: 'tamarisk', like: 'bush', solid: 0, shadow: 26 },
  highgrass: { sprite: 'grass_tall', like: 'tallgrass', solid: 0, shadow: 0 },
  sunflower: { sprite: 'sunflower', like: 'flower', solid: 0, shadow: 10 },
  drytuft: { sprite: 'drytuft', like: 'tallgrass', solid: 0, shadow: 0 },
  palm: wood('palm', 'palm', 11, 34, { variants: 2 }),
  palmyoung: wood('palm_2', 'palm', 8, 20),
  tamarisktree: wood('tamarisk', 'oak', 10, 28),
  sandrock: { sprite: 'sandrock', like: 'boulder', solid: 30, shadow: 40, use: 'gather' },
  sandstone: { sprite: 'sandstoneset', like: 'boulder', variants: 4, solid: 42, shadow: 48, tall: true, use: 'gather' },
  houdoo: { sprite: 'houdoo', like: 'boulder', solid: 34, shadow: 40, tall: true, use: 'gather' },
  ribs: { sprite: 'ribs', item: 'bone', amount: 4, solid: 0, shadow: 24 },
  ironvein: { sprite: 'ironvein', like: 'flintvein', solid: 22, shadow: 28, use: 'gather' },
  geode: { sprite: 'geode', like: 'flintvein', solid: 18, shadow: 24, use: 'gather' },
  shale: { sprite: 'shale', like: 'boulder', solid: 28, shadow: 38, use: 'gather' },
  claypile: { sprite: 'claypile', item: 'clay', amount: 4, solid: 0, shadow: 24 },
  snowpile: { sprite: 'snowpile', solid: 0, shadow: 28 },
  cranberry: { sprite: 'cranberry', item: 'cranberry', amount: 2, solid: 0, shadow: 14 },
  frostpine: wood('frostpine', 'pine', 11, 34),
  frosttree: wood('frosttree', 'baretree', 10, 26),
});

const building = (sprite, solid, shadow, more = {}) => ({ sprite, solid, shadow, use: 'building', ...more });
const store = (n) => ({ store: n, make: () => ({ slots: Array(n).fill(null) }) });

Object.assign(OBJECTS, {
  leanto: building('leanto', 42, 56, { beds: 3, rest: { health: 15, warmth: 65 } }),
  tanningframe: building('tanningframe', 22, 30, { station: 'tanningframe' }),
  dryingrack: building('dryingrack', 26, 38, { station: 'dryingrack' }),
  basket: building('fiberbasket', 18, 24, store(10)),
  kiln: building('kiln', 28, 40, { station: 'kiln', light: 120, glow: 'kiln' }),
  smelter: building('smelter', 34, 46, { tall: true, station: 'smelter', light: 160, glow: 'forge' }),
  forge: building('forge', 56, 74, { tall: true, station: 'forge', light: 170, glow: 'forge' }),
  cart: building('cart', 46, 58, store(30)),
  gate: building('gate', 72, 78, { door: 20 }),
  windmill: building('windmill', 40, 50, { tall: true, station: 'windmill', also: ['millstone'] }),
  watchtower: building('watchtower', 38, 48, { tall: true, beds: 4, rest: { health: 25, warmth: 75 }, fear: 260 }),
  printingpress: building('printingpress', 26, 34, { station: 'printingpress' }),
  cannon: building('cannon', 28, 36, { fear: 340 }),
  steamengine: building('steamengine', 34, 44, { station: 'steamengine' }),
  coalcart: building('coalcart', 30, 38, store(20)),
  factory: building('factory', 40, 50, { tall: true, station: 'factory' }),
  generator: building('generator', 24, 32, { station: 'generator', light: 260, glow: 'lantern', heat: { reach: 130, rate: 3 } }),
  solarpanel: building('solarpanel', 24, 34, { light: 240, glow: 'lantern' }),
  windturbine: building('windturbine', 14, 24, { light: 300, glow: 'lantern', heat: { reach: 150, rate: 3 } }),
  growtray: building('growtray', 30, 40, { grows: { item: 'blueberry', n: 5, seconds: 120 }, make: () => ({ wait: 120 }) }),
  greenhouse: building('greenhouse', 52, 62, { beds: 8, rest: { health: 40, warmth: 100 }, light: 200, glow: 'lantern', heat: { reach: 120, rate: 4 } }),
});

Object.assign(OBJECTS, {
  hut: building('house1', 50, 62, { tall: true, beds: 5, rest: { health: 30, warmth: 90 }, looks: [[0, 'house1'], [3, 'house3'], [4, 'house4'], [6, 'house6'], [7, 'house7']], light: 130, glow: 'lantern' }),
  granary: building('raisedgranary', 34, 44, { tall: true, ...store(30) }),
  farmplot: building('field_bare', 0, 0, { own: true, make: () => ({ crop: null, grown: 0, wet: 0, fed: 0 }) }),
  pen: building('trough', 0, 0, { own: true, make: () => ({ since: 0 }) }),
  palisade: building('palisade_x', 28, 0, { own: true, site: 'grid', fear: 40 }),
  palisadegate: building('palisadegate', 28, 0, { own: true, site: 'grid', door: 20 }),
  stonewall: building('stonewall_x', 28, 0, { own: true, site: 'grid', fear: 60 }),
  blastfurnace: building('blastfurnace', 38, 50, { tall: true, station: 'blastfurnace', also: ['smelter'], light: 200, glow: 'forge' }),
  waterwheel: building('granary', 40, 50, { tall: true, own: true, site: 'shore', station: 'waterwheel', also: ['windmill', 'millstone'], make: () => ({ side: 1 }) }),
  bridge: building('bridge_wood_x', 0, 0, { own: true, site: 'cross' }),
  well: building('well', 24, 30),
  market: building('market', 40, 50),
  castle: building('castle', 74, 84, { tall: true, beds: 12, fear: 420, rest: { health: 50, warmth: 95 }, light: 220, glow: 'torch' }),
  caravel: building('caravel', 0, 0, { own: true, site: 'river', make: () => ({ away: 0 }) }),
  rail: building('rail', 0, 0, { own: true, site: 'grid' }),
  locomotive: building('locomotive', 0, 0, { own: true, site: 'track' }),
  laboratory: building('laboratory', 48, 60, { tall: true, station: 'laboratory', light: 220, glow: 'lantern' }),
});

// Workshops, defences and comforts from the Middle Ages pack.
Object.assign(OBJECTS, {
  millstone: building('millstone', 30, 38, { station: 'millstone' }),
  loom: building('loom', 28, 36, { station: 'loom' }),
  bakeoven: building('bakeoven', 32, 42, { station: 'bakeoven', light: 130, glow: 'lit', heat: { reach: 100, rate: 3 } }),
  brewvat: building('brewvat', 34, 44, { station: 'brewvat' }),
  smithy: building('smithy', 40, 50, { station: 'forge', also: ['smelter'], light: 170, glow: 'forge' }),
  hivebox: building('hivebox', 16, 22, { grows: { item: 'honeycomb', n: 2, seconds: 200 }, make: () => ({ wait: 200 }) }),
  chest: building('timberchest', 26, 32, store(20)),
  standtorch: building('standtorch', 6, 12, { light: 210, glow: 'torch', fear: 105 }),
  brazier: building('brazier', 14, 20, { light: 260, glow: 'torch', fear: 170, heat: { reach: 120, rate: 4 } }),
  workbench: building('workbench', 27, 34, { station: 'workbench' }),
  channel: building('channel', 0, 0, { own: true, site: 'grid' }),
  spikes: building('spikes', 32, 36, { fear: 90 }),
  tower: building('tower', 34, 44, { tall: true, beds: 4, rest: { health: 30, warmth: 85 }, fear: 320 }),
  gatehouse: building('gatehouse', 78, 84, { tall: true, door: 24, fear: 220 }),
  ballista: building('ballista', 30, 38, { fear: 300 }),
  trebuchet: building('trebuchet', 36, 46, { fear: 380 }),
  fountain: building('fountain', 36, 44),
});

// Stores of each age, see storage.js, and what belongs to a farm.
Object.assign(OBJECTS, {
  pitcache: building('pitcache', 34, 0, store(14)),
  amphorarack: building('amphorarack', 32, 38, store(16)),
  ironcrate: building('ironcrate', 26, 32, store(26)),
  stonevault: building('stonevault', 58, 68, { tall: true, light: 150, glow: 'torch', ...store(40) }),
  barn: building('barn', 74, 84, { tall: true, beds: 0, ...store(60) }),
  compostheap: building('compostheap', 28, 32, { station: 'compostheap' }),
  scarecrow: building('scarecrow_farm', 6, 18),
  feedtrough: building('feedtrough', 22, 26, { own: true, ...store(4) }),
  watertrough: building('waterlog', 24, 28, { own: true, make: () => ({ level: 0 }) }),
  livestockshed: building('livestockshed', 44, 56, { tall: true }),
  tradingpost: building('tradingpost', 70, 78, { tall: true, looks: [[0, 'tradingpost'], [4, 'tradingpost_slate']], light: 120, glow: 'torch' }),
  henhouse: building('henhouse', 32, 40, { tall: true, make: () => ({ since: 0 }) }),
  fence: building('fence_x', 28, 0, { own: true, site: 'grid' }),
  fencegate: building('fencegate', 28, 0, { own: true, site: 'grid', door: 20 }),
});

// The Bronze, Iron and Middle Ages at their best, as drawn in assets/eras.png.
Object.assign(OBJECTS, {
  longhouse: building('longhouse', 70, 84, { tall: true, beds: 8, rest: { health: 35, warmth: 95 }, light: 130, glow: 'lantern' }),
  sentrytower: building('sentrytower', 34, 42, { tall: true, beds: 2, rest: { health: 20, warmth: 55 }, fear: 240 }),
  anvil: building('anvil', 20, 28, { station: 'forge' }),
  grindstone: building('grindstone', 24, 32),
  keep: building('keep', 72, 86, { tall: true, beds: 10, fear: 360, rest: { health: 45, warmth: 100 }, light: 190, glow: 'torch' }),
  bakery: building('bakery', 60, 72, { tall: true, beds: 3, station: 'bakeoven', light: 150, glow: 'lit', heat: { reach: 120, rate: 3 }, rest: { health: 30, warmth: 95 } }),
});

// Where a village meets. The plaza is a fire with logs round it that the people keep burning: fuel is its wood in seconds.
Object.assign(OBJECTS, {
  plaza: building('plaza', 30, 0, { own: true, station: 'fire', light: 330, glow: 'lit', fear: 210, heat: { reach: 175, rate: 5 }, make: () => ({ fuel: 300 }) }),
  caravanstop: building('caravanstop', 56, 68, { tall: true, light: 110, glow: 'torch' }),
});

// Traps, and what stands at the places one can find: see places.js. fixed: it cannot be taken down.
Object.assign(OBJECTS, {
  snare: building('snare', 0, 0, { make: () => ({ bait: null, held: null }) }),
  deadfall: building('deadfall', 0, 24, { make: () => ({ bait: null, held: null }) }),
  ruinstone: building('markerstone', 24, 34, { fixed: true, name: 'Carved stone' }),
  urn: { sprite: 'amphora', solid: 14, shadow: 20 },
  oldbones: { sprite: 'skull', item: 'bone', amount: 3, solid: 0, shadow: 0 },
  strandedtent: { sprite: 'tent', solid: 44, shadow: 0 },
  waymark: { sprite: 'trailmarker', solid: 8, shadow: 14 },
});

// Every other item can lie on the ground as itself.
for (const [id, item] of Object.entries(ITEMS)) {
  if (!item.places) OBJECTS[id] ??= { item: id, sprite: `${item.icon ?? id}_ground`, solid: 0, shadow: 11 };
}
