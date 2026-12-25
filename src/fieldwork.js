// Work in the fields: what is in the hand tills, sows, waters, feeds or reaps the tiles it points
// at. Hold and drag with the mouse or a finger, or hold the action button and walk.
import { CROPS, SEEDS, bestIn, harvest, isWet, ripe, sow } from './farm.js';
import { ITEMS } from './items.js';
import { isPool } from './pits.js';
import { TILE_H, TILE_W, keyAt, middleOf } from './soil.js';

const REACH = 190; // px from the player
const EVERY = 0.16; // seconds between two strokes while the button is held
const VERB = { till: 'Till the soil', sow: 'Sow', water: 'Water the soil', feed: 'Spread compost', reap: 'Harvest', dig: 'Dig a pit', bury: 'Fill the pit in' };
const SIGN = { till: '#e8c98a', sow: '#b8e07a', water: '#8cd0e0', feed: '#c8b070', reap: '#ffe08a', dig: '#e0a878', bury: '#c8a070' };
/** What a spade turns up now and then: [item, chance]. */
const FINDS = [['clay', 0.4], ['stone', 0.28], ['flint', 0.08], ['bone', 0.03]];
const POUR = 6; // tiles' worth of water that goes into a pit at one go
const SOON = 1.2; // seconds in which a new pit cannot be filled in by the same tapping finger

export class Fieldwork {
  constructor(game) {
    this.game = game;
    this.wait = 0;
    this.clock = 0; // seconds
    this.burying = false;
    this.last = null; // the point a drag went through last
  }

  get soil() { return this.game.world.soil; }

  get pits() { return this.game.world.pits; }

  /** What the hand does to a field: {kind, size: [wide, high], crop, item}. Any hand can pick what is ripe. */
  get brush() {
    const { held: item } = this.game.inventory;
    const i = ITEMS[item] ?? {};
    if (i.digs) return this.burying ? { kind: 'bury', size: [1, 1], item } : { kind: 'dig', size: i.digs, item, pace: i.pace };
    if (i.hoes) return { kind: 'till', size: i.hoes, item };
    if (SEEDS[item]) return { kind: 'sow', size: [1, 1], item, crop: SEEDS[item] };
    if (i.holds) return { kind: 'water', size: i.pours, item };
    if (i.feeds) return { kind: 'feed', size: i.feeds, item };
    return { kind: 'reap', size: i.reaps ?? [1, 1], item: i.reaps ? item : null };
  }

  /** The slot in the hand. */
  get slot() {
    const { slots, selected } = this.game.inventory;
    return slots[selected];
  }

  /** The middles of the tiles one stroke at this point covers. */
  cells({ size: [w, h] }, x, y) {
    const p = middleOf(x, y);
    const out = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.push({ x: p.x + (i - (w - 1) / 2) * TILE_W, y: p.y + (j - (h - 1) / 2) * TILE_H });
    return out;
  }

  /** Is there something for this brush to do on a tile? */
  fits({ kind, crop }, { x, y }) {
    const t = this.soil.at(x, y);
    const pit = this.pits.at(x, y);
    if (kind === 'dig') return !pit && !this.pits.bar(x, y);
    if (kind === 'bury') return !!pit && !(this.clock - (pit.since ?? -9) < SOON);
    if (kind === 'water' && pit) return pit.water < 0.97;
    if (kind === 'till') return !t && !this.soil.bar(x, y);
    if (!t) return false;
    if (kind === 'sow') return !t.crop && !!CROPS[crop];
    if (kind === 'water') return (t.wet ?? 0) < 0.7;
    if (kind === 'feed') return !(t.fed > 0.5);
    return ripe(t);
  }

  near({ x, y }) {
    const { player } = this.game;
    return Math.hypot(x - player.x, y - player.y) < REACH;
  }

  get busy() {
    const { player, vehicles, survival } = this.game;
    return player.dead || !!vehicles.riding || !!survival.work;
  }

