// The story of the ages: goals in each, deeds that count, and research. No DOM, no canvas.
import { RECIPES } from './recipes.js';

/**
 * Goals of each age. The last one of an age begins the next: it is the recipe that `unlocks` it.
 * made: any of these was crafted   placed: [type, how many] stands somewhere   deed: something done once, see Progress.deed()
 */
export const GOALS = [
  [
    { id: 'fire', icon: 'campfire_big', text: 'Light a campfire', deed: 'fire' },
    { id: 'flint', icon: 'axe', text: 'Make a stone axe', made: ['axe'] },
    { id: 'leanto', icon: 'leanto', text: 'Build a lean-to', placed: ['leanto', 1] },
  ],
  [
    { id: 'hut', icon: 'hut', text: 'Build a house of mud and thatch', placed: ['hut', 1] },
    { id: 'harvest', icon: 'wheat', text: 'Harvest a farm plot', deed: 'harvest' },
    { id: 'field', icon: 'woodhoe', text: 'Till the ground and sow 6 tiles', deed: 'field' },
    { id: 'tame', icon: 'sheep', text: 'Tame an animal', deed: 'tamed' },
    { id: 'pool', icon: 'stoneshovel', text: 'Dig a pit and let it fill with water', deed: 'pool' },
  ],
  [
    { id: 'bronze', icon: 'bronzeaxe', text: 'Make a tool or spear of bronze', made: ['bronzeaxe', 'bronzepickaxe', 'bronzespear'] },
    { id: 'palisade', icon: 'palisade', text: 'Put up 8 pieces of palisade', placed: ['palisade', 8] },
    { id: 'pet', icon: 'dogsit', text: 'Befriend a wolf, a cat or an owl', deed: 'pet' },
    { id: 'barter', icon: 'bronzecoin', text: 'Trade with a travelling trader', deed: 'bartered' },
    { id: 'village', icon: 'ui_people', text: 'Live together with 4 people', people: 4 },
  ],
  [
    { id: 'iron', icon: 'ironaxe', text: 'Make a tool or weapon of iron', made: ['ironaxe', 'ironpickaxe', 'ironspear', 'shortsword', 'hammer'] },
    { id: 'furnace', icon: 'blastfurnace', text: 'Build a blast furnace', placed: ['blastfurnace', 1] },
    { id: 'wheel', icon: 'waterwheel', text: 'Build a waterwheel at the river', placed: ['waterwheel', 1] },
    { id: 'bridge', icon: 'bridge', text: 'Bridge the river', placed: ['bridge', 1] },
  ],
  [
    { id: 'castle', icon: 'castle', text: 'Build a stone castle', placed: ['castle', 1] },
    { id: 'knight', icon: 'greatHelm', text: 'Let a guard serve as a knight', deed: 'knight' },
    { id: 'trade', icon: 'ui_trade', text: 'Trade with a trader or at a market', deed: 'traded' },
  ],
  [
    { id: 'spyglass', icon: 'spyglass', text: 'Look through a spyglass', deed: 'looked' },
    { id: 'sail', icon: 'caravel', text: 'Sail a caravel down the river', deed: 'sailed' },
    { id: 'voyage', icon: 'silk', text: 'Bring a caravel home from a voyage', deed: 'voyage' },
  ],
  [
    { id: 'rails', icon: 'rail', text: 'Lay 12 pieces of rail track', placed: ['rail', 12] },
    { id: 'train', icon: 'locomotive', text: 'Drive a steam locomotive', deed: 'train' },
    { id: 'factory', icon: 'factory', text: 'Build a factory', placed: ['factory', 1] },
    { id: 'blast', icon: 'dynamite', text: 'Break rock with dynamite', deed: 'blast' },
  ],
  [
    { id: 'power', icon: 'solarpanel', text: 'Take power from sun or wind', placed: [['solarpanel', 'windturbine'], 1] },
    { id: 'drone', icon: 'drone', text: 'Send out a drone', deed: 'drone' },
    { id: 'hydro', icon: 'growtray', text: 'Set up a hydroponic tray', placed: ['growtray', 1] },
    { id: 'learned', icon: 'ui_research', text: 'Finish 12 lines of research', research: 12 },
  ],
];
const REWARD = 4; // research points for a goal, and one more for each age

