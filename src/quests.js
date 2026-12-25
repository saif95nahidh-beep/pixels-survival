// The guided goals: four chapters that lead from the first twig to a kingdom of the Middle Ages,
// so that every part of the game is met in turn. No DOM here; questPanel.js shows them.
//
// The rest of the game only says what happened: quests.note('till'). Everything is counted from
// the start, so what was done early counts later. After the last chapter the goals of the
// current age take over (stepsOf).
import { recipeName } from './crafting.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { ERAS, RECIPES } from './recipes.js';
import { plansFor } from './places.js';
import { KEEPS } from './storage.js';
import { isPool } from './pits.js';

const WARM = 5; // seconds beside a fire
const LARDER = 3; // pieces of food that keep, for a cold night
const PAUSE = 2.6; // seconds between two steps that complete, so each reward is seen
const KINDS = { wood: ['twig', 'firewood', 'bark'], stone: ['stone', 'flint'], berry: ['redberry', 'blueberry', 'cranberry', 'cherry', 'cactusfruit', 'mushroom', 'apple', 'pear'] };
const SORT = Object.fromEntries(Object.entries(KINDS).flatMap(([kind, list]) => list.map((item) => [item, kind])));
const ROLES = ['forager', 'forester', 'farmer', 'hunter'];

/** The items a rule picks out, such as every hoe. */
const every = (test) => Object.keys(ITEMS).filter((id) => test(ITEMS[id], id));
const HOES = every((i) => i.hoes);
const SHOVELS = every((i) => i.digs);
const IRON = ['ironaxe', 'ironpickaxe', 'ironshovel', 'ironspear', 'shortsword', 'broadsword', 'scythe', 'sickle', 'hammer'];
const BRONZE = ['bronzeaxe', 'bronzepickaxe', 'bronzehoe', 'bronzesickle', 'bronzespear', 'bronzesword', 'bronzeknife'];
const roles = (test) => (game) => game.villagers.people.members.filter((p) => test.includes(p.job)).length;
const COOKED = new Set([...every((i, id) => i.food && RECIPES.some((r) => r.makes === id)), 'cookedmeat']);
const make = (...ids) => ids.map((id) => `make:${id}`);
const put = (...ids) => ids.map((id) => `put:${id}`);

/**
 * A step: {id, icon, text, ar, parts, gives, at}
 * parts  [{text, ar, n, of}]: n times any of the notes in `of`, or `now(game)` for how it stands at present
 * gives  {points, plan, items}: research points, the plan of a thing of the next age, and things for the bag
 * late   added to a chapter that some players have been through already
 * added  a chapter that came later: a game that is past its age skips it quietly
 * at     where the arrow on the small map points: a key of WHERE in questPanel.js, on the step or on one part
 */