  /** Would a stroke here do anything? */
  can(x, y) {
    if (this.busy || !this.near({ x, y })) return false;
    const { brush } = this;
    return this.cells(brush, x, y).some((c) => this.near(c) && this.fits(brush, c));
  }

  /** Where the action button works: the tile ahead, or the one underfoot. */
  get spot() {
    const { player } = this.game;
    // Nobody digs the ground from under their own feet while there is some ahead.
    const at = ITEMS[this.brush.item]?.digs ? [player.ahead(34), player.ahead(62), player] : [player.ahead(30), player, player.ahead(56)];
    return at.find((p) => this.can(p.x, p.y)) ?? null;
  }

  /** What the action button would do in the field, or null. */
  get label() {
    const { spot, brush } = this;
    if (brush.kind === 'water') {
      const { water = 0 } = this.slot;
      if (this.game.survival.atWater && water < ITEMS[brush.item].holds) return `Fill the ${ITEMS[brush.item].name.toLowerCase()}`;
      return spot ? (water ? `${this.pits.at(spot.x, spot.y) ? 'Pour into the pit' : VERB.water} (${water} left)` : 'Empty. Fill it at a river or a well') : null;
    }
    if (!spot) return null;
    if (brush.kind === 'sow') return `Sow ${CROPS[brush.crop].name}`;
    if (brush.kind === 'reap') return `Harvest the ${CROPS[this.soil.at(spot.x, spot.y)?.crop]?.name ?? 'field'}`;
    return VERB[brush.kind];
  }

  /** Why there is nothing to do here, when someone tries all the same. */
  get why() {
    const { player } = this.game;
    const p = player.ahead(30);
    return {
      till: this.soil.bar(p.x, p.y), sow: 'Sow on bare soil. Till some with a hoe first', water: this.slot?.water ? 'Point at dry soil to water it' : 'It is empty. Fill it at a river, a well or a channel',
      feed: 'Spread it on tilled soil', dig: this.pits.bar(p.x, p.y), bury: 'There is no pit here', reap: 'Nothing is ripe here',
    }[this.brush.kind];
  }

  /** The action button went down. Returns whether that was meant for the field. */
  act() {
    const { brush, spot } = this;
    if (brush.kind === 'water' && this.fill()) return true;
    if (!spot) return false;
    this.stroke(spot.x, spot.y, true);
    this.wait = Math.max(EVERY * 2.4, brush.pace ?? 0);
    return true;
  }

  /** Fills the vessel in the hand, if there is water here. */
  fill() {
    const { survival, hud, audio, player, renderer } = this.game;
    const { slot } = this;
    const { holds } = ITEMS[slot?.item] ?? {};
    if (!holds || (slot.water ?? 0) >= holds || !survival.atWater) return false;
    if (survival.atSpring) slot.water = holds;
    else slot.water = (slot.water ?? 0) + this.pits.draw(survival.pool, holds - (slot.water ?? 0));
    audio.play('step_water', player);
    renderer.nature.ring?.(player.ahead(24).x, player.ahead(24).y, 0.7);
    hud.toast(`${slot.water < holds ? 'The pit gave what it had' : 'Filled'}. Enough for ${slot.water} tiles`);
    return true;
  }

  /** One stroke of the brush. first: say why, if nothing comes of it. Returns how many tiles changed. */
  stroke(x, y, first = false) {
    if (this.busy) return 0;
    const { brush } = this;
    const { hud, player, inventory } = this.game;
    if (brush.kind === 'water' && !(this.slot.water > 0)) {
      if (first && !this.fill()) hud.toast('It is empty. Fill it at a river, a well or a channel');
      return 0;
    }
    const cells = this.cells(brush, x, y).filter((c) => this.near(c) && this.fits(brush, c));
    let done = 0;
    const got = {};
    for (const c of cells) {
      if ((brush.kind === 'till' || brush.kind === 'dig') && player.stamina < 5) {
        if (first || !done) hud.toast('You are too tired to dig. Rest a moment');
        break;
      }
      if (brush.item && inventory.held !== brush.item) break; // used up, or broken
      this[brush.kind](c, brush, got);
      done++;
    }
    if (!done) return 0;
    this.show(brush, x, y, got);
    return done;
  }