/** The research tree. needs: what must be known first. */
export const BRANCHES = [
  { id: 'craft', name: 'Craft', icon: 'hammer' },
  { id: 'land', name: 'Farm and herd', icon: 'wheat' },
  { id: 'life', name: 'Life', icon: 'ui_heart' },
  { id: 'far', name: 'Far places', icon: 'compass' },
];
export const RESEARCH = [
  { id: 'grinding', branch: 'craft', era: 0, cost: 4, name: 'Grinding', icon: 'mallet', text: 'You craft everything 10% faster.' },
  { id: 'metallurgy', branch: 'craft', era: 2, cost: 10, name: 'Metallurgy', icon: 'bronze', text: 'Every batch from a smelter or furnace gives one more.' },
  { id: 'apprentices', branch: 'craft', era: 4, cost: 18, name: 'Apprentices', icon: 'hammer', text: 'Blacksmiths work twice as fast.' },
  { id: 'standards', branch: 'craft', era: 6, cost: 30, name: 'Standard Parts', icon: 'gear', text: 'You craft everything another 25% faster.' },
  { id: 'selection', branch: 'land', era: 1, cost: 6, name: 'Seed Selection', icon: 'seeds', text: 'Two more from every farm plot.' },
  { id: 'herding', branch: 'land', era: 2, cost: 9, name: 'Herding', icon: 'wool', text: 'Wool, milk and eggs come twice as fast.' },
  { id: 'rotation', branch: 'land', era: 4, cost: 16, name: 'Crop Rotation', icon: 'sickle', text: 'Farm plots grow half as fast again.' },
  { id: 'hydroponics', branch: 'land', era: 7, cost: 32, name: 'Hydroponics', icon: 'growtray', text: 'Hydroponic trays give twice as much.' },
  { id: 'herbs', branch: 'life', era: 0, cost: 4, name: 'Herb Lore', icon: 'herb', text: 'Everything that heals does half as much again.' },
  { id: 'hygiene', branch: 'life', era: 3, cost: 14, name: 'Clean Water', icon: 'well', text: 'Everyone lives 8 years longer.' },
  { id: 'learning', branch: 'life', era: 5, cost: 22, name: 'Schools', icon: 'inkquill', text: 'Scholars bring twice the research points.' },
  { id: 'medicine', branch: 'life', era: 7, cost: 36, name: 'Medicine', icon: 'medkit', text: 'Everyone lives another 12 years, and your health slowly returns by itself.' },
  { id: 'trails', branch: 'far', era: 0, cost: 5, name: 'Trail Craft', icon: 'barkSandals', text: 'You walk 6% faster, and see further on the map.' },
  { id: 'coinage', branch: 'far', era: 4, cost: 16, name: 'Coinage', icon: 'coin', text: 'Traders pay a quarter more.' },
  { id: 'navigation', branch: 'far', era: 5, cost: 22, name: 'Navigation', icon: 'spyglass', text: 'Ships sail a third faster, and voyages are shorter.' },
  { id: 'satellites', branch: 'far', era: 7, cost: 36, name: 'Satellites', icon: 'tablet', text: 'The map shows everything within a long day of walking.' },
];
for (const b of BRANCHES) RESEARCH.filter((r) => r.branch === b.id).forEach((r, i, row) => { r.needs = row[i - 1]?.id ?? null; });
const byId = Object.fromEntries(RESEARCH.map((r) => [r.id, r]));

export class Progress {
  constructor(game, on = {}) {
    this.game = game;
    this.on = on; // goal(goal, points), learned(research)
    this.reset();
  }

  reset(s = {}) {
    this.points = s.points ?? 0;
    this.known = new Set((s.known ?? []).filter((id) => byId[id]));
    this.made = new Set(s.made ?? []);
    this.deeds = new Set(s.deeds ?? []);
    this.done = new Set(s.done ?? []);
    this.wait = 0;
  }

  toJSON() {
    const { points, known, made, deeds, done } = this;
    return { points, known: [...known], made: [...made], deeds: [...deeds], done: [...done] };
  }

  has(id) { return this.known.has(id); }

  deed(id) { this.deeds.add(id); }

  earn(n) { this.points += n; }

  /** Something was crafted. The first of its kind teaches something. */
  crafted(recipe) {
    if (this.made.has(recipe.id)) return 0;
    this.made.add(recipe.id);
    const n = 1 + Math.floor(recipe.era / 2);
    this.earn(n);
    return n;
  }

  // --- Goals -------------------------------------------------------------------------

  met(goal) {
    const { world, villagers } = this.game;
    if (goal.made) return goal.made.some((id) => this.made.has(id));
    if (goal.deed) return this.deeds.has(goal.deed);
    if (goal.people) return (villagers?.people.members.length ?? 0) >= goal.people;
    if (goal.research) return this.known.size >= goal.research;
    return this.count(goal, world) >= goal.placed[1];
  }

  count({ placed }, { placed: all } = this.game.world) {
    return all.filter((o) => [placed[0]].flat().includes(o.type)).length;
  }

  /** Goals of an age, with the one that leads on: [{...goal, done, key}] */
  goalsOf(era) {
    const next = RECIPES.find((r) => r.unlocks === era + 1);
    const out = GOALS[era].map((g) => ({ ...g, done: this.done.has(g.id) }));
    if (next) out.push({ id: next.id, icon: next.makes, recipe: next, key: true, done: this.game.crafting.era > era });
    return out;
  }

  /** Looks a few times a second whether a goal was met. */
  update(dt) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.7;
    const { era } = this.game.crafting;
    for (let e = 0; e <= era; e++) {
      for (const goal of GOALS[e]) {
        if (this.done.has(goal.id) || !this.met(goal)) continue;
        this.done.add(goal.id);
        this.earn(REWARD + e);
        this.on.goal?.(goal, REWARD + e);
        return; // one message at a time
      }
    }
  }

  // --- Research ------------------------------------------------------------------------

  /** Why this cannot be learned now, or ''. */
  bar(r, eraName = '') {
    if (this.has(r.id)) return 'Known';
    if (r.needs && !this.has(r.needs)) return `First ${byId[r.needs].name}`;
    if (this.game.crafting.era < r.era) return `From the ${eraName || `age ${r.era + 1}`}`;
    return this.points < r.cost ? `Needs ${r.cost} points` : '';
  }

  learn(id) {
    const r = byId[id];
    if (!r || this.bar(r)) return false;
    this.points -= r.cost;
    this.known.add(id);
    this.on.learned?.(r);
    return true;
  }

  // --- What it changes --------------------------------------------------------------------

  /** Share of the crafting time that is left. */
  get pace() { return (this.has('grinding') ? 0.9 : 1) * (this.has('standards') ? 0.75 : 1); }

  get healing() { return this.has('herbs') ? 1.5 : 1; }

  /** Years everyone lives longer. */
  get years() { return (this.has('hygiene') ? 8 : 0) + (this.has('medicine') ? 12 : 0); }
}