export const CHAPTERS = [
  {
    id: 'first', name: 'First survival', ar: 'البقاء الأول', icon: 'campfire_big', past: 2,
    steps: [
      { id: 'gather', icon: 'twig', text: 'Gather supplies', ar: 'اجمع الموارد', gives: { points: 3, items: { drygrass: 3, flint: 2 } }, parts: [
        { text: 'Pick up wood', ar: 'اجمع الخشب', n: 5, of: ['wood'] },
        { text: 'Pick up stone', ar: 'اجمع الحجارة', n: 3, of: ['stone'] },
        { text: 'Pick berries', ar: 'اقطف التوت', n: 3, of: ['berry'] },
      ] },
      { id: 'fire', icon: 'campfire_big', text: 'Light a fire', ar: 'أشعل النار', at: 'fire', gives: { points: 3, items: { firewood: 4 } }, parts: [
        { text: 'Light the campfire', ar: 'أشعل نار المخيم', n: 1, of: ['fire'] },
        { text: 'Warm up beside it', ar: 'تدفأ بجانبها', n: WARM, of: ['warm'] },
      ] },
      { id: 'table', icon: 'ui_table', text: 'Build a Crafting Table', ar: 'ابنِ طاولة صناعة', at: 'camp', gives: { points: 3, items: { stone: 3, fiber: 3 } }, parts: [
        { text: 'Craft one by hand', ar: 'اصنع واحدة بيديك', n: 1, of: make('workbench') },
        { text: 'Put it down', ar: 'ضعها على الأرض', n: 1, of: put('workbench') },
      ] },
      { id: 'axe', icon: 'axe', text: 'Craft a stone axe', ar: 'اصنع فأسًا حجرية', gives: { points: 3, items: { fiber: 8 } }, parts: [
        { text: 'Craft a stone axe', ar: 'اصنع فأسًا حجرية', n: 1, of: make('axe') },
      ] },
      { id: 'cook', icon: 'cookedmeat', text: 'Cook and eat', ar: 'اطبخ وكُل', at: 'fire', gives: { points: 3, items: { rawmeat: 2, mushroom: 2 } }, parts: [
        { text: 'Cook food at the fire', ar: 'اطبخ الطعام على النار', n: 1, of: ['cook'] },
        { text: 'Eat cooked food', ar: 'كُل طعامًا مطبوخًا', n: 1, of: ['eat'] },
      ] },
      { id: 'store', icon: 'basket', text: 'Store your things', ar: 'خزّن أغراضك', gives: { points: 3, items: { rope: 2, bark: 2 } }, parts: [
        { text: 'Build a basket or pit', ar: 'ابنِ سلة أو حفرة تخزين', n: 1, of: put('basket', 'pitcache') },
        { text: 'Put something in it', ar: 'ضع شيئًا بداخلها', n: 1, of: ['store'] },
      ] },
      { id: 'shelter', icon: 'leanto', text: 'Build a shelter', ar: 'ابنِ مأوى', at: 'camp', gives: { points: 5, plan: true, items: { cookedmeat: 2, seeds: 6, gourd: 1, clay: 4 } }, parts: [
        { text: 'Build a lean-to or hut', ar: 'ابنِ سقيفة أو كوخًا', n: 1, of: put('leanto', 'hut') },
      ] },
    ],
  },
  {
    id: 'settle', name: 'Settlement', ar: 'المستوطنة', icon: 'wheat', past: 3,
    steps: [
      { id: 'field', icon: 'woodhoe', text: 'Start a field', ar: 'ابدأ حقلًا', gives: { points: 5, items: { carrotseed: 6, cabbageseed: 4 } }, parts: [
        { text: 'Craft a clay kiln', ar: 'اصنع فرنًا من الطين', n: 1, now: ({ crafting }) => crafting.era },
        { text: 'Craft a hoe', ar: 'اصنع مجرفة', n: 1, of: make(...HOES) },
        { text: 'Till the soil', ar: 'احرث التربة', n: 4, of: ['till'] },
        { text: 'Sow seeds', ar: 'ازرع البذور', n: 4, of: ['sow'] },
        { text: 'Water the crops', ar: 'اسقِ المحاصيل', n: 4, of: ['water'], at: 'river', now: ({ world }) => world.soil.wetCrops },
      ] },
      { id: 'pit', late: true, icon: 'stoneshovel', text: 'Dig a water pit', ar: 'احفر حفرة ماء', gives: { points: 5, items: { gourd: 1, clay: 4 } }, parts: [
        { text: 'Craft a shovel', ar: 'اصنع رفشًا', n: 1, of: make(...SHOVELS) },
        { text: 'Dig two tiles', ar: 'احفر مربعين', n: 2, of: ['dig'], now: ({ world }) => world.pits.tiles.size },
        { text: 'Fill it with rain or river water', ar: 'املأها بماء المطر أو النهر', n: 1, at: 'river', now: ({ world }) => Number([...world.pits.tiles.values()].some(isPool)) },
      ] },
      { id: 'smoke', icon: 'ui_people', text: 'Follow the smoke', ar: 'اتبع الدخان', at: 'smoke', gives: { points: 5, items: { cookedmeat: 3, herb: 2 } }, parts: [
        { text: 'Bring a survivor home', ar: 'أحضر ناجيًا إلى المخيم', n: 1, of: ['joined'] },
      ] },
      { id: 'role', icon: 'berrybush', text: 'Give someone a role', ar: 'كلّف شخصًا بعمل', at: 'folk', gives: { points: 4, items: { rope: 2, twig: 6 } }, parts: [
        { text: 'Open Family', ar: 'افتح Family', n: 1, of: ['family'] },
        { text: 'Choose a role', ar: 'اختر عملًا', n: 1, of: ROLES.map((r) => `role:${r}`) },
      ] },
      { id: 'hunt', icon: 'woodspear', text: 'Hunt or set a trap', ar: 'اصطد أو انصب فخًا', gives: { points: 4, items: { rawmeat: 3, pelt: 2 } }, parts: [
        { text: 'Hunt an animal or place a trap', ar: 'اصطد حيوانًا أو ضع فخًا', n: 1, of: ['hunt', ...put('snare', 'deadfall')] },
      ] },
      { id: 'friend', late: true, icon: 'dogsit', text: 'Tame an animal', ar: 'روّض حيوانًا', gives: { points: 5, items: { meattreat: 3, drygrass: 6 } }, parts: [
        { text: 'Feed a wild animal from your hand', ar: 'أطعم حيوانًا بريًا من يدك', n: 1, of: ['pet', 'livestock'], now: ({ herd }) => herd.list.length },
      ] },
      { id: 'bag', icon: 'ui_star', text: 'Tidy your bag', ar: 'رتّب حقيبتك', gives: { points: 3, items: { clay: 6, stone: 6 } }, parts: [
        { text: 'Try two Bag tabs', ar: 'جرّب تبويبين في Bag', n: 2, of: ['tab'] },
        { text: 'Press Sort', ar: 'اضغط Sort', n: 1, of: ['sort'] },
      ] },
      { id: 'bronze', icon: 'chest', text: 'Reach the Bronze Age', ar: 'ادخل العصر البرونزي', at: 'camp', gives: { points: 8, plan: true, items: { bronze: 2, plank: 4 } }, parts: [
        { text: 'Draw a blueprint', ar: 'ارسم مخططًا', n: 1, of: make('blueprint'), now: ({ crafting }) => Number(crafting.era >= 2) },
        { text: 'Craft a smelter', ar: 'اصنع مصهرًا', n: 1, now: ({ crafting }) => crafting.era - 1 },
        { text: 'Build a chest or amphorae', ar: 'ابنِ صندوقًا أو جرارًا', n: 1, of: put('chest', 'amphorarack') },
      ] },
    ],
  },
  {
    id: 'industry', name: 'Industry', ar: 'الصناعة', icon: 'forge', past: 5,
    steps: [
      { id: 'water', icon: 'well', text: 'Bring water to the camp', ar: 'أوصل الماء إلى المخيم', at: 'river', gives: { points: 6, items: { pumpkinseed: 4, compost: 4 } }, parts: [
        { text: 'Build a well or channel', ar: 'ابنِ بئرًا أو قناة', n: 1, of: put('well', 'channel') },
      ] },
      { id: 'bronzetool', late: true, icon: 'bronzeaxe', text: 'Work bronze', ar: 'اصنع من البرونز', at: 'camp', gives: { points: 6, items: { copperore: 3, coal: 3 } }, parts: [
        { text: 'Craft a bronze tool or weapon', ar: 'اصنع أداة أو سلاحًا من البرونز', n: 1, of: make(...BRONZE) },
        { text: 'Build a longhouse or hut', ar: 'ابنِ بيتًا طويلًا أو كوخًا', n: 1, of: put('longhouse', 'hut'), now: ({ world }) => world.placed.filter((o) => ['longhouse', 'hut'].includes(o.type)).length },
      ] },
      { id: 'trade', late: true, icon: 'ui_trade', text: 'Trade with a trader', ar: 'تاجر مع تاجر متجول', at: 'trader', gives: { points: 6, items: { bronzecoin: 12 } }, parts: [
        { text: 'Meet one at your camp', ar: 'قابل تاجرًا في المخيم', n: 1, now: ({ trader, progress }) => Number(trader.here || progress.deeds.has('traded')) },
        { text: 'Agree on a deal', ar: 'اتفقا على صفقة', n: 1, of: ['trade'], now: ({ progress }) => Number(progress.deeds.has('traded')) },
      ] },
      { id: 'night', icon: 'ui_night', text: 'Last through a cold night', ar: 'انجُ من ليلة باردة', at: 'home', gives: { points: 6, items: { smokedmeat: 4, firewood: 6 } }, parts: [
        { text: 'Keep smoked or dried food', ar: 'احفظ طعامًا مدخّنًا أو مجففًا', n: LARDER, now: (game) => larderOf(game) },
        { text: 'See the morning with a shelter', ar: 'ابقَ حيًّا حتى الصباح مع مأوى', n: 1, of: ['night'] },
      ] },
      { id: 'iron', icon: 'ironaxe', text: 'Work iron', ar: 'اصنع من الحديد', at: 'forge', gives: { points: 8, items: { ironingot: 3, coal: 3 } }, parts: [
        { text: 'Build a forge', ar: 'ابنِ ورشة حدادة', n: 1, of: put('forge') },
        { text: 'Craft an iron tool', ar: 'اصنع أداة حديدية', n: 1, of: make(...IRON) },
      ] },
      { id: 'defend', late: true, icon: 'sentrytower', text: 'Guard the village', ar: 'احمِ القرية', at: 'home', gives: { points: 7, items: { nails: 6, stone: 8 } }, parts: [
        { text: 'Build a palisade or sentry tower', ar: 'ابنِ سورًا أو برج حراسة', n: 1, of: put('palisade', 'palisadegate', 'sentrytower') },
        { text: 'Build an anvil or grindstone', ar: 'ابنِ سندانًا أو حجر شحذ', n: 1, of: put('anvil', 'grindstone') },
      ] },
      { id: 'heir', icon: 'ui_people', text: 'Reach Generation II', ar: 'ابلغ الجيل الثاني', at: 'home', gives: { points: 10, items: { medkit: 1, bread: 4 } }, parts: [
        { text: 'Let an heir take over', ar: 'دع وريثًا يتولى القيادة', n: 1, now: ({ villagers }) => (villagers.people.generation ?? 1) - 1 },
      ] },
      { id: 'medieval', icon: 'stonevault', text: 'Reach the Middle Ages', ar: 'ادخل العصور الوسطى', at: 'camp', gives: { points: 15, plan: true, items: { ironingot: 4, nails: 10 } }, parts: [
        { text: 'Draw two blueprints', ar: 'ارسم مخططين', n: 2, of: make('blueprint'), now: ({ crafting }) => (crafting.era >= 4 ? 2 : 0) },
        { text: 'Craft a windmill', ar: 'اصنع طاحونة هواء', n: 1, now: ({ crafting }) => Number(crafting.era >= 4) },
        { text: 'Build a vault or barn', ar: 'ابنِ قبوًا أو حظيرة', n: 1, of: put('stonevault', 'barn') },
      ] },
    ],
  },
  {
    id: 'kingdom', name: 'Kingdom', ar: 'المملكة', icon: 'keep', past: 5, added: true,
    steps: [
      { id: 'steel', icon: 'steelaxe', text: 'Work steel', ar: 'اصنع من الفولاذ', at: 'forge', gives: { points: 8, items: { steel: 2, coal: 4 } }, parts: [
        { text: 'Harden iron into steel', ar: 'حوّل الحديد إلى فولاذ', n: 1, of: make('steel') },
        { text: 'Craft a steel tool or weapon', ar: 'اصنع أداة أو سلاحًا من الفولاذ', n: 1, of: make('steelaxe', 'steelpickaxe', 'steelshovel', 'longsword', 'halberd', 'warhammer', 'heavycrossbow') },
      ] },
      { id: 'keep', icon: 'keep', text: 'Build a stone keep', ar: 'ابنِ حصنًا حجريًا', at: 'home', gives: { points: 10, items: { stone: 12, plank: 6 } }, parts: [
        { text: 'Forge heavy chains', ar: 'اصنع سلاسل ثقيلة', n: 1, of: make('chains') },
        { text: 'Build a keep or castle', ar: 'ابنِ حصنًا أو قلعة', n: 1, of: put('keep', 'castle') },
      ] },
      { id: 'watch', icon: 'role_knight', text: 'Name your defenders', ar: 'عيّن المدافعين', at: 'folk', gives: { points: 8, items: { arrow: 12, rations: 4 } }, parts: [
        { text: 'Make someone a knight or archer', ar: 'كلّف شخصًا بدور فارس أو رامٍ', n: 1, now: roles(['guard', 'archer']) },
      ] },
      { id: 'feast', icon: 'bakery', text: 'Feed the kingdom', ar: 'أطعم المملكة', at: 'home', gives: { points: 8, items: { spice: 2, grainsack: 2 } }, parts: [
        { text: 'Build a bakery or stone oven', ar: 'ابنِ مخبزًا أو فرنًا حجريًا', n: 1, of: put('bakery', 'bakeoven') },
        { text: 'Bake bread', ar: 'اخبز الخبز', n: 1, of: make('bread') },
      ] },
      { id: 'guild', icon: 'tradingpost_slate', text: 'Open a trading post', ar: 'افتح مركزًا تجاريًا', at: 'home', gives: { points: 12, items: { silvercoin: 6 } }, parts: [
        { text: 'Build a trading post', ar: 'ابنِ مركزًا تجاريًا', n: 1, of: put('tradingpost') },
        { text: 'Name a merchant or steward', ar: 'عيّن تاجرًا أو وكيلًا', n: 1, now: roles(['merchant', 'steward']) },
      ] },
    ],
  },
];
const STEPS = CHAPTERS.flatMap((c) => c.steps);

