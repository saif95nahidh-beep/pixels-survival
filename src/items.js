// Every item, and the inventory. The first HOTBAR_SLOTS slots are the hotbar, the rest the bag.
//
//   tool: {kind, level}         fells or mines; a higher level needs fewer strikes and finds rarer ores
//   throws: {damage, stamina}   can be thrown; thrust is its damage up close (stamina: what that costs)
//   shoots: {ammo, damage, stamina}
//   guard                       armour while it is in the hand
//   work                        share of the crafting time left while you carry it
//   uses                        strokes, shots or bites taken until it breaks
//   saves                       share of the arrows a quiver saves
//   digs, pace                  shovels: the tiles wide and high they dig, and seconds between two while the button is held
//   hoes, reaps, holds          field tools: the tiles wide and high they work on; holds: tiles one filling waters, pours: how many at once
//   warm                        warmth from eating it
//   places                      the object in objects.js that it becomes when put down
//   hand                        drawn in the survivor's hand
import { BAG_SLOTS, HOTBAR_SLOTS, STACK_MAX } from './config.js';
import { blend, tidy } from './storage.js';
export { RECIPES } from './recipes.js';

export const ITEMS = {
  // Raw materials
  twig: { name: 'Twig' },
  stone: { name: 'River stone', throws: { damage: 1, stamina: 5 } },
  pyrite: { name: 'Pyrite' },
  drygrass: { name: 'Dry grass' },
  firewood: { name: 'Firewood' },
  flint: { name: 'Flint shard' },
  fiber: { name: 'Fiber' },
  clay: { name: 'Clay lump' },
  pinecone: { name: 'Pine cones' },
  bark: { name: 'Tree bark' },
  pelt: { name: 'Animal pelt' },
  bone: { name: 'Animal bone' },
  copperore: { name: 'Copper ore' },
  tinore: { name: 'Tin ore' },
  ironore: { name: 'Iron ore' },
  coal: { name: 'Coal' },
  saltpeter: { name: 'Saltpeter' },
  seeds: { name: 'Wheat seeds' },
  carrotseed: { name: 'Carrot seeds' },
  cabbageseed: { name: 'Cabbage seeds' },
  pumpkinseed: { name: 'Pumpkin seeds' },
  flaxseed: { name: 'Flax seeds' },
  berryseed: { name: 'Berry seeds' },
  flax: { name: 'Flax' },
  hay: { name: 'Hay bale' },
  rot: { name: 'Spoiled food', icon: 'burntmeat' },
  compost: { name: 'Compost', icon: 'compostheap', feeds: [1, 1] },
  manure: { name: 'Fertilizer', feeds: [1, 1] },
  wool: { name: 'Wool' },
  silk: { name: 'Silk from afar' },
  resin: { name: 'Pine resin' },
  feather: { name: 'Feathers' },
  antler: { name: 'Antler' },
  tusk: { name: 'Boar tusk' },
  claw: { name: 'Claws' },
  tallow: { name: 'Tallow' },
  sandstone: { name: 'Sandstone' },
  salt: { name: 'Rock salt' },
  quartz: { name: 'Quartz crystal', icon: 'geode' },
  // Made materials
  plank: { name: 'Plank' },
  rope: { name: 'Fiber rope' },
  leather: { name: 'Leather' },
  cloth: { name: 'Woven cloth' },
  flour: { name: 'Flour' },
  bronzecoin: { name: 'Bronze coins', icon: 'coin_bronze' },
  coin: { name: 'Copper coins', icon: 'coin_copper' },
  silvercoin: { name: 'Silver coins', icon: 'coin_silver' },
  goldcoin: { name: 'Gold coins', icon: 'coin_gold' },
  bonecharm: { name: 'Bone charm' },
  collar: { name: 'Leather collar', collar: 0 },
  spikedcollar: { name: 'Spiked guard collar', collar: 1 },
  petwhistle: { name: 'Training whistle', icon: 'petwhistle', calls: true },
  featherlure: { name: 'Feathered lure' },
  brick: { name: 'Clay brick' },
  copper: { name: 'Copper bar' },
  tin: { name: 'Tin bar' },
  bronze: { name: 'Bronze bar' },
  ironingot: { name: 'Iron bar' },
  nails: { name: 'Iron nails' },
  steel: { name: 'Steel bar' },
  sand: { name: 'Quartz sand' },
  glass: { name: 'Glass pane' },
  paper: { name: 'Paper' },
  inkquill: { name: 'Ink and quill' },
  beaker: { name: 'Glass flask' },
  gunpowder: { name: 'Gunpowder' },
  gear: { name: 'Steel gear' },
  oil: { name: 'Coal oil' },
  wire: { name: 'Copper wire' },
  battery: { name: 'Battery pack' },
  circuit: { name: 'Circuit board' },
  claypots: { name: 'Clay pots' },
  grainsack: { name: 'Grain sack' },
  castmold: { name: 'Bronze cast mould' },
  blueprint: { name: 'Blueprint' },
  chains: { name: 'Heavy chains' },
  waxseal: { name: 'Wax seal' },
  recordbook: { name: 'Book of records' },
  // Food and healing
  redberry: { name: 'Red berries', food: 8, water: 8, foraged: true },
  blueberry: { name: 'Blueberries', food: 10, water: 8, foraged: true },
  mushroom: { name: 'Mushroom', food: 14, foraged: true },
  herb: { name: 'Medicinal herb', heal: 15, foraged: true },
  rawmeat: { name: 'Raw meat', food: 12, risky: true },
  cookedmeat: { name: 'Roasted meat', food: 38, warm: 6 },
  burntmeat: { name: 'Burnt meat', food: 6 },
  smokedmeat: { name: 'Smoked meat', food: 45 },
  stew: { name: 'Hearty stew', food: 60, heal: 15, warm: 18 },
  stewpot: { name: 'Clay stew pot', icon: 'claypot', food: 85, heal: 20, warm: 24, water: 10 },
  rations: { name: 'Cured rations', food: 58 },
  wheat: { name: 'Sheaf of wheat', food: 6 },
  carrot: { name: 'Carrot', food: 18, water: 8 },
  cabbage: { name: 'Cabbage', food: 22, water: 6 },
  pumpkin: { name: 'Pumpkin', food: 30, water: 4 },
  apple: { name: 'Apples', food: 12, water: 14, foraged: true },
  pear: { name: 'Pears', food: 12, water: 16, foraged: true },
  cherry: { name: 'Cherries', food: 9, water: 10, foraged: true },
  hazelnut: { name: 'Hazelnuts', food: 11, foraged: true },
  acorn: { name: 'Acorns', food: 3 },
  honeycomb: { name: 'Honeycomb', food: 18, heal: 6 },
  cactusfruit: { name: 'Cactus fruit', food: 10, water: 30 },
  dates: { name: 'Dates', food: 18, water: 6 },
  cranberry: { name: 'Cranberries', food: 7, water: 6, heal: 2 },
  waterskin: { name: 'Empty waterskin', fills: 'fullskin' },
  fullskin: { name: 'Full waterskin', icon: 'waterskin', drink: 100, leaves: 'waterskin' },
  fish: { name: 'Fresh fish', food: 10, risky: true },
  saltfish: { name: 'Smoked fish', food: 40 },
  nuts: { name: 'Roasted nuts', food: 28 },
  driedfruit: { name: 'Dried fruit', food: 32 },
  fruitskewer: { name: 'Fruit skewer', food: 36, water: 14, heal: 4 },
  jam: { name: 'Berry jam', food: 44, water: 5, heal: 8 },
  sausage: { name: 'Smoked sausages', food: 62 },
  pie: { name: 'Apple pie', food: 78, heal: 10 },
  roastpig: { name: 'Honey roast', food: 100, heal: 25 },
  ale: { name: 'Honey ale', food: 16, water: 30, heal: 10, cheers: 60 },
  cider: { name: 'Cider', food: 20, water: 35, heal: 6, cheers: 50 },
  egg: { name: 'Bird eggs', food: 12 },
  milk: { name: 'Skin of milk', food: 20, water: 40 },
  cheese: { name: 'Cheese', food: 42 },
  bread: { name: 'Bread', food: 40 },
  spice: { name: 'Spice from afar', food: 4 },
  feast: { name: 'Royal feast', icon: 'royalfeast', food: 100, heal: 40, warm: 25 },
  meattreat: { name: 'Meat treat' },
  medkit: { name: 'First aid kit', heal: 100 },
  // Tools
  woodhoe: { name: 'Wooden hoe', hoes: [1, 1], strain: 3.5, uses: 90, hand: true },
  stonehoe: { name: 'Stone hoe', hoes: [1, 1], strain: 2, uses: 200, hand: true },
  bronzehoe: { name: 'Bronze hoe', hoes: [3, 1], strain: 1.4, uses: 600, hand: true },
  woodshovel: { name: 'Wooden shovel', digs: [1, 1], pace: 0.6, strain: 5, uses: 60, hand: true },
  stoneshovel: { name: 'Stone shovel', digs: [1, 1], pace: 0.42, strain: 3.2, uses: 150, hand: true },
  bronzeshovel: { name: 'Bronze shovel', digs: [2, 1], pace: 0.4, strain: 2.2, uses: 500, hand: true },
  ironshovel: { name: 'Iron shovel', digs: [2, 2], pace: 0.36, strain: 1.4, uses: 1200, hand: true },
  steelshovel: { name: 'Steel shovel', digs: [3, 2], pace: 0.3, strain: 1, uses: 2200, hand: true },
  flintsickle: { name: 'Flint sickle', reaps: [3, 1], uses: 150, hand: true },
  bronzesickle: { name: 'Bronze sickle', reaps: [3, 2], uses: 350, hand: true },
  sickle: { name: 'Iron sickle', reaps: [3, 3], uses: 700, hand: true },
  scythe: { name: 'Harvester scythe', reaps: [5, 3], uses: 1500, hand: true },
  gourd: { name: 'Watering gourd', holds: 8, pours: [1, 1], hand: true },
  jug: { name: 'Clay water jug', holds: 14, pours: [3, 1], hand: true },
  bucket: { name: 'Watering bucket', holds: 27, pours: [3, 3], hand: true },
  axe: { name: 'Stone axe', tool: { kind: 'axe', level: 1 }, uses: 180, hand: true },
  boundaxe: { name: 'Bound stone axe', tool: { kind: 'axe', level: 2 }, uses: 280, hand: true },
  bronzeaxe: { name: 'Bronze axe', tool: { kind: 'axe', level: 3 }, uses: 500, hand: true },
  ironaxe: { name: 'Iron axe', tool: { kind: 'axe', level: 4 }, uses: 900, hand: true },
  steelaxe: { name: 'Steel axe', tool: { kind: 'axe', level: 5 }, uses: 2000, hand: true },
  pickaxe: { name: 'Flint pickaxe', tool: { kind: 'pickaxe', level: 1 }, uses: 180, hand: true },
  bronzepickaxe: { name: 'Bronze pickaxe', tool: { kind: 'pickaxe', level: 3 }, uses: 500, hand: true },
  ironpickaxe: { name: 'Iron pickaxe', tool: { kind: 'pickaxe', level: 4 }, uses: 900, hand: true },
  steelpickaxe: { name: 'Master pickaxe', tool: { kind: 'pickaxe', level: 5 }, uses: 2000, hand: true },
  flintknife: { name: 'Flint knife', thrust: 2, stamina: 6, uses: 60, hand: true },
  bronzeknife: { name: 'Bronze knife', thrust: 6, stamina: 4, uses: 150, hand: true },
  boneneedle: { name: 'Bone needle' },
  mallet: { name: 'Stone mallet', work: 0.8, hand: true },
  hammer: { name: 'Iron hammer', work: 0.65, hand: true },
  wrench: { name: 'Steel wrench', work: 0.5, hand: true },
  rivetgun: { name: 'Rivet gun', work: 0.35, hand: true },
  dynamite: { name: 'Dynamite', blasts: 170 },
  fishhook: { name: 'Bone fish hook', fishes: true },
  // Fire and light
  handdrill: { name: 'Hand drill' },
  unlitTorch: { name: 'Unlit torch', icon: 'torch_unlit', hand: true },
  torch: { name: 'Burning torch', light: 210, warmth: true, fear: 105, burns: 200 },
  standtorch: { name: 'Standing torch', places: 'standtorch' },
  lantern: { name: 'Oil lantern', light: 260, glow: 'lantern', fear: 90, hand: true },
  campfire: { name: 'Campfire', icon: 'campfire_ring', places: 'campfire' },
  // Weapons
  woodspear: { name: 'Wooden spear', throws: { damage: 3, stamina: 10 }, thrust: 3, uses: 40, hand: true },
  flintspear: { name: 'Flint spear', throws: { damage: 5, stamina: 10 }, thrust: 5, uses: 70, hand: true },
  bronzespear: { name: 'Bronze spear', throws: { damage: 7, stamina: 10 }, thrust: 7, uses: 140, hand: true },
  ironspear: { name: 'Iron spear', throws: { damage: 9, stamina: 10 }, thrust: 9, uses: 240, hand: true },
  club: { name: 'Wooden club', thrust: 3, stamina: 7, uses: 60, hand: true },
  spikedclub: { name: 'Spiked club', thrust: 5, stamina: 9, uses: 70, hand: true },
  bonedagger: { name: 'Bone dagger', thrust: 4, stamina: 4, uses: 50, hand: true },
  bronzesword: { name: 'Bronze sword', thrust: 8, stamina: 8, uses: 160, hand: true },
  dagger: { name: 'Steel dagger', thrust: 11, stamina: 5, uses: 300, hand: true },
  mace: { name: 'Flanged mace', thrust: 15, stamina: 11, uses: 420, hand: true },
  flail: { name: 'Flail', thrust: 18, stamina: 15, uses: 400, hand: true },
  shortsword: { name: 'Iron shortsword', thrust: 10, stamina: 8, uses: 260, hand: true },
  broadsword: { name: 'Broadsword', thrust: 12, stamina: 10, uses: 300, hand: true },
  longsword: { name: 'Steel longsword', thrust: 14, stamina: 10, uses: 420, hand: true },
  halberd: { name: 'Halberd', thrust: 17, stamina: 14, uses: 420, hand: true },
  warhammer: { name: 'War hammer', thrust: 20, stamina: 17, uses: 520, hand: true },
  rapier: { name: 'Rapier', thrust: 13, stamina: 5, uses: 380, hand: true },
  bow: { name: 'Hunting bow', shoots: { ammo: 'arrow', damage: 6, stamina: 6 }, uses: 120, hand: true },
  crossbow: { name: 'Crossbow', shoots: { ammo: 'bolt', damage: 11, stamina: 5 }, uses: 260, hand: true },
  heavycrossbow: { name: 'Heavy crossbow', shoots: { ammo: 'bolt', damage: 16, stamina: 8 }, uses: 420, hand: true },
  pistol: { name: 'Flintlock pistol', shoots: { ammo: 'shot', damage: 15, stamina: 3 }, uses: 300, hand: true },
  musket: { name: 'Matchlock musket', shoots: { ammo: 'shot', damage: 22, stamina: 5 }, uses: 350, hand: true },
  quiver: { name: 'Arrow quiver', saves: 1 / 3 },
  arrow: { name: 'Arrow' },
  bolt: { name: 'Crossbow bolt' },
  shot: { name: 'Powder and shot', spent: true },
  roundshield: { name: 'Round shield', guard: 2, uses: 60, hand: true },
  kiteshield: { name: 'Kite shield', guard: 4, uses: 140, hand: true },
  heatershield: { name: 'Heater shield', guard: 6, uses: 260, hand: true },
  // Instruments
  compass: { name: 'Compass' },
  map: { name: 'Paper map' },
  spyglass: { name: 'Spyglass', looks: 6 },
  whistle: { name: 'Steam whistle', scares: 700 },
  tablet: { name: 'Smart tablet' },
  drone: { name: 'Delivery drone', fetches: 420 },
  // Buildings
  workbench: { name: 'Crafting Table', places: 'workbench' },
  channel: { name: 'Water channel', places: 'channel' },
  millstone: { name: 'Rotary millstone', places: 'millstone' },
  loom: { name: 'Weaving loom', places: 'loom' },
  bakeoven: { name: 'Stone bakery oven', places: 'bakeoven' },
  brewvat: { name: 'Brewing vat', places: 'brewvat' },
  smithy: { name: 'Smithy', places: 'smithy' },
  hivebox: { name: 'Beehive box', places: 'hivebox' },
  chest: { name: 'Timber storage chest', icon: 'timberchest', places: 'chest' },
  brazier: { name: 'Iron brazier', places: 'brazier' },
  spikes: { name: 'Wooden spikes', places: 'spikes' },
  tower: { name: 'Stone watchtower', places: 'tower' },
  gatehouse: { name: 'Castle gatehouse', places: 'gatehouse' },
  ballista: { name: 'Ballista', places: 'ballista' },
  trebuchet: { name: 'Trebuchet', places: 'trebuchet' },
  fountain: { name: 'Village fountain', places: 'fountain' },
  leanto: { name: 'Lean-to hut', places: 'leanto' },
  snare: { name: 'Snare', places: 'snare' },
  deadfall: { name: 'Deadfall trap', places: 'deadfall' },
  tanningframe: { name: 'Tanning frame', places: 'tanningframe' },
  dryingrack: { name: 'Drying rack', places: 'dryingrack' },
  basket: { name: 'Woven fiber basket', icon: 'fiberbasket', places: 'basket' },
  pitcache: { name: 'Underground pit cache', places: 'pitcache' },
  amphorarack: { name: 'Clay amphora storage', places: 'amphorarack' },
  ironcrate: { name: 'Iron-banded crate', places: 'ironcrate' },
  stonevault: { name: 'Stone vault cache', places: 'stonevault' },
  barn: { name: 'Fortified barn', places: 'barn' },
  compostheap: { name: 'Compost heap', places: 'compostheap' },
  scarecrow: { name: 'Scarecrow', icon: 'scarecrow_farm', places: 'scarecrow' },
  feedtrough: { name: 'Feeding trough', places: 'feedtrough' },
  watertrough: { name: 'Water trough', icon: 'waterlog', places: 'watertrough' },
  livestockshed: { name: 'Open shelter', places: 'livestockshed' },
  tradingpost: { name: 'Trading post', places: 'tradingpost' },
  plaza: { name: 'Campfire plaza', places: 'plaza' },
  caravanstop: { name: 'Caravan stop', places: 'caravanstop' },
  henhouse: { name: 'Chicken coop', places: 'henhouse' },
  fence: { name: 'Wooden fence', places: 'fence' },
  fencegate: { name: 'Latch gate', places: 'fencegate' },
  longhouse: { name: 'Timber longhouse', places: 'longhouse' },
  sentrytower: { name: 'Sentry watchtower', places: 'sentrytower' },
  anvil: { name: 'Anvil', places: 'anvil' },
  grindstone: { name: 'Whetted grindstone', places: 'grindstone' },
  keep: { name: 'Stone keep', places: 'keep' },
  bakery: { name: 'Bakery', places: 'bakery' },
  kiln: { name: 'Clay kiln', places: 'kiln' },
  smelter: { name: 'Bronze smelter', places: 'smelter' },
  forge: { name: 'Blacksmith forge', places: 'forge' },
  cart: { name: 'Covered wagon', places: 'cart' },
  gate: { name: 'Stone gate', places: 'gate' },
  windmill: { name: 'Windmill', places: 'windmill' },
  watchtower: { name: 'Roofed watchtower', places: 'watchtower' },
  printingpress: { name: 'Printing press', places: 'printingpress' },
  cannon: { name: 'Cannon', places: 'cannon' },
  steamengine: { name: 'Steam engine', places: 'steamengine' },
  coalcart: { name: 'Coal cart', places: 'coalcart' },
  factory: { name: 'Factory', places: 'factory' },
  generator: { name: 'Electric generator', places: 'generator' },
  solarpanel: { name: 'Solar panel', places: 'solarpanel' },
  windturbine: { name: 'Wind turbine', places: 'windturbine' },
  growtray: { name: 'Hydroponic tray', places: 'growtray' },
  greenhouse: { name: 'Bio-dome', places: 'greenhouse' },
  hut: { name: 'House', places: 'hut' },
  granary: { name: 'Raised granary', icon: 'raisedgranary', places: 'granary' },
  farmplot: { name: 'Farm plot', places: 'farmplot' },
  pen: { name: 'Animal pen', places: 'pen' },
  palisade: { name: 'Palisade wall', places: 'palisade' },
  palisadegate: { name: 'Palisade gate', places: 'palisadegate' },
  blastfurnace: { name: 'Blast furnace', places: 'blastfurnace' },
  waterwheel: { name: 'Waterwheel mill', places: 'waterwheel' },
  bridge: { name: 'Bridge', places: 'bridge' },
  well: { name: 'Stone well', places: 'well' },
  market: { name: 'Market stall', places: 'market' },
  stonewall: { name: 'Castle wall', places: 'stonewall' },
  castle: { name: 'Stone castle', places: 'castle' },
  caravel: { name: 'Caravel', places: 'caravel' },
  rail: { name: 'Rail track', places: 'rail' },
  locomotive: { name: 'Steam locomotive', places: 'locomotive' },
  laboratory: { name: 'Laboratory', places: 'laboratory' },
};