  // --- The strokes, one tile each ---------------------------------------------------------

  till(c, { item }) {
    const { player, survival, practise } = this.game;
    if (!this.soil.till(c.x, c.y)) return;
    player.stamina = Math.max(0, player.stamina - ITEMS[item].strain);
    survival.feedback.dust(c.x, c.y + 6, 0, 3, 'mud');
    practise?.call(this.game, 'farmer', 0.3);
    this.game.quests?.note('till');
    this.wear(item);
  }

  dig(c, { item }, got) {
    const { player, survival, practise, quests } = this.game;
    const pit = this.pits.dig(c.x, c.y);
    if (!pit) return;
    Object.defineProperty(pit, 'since', { value: this.clock, enumerable: false });
    player.stamina = Math.max(0, player.stamina - ITEMS[item].strain);
    survival.feedback.dust(c.x, c.y + 6, 0, 5, 'mud');
    practise?.call(this.game, 'miner', 0.4);
    quests?.note('dig');
    for (const [id, chance] of FINDS) if (Math.random() < chance) got[id] = (got[id] ?? 0) + 1;
    this.wear(item);
  }

  bury(c, { item }) {
    this.pits.fillIn(this.pits.at(c.x, c.y));
    this.game.survival.feedback.dust(c.x, c.y + 4, 0, 5, 'mud');
    this.wear(item);
  }

  sow(c, { item, crop }) {
    const { inventory, progress, hud } = this.game;
    if (!inventory.take(item, 1)) return;
    sow(this.soil.at(c.x, c.y), crop);
    this.game.quests?.note('sow');
    if (!this.told?.has(crop)) (this.told ??= new Set()).add(crop) && hud.toast(`${CROPS[crop].name[0].toUpperCase()}${CROPS[crop].name.slice(1)} grow best in ${bestIn(crop)}`, 3);
    if (this.sownCount() >= 6) progress?.deed('field');
  }

  sownCount() {
    let n = 0;
    for (const t of this.soil.tiles.values()) if (t.crop) n++;
    return n;
  }

  water(c) {
    const { slot } = this;
    if (!(slot.water > 0)) return;
    const pit = this.pits.at(c.x, c.y);
    if (pit) {
      const n = Math.min(slot.water, POUR);
      slot.water -= n;
      const was = isPool(pit);
      this.pits.pour(pit, n);
      this.game.quests?.note('pour');
      if (!was && isPool(pit)) this.game.quests?.note('pool');
      this.game.survival.burst(c.x, c.y - 4, '#a9dfe2', 6);
      this.game.renderer.nature.ring?.(c.x, c.y, 0.8);
      return;
    }
    slot.water--;
    this.game.quests?.note('water');
    this.soil.at(c.x, c.y).wet = 1;
    this.game.renderer.nature.ring?.(c.x, c.y, 0.4);
  }

  feed(c, { item }) {
    if (this.game.inventory.take(item, 1)) this.soil.at(c.x, c.y).fed = 1;
  }

  reap(c, { item }, got) {
    const { progress, player } = this.game;
    const more = (progress?.has('selection') ? 2 : 0) + (item ? 2 : 0) + (player.effects?.forage ?? 0);
    for (const [id, n] of harvest(this.soil.at(c.x, c.y), more)) got[id] = (got[id] ?? 0) + n;
    this.game.practise('farmer', 1);
    progress?.deed('harvest');
    if (item) this.wear(item);
  }

  wear(item) {
    if (this.game.inventory.wear(item)) this.game.hud.toast(`Your ${ITEMS[item].name.toLowerCase()} broke`, 2.6);
  }