/** Food that does not go bad, in the bag and in every store. */
export function larderOf({ inventory, world }) {
  let n = 0;
  for (const list of [inventory.slots, ...world.placed.map((o) => o.slots)]) for (const s of list ?? []) if (s && COOKED.has(s.item) && !KEEPS[s.item]) n += s.n;
  return n;
}

/** The steps of an age: [{icon, text, done, goal}], the last one leads into the next age. */
export function stepsOf(progress, era) {
  return progress.goalsOf(era).map((g) => ({
    icon: g.icon, done: g.done, goal: g,
    text: g.key ? `${ERAS[era + 1].name}: make ${/^[aeiou]/i.test(recipeName(g.recipe)) ? 'an' : 'a'} ${recipeName(g.recipe).toLowerCase()}` : g.text,
  }));
}

export class Quests {
  constructor(game, on = {}) {
    this.game = game;
    this.on = on; // done(step, reward), chapter(chapter)
    this.reset();
  }

  /** saved: what toJSON() gave. An older game has none: it goes on where it stands (see catchUp). */
  reset(saved = {}) {
    const known = new Set(STEPS.map((s) => s.id));
    this.done = new Set((Array.isArray(saved?.done) ? saved.done : []).filter((id) => known.has(id)));
    if (this.done.has('axe')) this.done.add('table'); // from before there were Crafting Tables
    // Steps that came later in the making of the game do not call back who has gone past them.
    for (const c of CHAPTERS) {
      const last = c.steps.findLastIndex((s) => !s.late && this.done.has(s.id));
      c.steps.forEach((s, i) => { if (s.late && (i < last || c.steps.every((o) => o.late || this.done.has(o.id)))) this.done.add(s.id); });
    }
    this.seen = {};
    this.folk = undefined; // how many lived here when we last looked
    for (const [key, n] of Object.entries(saved?.seen ?? {})) if (Number.isFinite(n) && n > 0) this.seen[key] = n;
    this.late = saved === null;
    this.wait = 0;
    this.night = saved?.night === true;
  }