const NUMBER = Object.fromEntries(Object.keys(ITEMS).map((id, i) => [id, i + 1]));

/** One number for how a list of stacks looks right now, made without leaving anything behind: it may be asked every frame. */
export function stampOf(slots, seed = 17) {
  let h = seed;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    h = Math.imul(h ^ (s ? NUMBER[s.item] * 128 + s.n : 0), 16777619);
    if (s) h = Math.imul(h ^ ((s.used ?? 0) * 8192 + (s.water ?? 0) * 64 + Math.floor((s.age ?? 0) * 50)), 16777619);
  }
  return h;
}

/** Moves stack a of one list onto slot b of another (or the same): joins equal items, otherwise swaps. */
export function moveStack(from, a, to, b) {
  if ((from === to && a === b) || !from[a]) return;
  if (to[b]?.item === from[a].item) {
    const k = Math.min(from[a].n, STACK_MAX - to[b].n);
    blend(to[b], k, from[a]);
    from[a].n -= k;
    if (!from[a].n) from[a] = null;
  } else [from[a], to[b]] = [to[b], from[a]];
}

export class Inventory {
  constructor() {
    this.slots = Array.from({ length: HOTBAR_SLOTS + BAG_SLOTS }, () => null);
    this.selected = 0;
  }

  get held() {
    return this.slots[this.selected]?.item ?? null;
  }