  /** What one sees and hears of a stroke. */
  show({ kind }, x, y, got) {
    const { player, audio, renderer, feel, survival, camera } = this.game;
    if (Math.abs(x - player.x) > 14 && !player.moving) player.facing = x < player.x ? 'left' : 'right';
    if (!player.moving) player.animator.act(kind === 'dig' || kind === 'bury' ? 'mine' : 'forage');
    audio.play({ till: 'step_mud', sow: 'step_grass', water: 'step_water', feed: 'step_sand', dig: 'step_mud', bury: 'step_sand', reap: 'pick' }[kind], { x, y });
    if (kind === 'till' || kind === 'dig') camera.shake(1);
    const items = Object.entries(got);
    for (const [item, n] of items) {
      this.game.give(item, n, { x, y });
      feel.toBag(item, x, y - 12);
    }
    if (items.length) {
      renderer.nature.gain(items, x, y, player);
      survival.above(`+${items[0][1]}`, { item: items[0][0] });
    }
  }

  // --- Dragging ------------------------------------------------------------------------------

  /** A press at a point of the world. Returns true to keep the pointer, so that dragging works the field. */
  press(x, y) {
    if (this.game.creator.isOpen || this.game.sandbox?.tapTeleport) return false;
    this.aim(x, y);
    if (!this.can(x, y)) return this.release() ?? false;
    this.last = null;
    return true;
  }

  /** With a shovel: a press on a pit fills it in, and one on the ground digs. */
  aim(x, y) { this.burying = !!ITEMS[this.game.inventory.held]?.digs && !!this.pits.at(x, y); }

  drag(x, y) {
    const from = this.last ?? { x, y };
    const first = !this.last;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x - from.x) / (TILE_W * 0.6), Math.abs(y - from.y) / (TILE_H * 0.6))));
    for (let i = 1; i <= Math.min(n, 24); i++) {
      const p = { x: from.x + ((x - from.x) * i) / n, y: from.y + ((y - from.y) * i) / n };
      const key = keyAt(p.x, p.y);
      if (key === this.lastKey && !first) continue;
      this.lastKey = key;
      this.stroke(p.x, p.y, first);
    }
    this.last = { x, y };
  }

  release() {
    this.last = this.lastKey = null;
    this.burying = false;
  }

  update(dt) {
    this.wait -= dt;
    this.clock += dt;
    const { input } = this.game;
    if (!input.acting || this.wait > 0 || this.busy) return;
    const { spot, brush } = this;
    this.wait = brush.pace ?? EVERY;
    if (spot && !(brush.kind === 'water' && !(this.slot.water > 0)) && this.stroke(spot.x, spot.y)) input.worked = true;
  }

  /** The tiles the next stroke would work on. */
  attach(renderer) {
    renderer.addLayer('ground', (r) => {
      const { brush } = this;
      if (this.busy || (brush.kind === 'reap' && !brush.item && !this.pointed)) return;
      const at = this.pointed ?? this.spot;
      if (!at) return;
      for (const c of this.cells(brush, at.x, at.y)) {
        if (!this.near(c) || !this.fits(brush, c)) continue;
        const [x, y] = [Math.round(c.x - TILE_W / 2) + 1, Math.round(c.y - TILE_H / 2) + 1];
        const [w, h] = [TILE_W - 2, TILE_H - 2];
        for (const [a, b, l, t] of [[0, 0, 8, 2], [0, 0, 2, 7], [w - 8, 0, 8, 2], [w - 2, 0, 2, 7], [0, h - 2, 8, 2], [0, h - 7, 2, 7], [w - 8, h - 2, 8, 2], [w - 2, h - 7, 2, 7]]) r.rect(x + a, y + b, l, t, SIGN[brush.kind]);
      }
    });
  }

  /** The point under the mouse, if a stroke there would do something. */
  get pointed() {
    const { input, camera } = this.game;
    if (!input.hovering) return null;
    const p = camera.screenToWorld(input.pointer.x, input.pointer.y);
    return this.can(p.x, p.y) ? p : null;
  }

  /** Is a tile dry that needs water? For the hint line and the QA panel. */
  get thirsty() { return [...this.soil.tiles.values()].filter((t) => t.crop && !isWet(t)).length; }
}