  toJSON() { return { done: [...this.done], seen: this.seen, night: this.night }; }

  /** Something happened, n times. */
  note(key, n = 1) {
    this.seen[key] = Math.min(9999, (this.seen[key] ?? 0) + n);
  }

  /** Things were picked up. */
  took(item, n = 1) {
    if (SORT[item] && n > 0) this.note(SORT[item], n);
  }

  /** Something left the workshop. */
  made(recipe) {
    this.note(`make:${recipe.makes ?? recipe.id}`);
    if (recipe.at === 'fire' && ITEMS[recipe.makes]?.food) this.note('cook');
  }

  ate(item) { if (COOKED.has(item)) this.note('eat'); }

  // --- How it stands -----------------------------------------------------------------------

  count({ n, of = [], now }) {
    const have = of.reduce((sum, key) => sum + (this.seen[key] ?? 0), 0);
    return Math.min(n, Math.floor(Math.max(have, now?.(this.game) ?? 0)));
  }

  met(step) { return step.parts.every((p) => this.count(p) >= p.n); }

  /** The chapter that is open now, or null when all are done. */
  get chapter() { return CHAPTERS.find((c) => c.steps.some((s) => !this.done.has(s.id))) ?? null; }

  /** The step to show: {step, part, have} */
  get active() {
    const step = this.chapter?.steps.find((s) => !this.done.has(s.id));
    if (!step) return null;
    const part = step.parts.find((p) => this.count(p) < p.n) ?? step.parts.at(-1);
    return { step, part, have: this.count(part) };
  }