  count(item) {
    return this.slots.reduce((n, s) => n + (s?.item === item ? s.n : 0), 0);
  }

  /** Adds up to n and returns how many did not fit. */
  add(item, n = 1, state) {
    for (const s of this.slots) {
      if (s?.item !== item || !n) continue;
      const k = Math.min(n, STACK_MAX - s.n);
      blend(s, k, state);
      n -= k;
    }
    for (let i = 0; i < this.slots.length && n; i++) {
      if (this.slots[i]) continue;
      const k = Math.min(n, STACK_MAX);
      this.slots[i] = { item, n: k, ...state };
      n -= k;
    }
    return n;
  }

  take(item, n = 1) {
    if (this.count(item) < n) return false;
    const order = [this.selected, ...this.slots.keys()]; // use up the held stack first
    for (const i of order) {
      const s = this.slots[i];
      if (s?.item !== item || !n) continue;
      const k = Math.min(n, s.n);
      s.n -= k;
      n -= k;
      if (!s.n) this.slots[i] = null;
    }
    return true;
  }

  /** Moves slot a onto slot b: joins equal items, otherwise swaps. */
  move(a, b) {
    moveStack(this.slots, a, this.slots, b);
  }

  /** Puts an item you carry where one key reaches it, and holds it. Returns the slot, or -1. */
  equip(item) {
    const at = this.slots.findIndex((s) => s?.item === item);
    if (at < 0) return -1;
    if (at >= HOTBAR_SLOTS) {
      const free = this.slots.findIndex((s, i) => !s && i < HOTBAR_SLOTS);
      const to = !this.slots[this.selected] || free < 0 ? this.selected : free;
      this.move(at, to);
      this.selected = to;
    } else this.selected = at;
    return this.selected;
  }