  // --- Going on ------------------------------------------------------------------------------

  update(dt) {
    if (!this.game.player?.character) return; // still choosing who to be
    this.watch(dt);
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.4;
    if (this.late) return this.catchUp();
    const { chapter } = this;
    if (chapter?.added && this.game.crafting.era >= chapter.past && !chapter.steps.some((s) => this.done.has(s.id))) {
      for (const s of chapter.steps) this.done.add(s.id);
      return;
    }
    const step = this.chapter?.steps.find((s) => !this.done.has(s.id) && this.met(s));
    if (!step) return;
    this.complete(step);
    this.wait = PAUSE;
  }

  /** What nobody tells us about: warmth, nights, and what lies in an open store. */
  watch(dt) {
    const { clock, player, world, bag, byFire, villagers } = this.game;
    if (this.chapter === null) return;
    if (byFire && !player.dead) {
      if (!this.seen.fire) this.note('fire');
      if ((this.seen.warm ?? 0) < WARM) this.note('warm', dt);
    }
    if (bag?.isOpen && bag.chest?.slots?.some(Boolean) && !this.seen.store) this.note('store');
    const people = villagers.people.members.length;
    if (people > (this.folk ?? people)) this.note('joined');
    this.folk = people;
    const dark = clock.hour >= 21 || clock.hour < 5;
    if (player.dead) this.night = false;
    else if (dark) this.night = true;
    else if (this.night) {
      this.night = false;
      if (larderOf(this.game) >= LARDER && world.placed.some((o) => OBJECTS[o.type].rest)) this.note('night');
    }
  }