  /** Puts half of a stack into an empty slot. */
  split(i) {
    const s = this.slots[i];
    const order = [...this.slots.keys()].slice(HOTBAR_SLOTS).concat([...Array(HOTBAR_SLOTS).keys()]);
    const free = order.find((k) => !this.slots[k]);
    if (!s || s.n < 2 || free === undefined) return false;
    const half = Math.floor(s.n / 2);
    s.n -= half;
    this.slots[free] = { item: s.item, n: half, ...(s.age && { age: s.age }) };
    return true;
  }

  /** Joins and orders everything in the bag. The hotbar stays as it is. */
  sort() {
    const rest = this.slots.slice(HOTBAR_SLOTS);
    tidy(rest, STACK_MAX);
    this.slots.splice(HOTBAR_SLOTS, BAG_SLOTS, ...rest);
  }

  /** A tool of this kind does n strokes. Returns true if it broke. */
  wear(item, n = 1) {
    const { uses } = ITEMS[item] ?? {};
    const i = [this.selected, ...this.slots.keys()].find((k) => this.slots[k]?.item === item);
    if (!uses || i === undefined) return false;
    const s = this.slots[i];
    s.used = (s.used ?? 0) + n;
    if (s.used < uses) return false;
    delete s.used;
    if (!--s.n) this.slots[i] = null;
    return true;
  }

  /** The best tool of a kind in the bag, as a level. 0 is none. */
  toolLevel(kind) {
    return Math.max(0, ...this.slots.map((s) => (ITEMS[s?.item]?.tool?.kind === kind ? ITEMS[s.item].tool.level : 0)));
  }

  /** The best tool of a kind in the bag, or null. */
  bestTool(kind) {
    const level = kind ? this.toolLevel(kind) : 0;
    return level ? this.slots.find((s) => ITEMS[s?.item]?.tool?.kind === kind && ITEMS[s.item].tool.level === level).item : null;
  }

  canCraft(recipe) {
    return Object.entries(recipe.needs).every(([item, n]) => this.count(item) >= n);
  }

  /** Crafts once. Returns false, changing nothing, if parts or space are missing. */
  craft(recipe) {
    if (!this.canCraft(recipe)) return false;
    const before = this.slots.map((s) => s && { ...s });
    for (const [item, n] of Object.entries(recipe.needs)) this.take(item, n);
    if (this.add(recipe.makes, recipe.amount) === 0) return true;
    this.slots = before;
    return false;
  }
}