  /** Ticks a step off and hands over its reward. */
  complete(step) {
    const { game } = this;
    const { chapter } = this;
    this.done.add(step.id);
    const { points = 0, items = {}, plan } = step.gives;
    game.progress.earn(points);
    for (const [item, n] of Object.entries(items)) game.give(item, n);
    const r = plan && plansFor(game.crafting.era, game.crafting.plans)[0];
    if (r) game.crafting.plans.add(r.id);
    this.on.done?.(step, { points, items, plan: r || null });
    if (this.chapter !== chapter) this.on.chapter?.(chapter, this.chapter);
  }

  /** A game from before there were goals: what it has done already is ticked off, quietly and without rewards. */
  catchUp() {
    this.late = false;
    const { progress, world, crafting, villagers } = this.game;
    const add = (key, n = 1) => { this.seen[key] = Math.max(this.seen[key] ?? 0, n); };
    for (const id of progress.made) add(`make:${RECIPES.find((r) => r.id === id)?.makes ?? id}`);
    for (const o of world.placed) add(`put:${o.type}`);
    if (crafting.era >= 2) add('make:blueprint', 2);
    if (progress.made.size) for (const kind of ['wood', 'stone', 'berry']) add(kind, 9);
    if (this.seen['make:axe'] || crafting.era) for (const key of [...make('workbench'), ...put('workbench')]) add(key); // it was made without a table then
    if (progress.deeds.has('fire')) for (const [key, n] of [['fire', 1], ['warm', WARM]]) add(key, n);
    if (world.placed.some((o) => o.slots?.some(Boolean))) add('store');
    if (villagers.people.members.length > 1) add('joined');
    for (const p of villagers.people.members) if (p.job) add('family'), add(`role:${p.job}`);
    if (progress.deeds.has('trapped')) add('hunt');
    if (progress.deeds.has('harvest') || progress.deeds.has('field')) for (const key of ['till', 'sow', 'water']) add(key, 4);
    for (const c of CHAPTERS) {
      for (const s of c.steps) if (crafting.era >= c.past || this.met(s)) this.done.add(s.id);
      if (c.steps.some((s) => !this.done.has(s.id))) break;
    }
  }

  // --- For the QA Sandbox ----------------------------------------------------------------------

  skip() {
    const { active } = this;
    if (active) this.complete(active.step);
    return active?.step ?? null;
  }

  restart() { this.reset({}); }
}
