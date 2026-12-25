// Wires the parts together and runs the loop.
//
// A later phase adds a system: game.systems.push({ update(dt, game) {...} }),
// and draws through renderer.addSource / addLayer / addLight.
import { drawTorchEmbers } from './atmosphere.js';
import { CHUNK_PX, REACH } from './config.js';
import { Camera } from './camera.js';
import { Clock } from './clock.js';
import { CraftPanel } from './craftPanel.js';
import { Crafting, craftOf, recipeName, workSound } from './crafting.js';
import { Creator } from './creator.js';
import { Wardrobe } from './garments.js';
import { heatAt, newFire } from './fire.js';
import { addFamilyArt } from './familyArt.js';
import { drawEmote, signUp } from './emotes.js';
import { FamilyPanel, HeirPanel } from './familyPanel.js';
import { GATHER } from './gather.js';
import { AgeBuildings } from './ageBuildings.js';
import { addFarmArt } from './farmArt.js';
import { addErasArt } from './erasArt.js';
import { Buildings, isBuilt, isWorkedOn, typeOf } from './buildings.js';
import { addScaffoldArt } from './scaffoldArt.js';
import { SiteArt } from './siteArt.js';
import { Civilization } from './civilization.js';
import { addHomesteadArt } from './homesteadArt.js';
import { addMenuArt } from './menuArt.js';
import { Fieldwork } from './fieldwork.js';
import { Pests } from './pests.js';
import { addAgesArt } from './agesArt.js';
import { Minimap } from './minimap.js';
import { addStationArt } from './stationArt.js';
import { Placement } from './placement.js';
import { mend } from './production.js';
import { handsOf, practise } from './skills.js';
import { AgesPanel } from './agesPanel.js';
import { Progress } from './ages.js';
import { putUp } from './build.js';
import { JOINED } from './grid.js';
import { Herd } from './herd.js';
import { Vehicles } from './vehicles.js';
import { WorldMap } from './worldMap.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { Inventory, ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { BagPanel } from './bagPanel.js';
import { FirePanel } from './panels.js';
import { Player } from './player.js';
import { Renderer } from './renderer.js';
import { Sandbox } from './sandbox.js';
import { QUALITY } from './lighting.js';
import { LightLevels } from './ui.js';
import { loadGame, saveGame } from './save.js';
import { menu } from './mainMenu.js';
import { TitleScene } from './titleScene.js';
import { DebugHud } from './debugHud.js';
import { GamePanel } from './gamePanel.js';
import { SHEETS, addSheet, loadSprites } from './sprites.js';
import { Survival } from './survival.js';
import { cleanLook } from './survivor.js';
import { SPECIES } from './animals.js';
import { JOBS, roman } from './people.js';
import { Villagers } from './villagers.js';
import { Homes } from './homes.js';
import { HomeArt } from './homeArt.js';
import { Hauling } from './hauling.js';
import { burnPlazas, mendPlaza } from './plaza.js';
import { DIFFICULTY, FRESH, eat } from './vitals.js';
import { addItemArt } from './itemArt.js';
import { addWildArt } from './wildArt.js';
import { drawBadge } from './targetArt.js';
import { WebglPost } from './webglPost.js';
import { Places } from './places.js';
import { Raids } from './raids.js';
import { Tracks } from './tracks.js';
import { Traps } from './traps.js';
import { Trader } from './traders.js';
import { TradePanel } from './tradePanel.js';
import { GameAudio } from './audio.js';
import { Feel } from './feel.js';
import { QuestPanel } from './questPanel.js';
import { Quests } from './quests.js';
import { Records } from './records.js';
import { World } from './world.js';

const MAX_PIXELS = 5e6; // of the canvas, while the shader is on

class Game {
  constructor(sprites) {
    this.canvas = document.getElementById('game');
    this.camera = new Camera();
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.camera.steady = calm.matches;
    calm.addEventListener('change', () => (this.camera.steady = calm.matches));
    this.renderer = new Renderer(this.canvas, this.camera, sprites);
    this.post = new WebglPost(this.canvas, document.getElementById('post'));
    this.clock = new Clock();
    this.player = new Player();
    this.inventory = new Inventory();
    this.systems = [];
    this.input = new Input(this.canvas, document.getElementById('stick'), {
      tap: (x, y) => this.tap(x, y),
      press: (x, y) => this.press(x, y),
      drag: (x, y) => {
        const p = this.camera.screenToWorld(x, y);
        this.fieldwork.drag(p.x, p.y);
      },
      release: () => this.fieldwork?.release(),
      zoomStep: (dir) => this.camera.zoomStep(dir),
      pinch: (ratio) => this.camera.pinch(ratio),
      key: (code) => this.key(code),
    });

    this.audio = new GameAudio(this);
    this.hud = new Hud(this, sprites);
    this.feel = new Feel(this);
    this.creator = new Creator(this, sprites);
    this.firePanel = new FirePanel(this);
    this.bag = new BagPanel(this);
    this.survival = new Survival(this);
    this.villagers = new Villagers(this);
    this.homes = new Homes(this);
    this.hauling = new Hauling(this);
    this.crafting = new Crafting(this, {
      done: (recipe, era) => this.crafted(recipe, era),
      stopped: (why) => why && this.hud.toast(why),
      beat: (recipe) => this.audio.play(workSound(recipe), null, 0.7),
    });
    this.buildings = new Buildings(this);
    this.siteArt = new SiteArt(this);
    this.civilization = new Civilization(this);
    this.progress = new Progress(this, {
      goal: (goal, points) => this.player.cheer() ?? (!this.quests.chapter && this.hud.toast(`Goal reached: ${goal.text}. +${points} research points`, 4)),
      learned: (r) => this.hud.toast(`${r.name}: ${r.text}`, 4),
    });
    this.herd = new Herd(this);
    this.vehicles = new Vehicles(this);
    this.tracks = new Tracks(this);
    this.traps = new Traps(this);
    this.raids = new Raids(this);
    this.places = new Places(this);
    this.records = new Records(this);
    this.quests = new Quests(this, {
      done: (step, reward) => this.questPanel.cheer(step, reward),
      chapter: (was, next) => this.questPanel.close(was, next),
    });
    this.questPanel = new QuestPanel(this);
    this.trader = new Trader(this);
    this.tradePanel = new TradePanel(this);
    this.placement = new Placement(this);
    this.fieldwork = new Fieldwork(this);
    this.pests = new Pests(this);
    this.map = new WorldMap(this);
    this.minimap = new Minimap(this);
    this.agesPanel = new AgesPanel(this);
    this.craftPanel = new CraftPanel(this);
    this.familyPanel = new FamilyPanel(this);
    this.heirPanel = new HeirPanel(this);
    this.debug = new DebugHud(this);
    this.gamePanel = new GamePanel(this);
    this.slot = 1; // where this game is kept, see slots.js
    this.difficulty = 'normal';
    this.titleScene = new TitleScene(this);
    this.titleScene.stage();

    this.lightLevels = new LightLevels(this);
    this.lightLevels.show(document.getElementById('gameLight'));
    this.sandbox = new Sandbox(this);
    this.systems.push(
      { update: (dt) => { this.clock.update(dt); this.world.now = this.clock.day * 24 + this.clock.hour; } },
      { update: (dt) => (this.player.dead ? this.player.lie(dt) : this.vehicles.riding || this.player.update(dt, this.input.direction, this)) },
      { update: (dt) => this.vehicles.update(dt, this.input.direction) },
      { update: (dt) => this.herd.update(dt) },
      { update: (dt) => this.progress.update(dt) },
      { update: (dt) => this.map.update(dt) },
      { update: (dt) => this.minimap.update(dt) },
      { update: (dt) => this.audio.update(dt) },
      { update: (dt) => this.records.update(dt) },
      { update: (dt) => this.quests.update(dt) },
      { update: (dt) => this.questPanel.update(dt) },
      { update: () => this.agesPanel.update() },
      { update: (dt) => this.survival.update(dt) },
      { update: (dt) => this.tracks.update(dt) },
      { update: () => this.traps.update() },
      { update: (dt) => this.raids.update(dt) },
      { update: (dt) => this.places.update(dt) },
      { update: (dt) => this.trader.update(dt) },
      { update: () => this.tradePanel.update() },
      { update: (dt) => this.fieldwork.update(dt) },
      { update: (dt) => this.pests.update(dt) },
      { update: (dt) => this.crafting.update(dt) },
      { update: (dt) => burnPlazas(this.world, dt, (o) => this.survival.rainAt(o)) },
      { update: (dt) => this.homes.update(dt) },
      { update: (dt) => this.villagers.update(dt) },
      { update: (dt) => this.civilization.updateCivilization(dt) },
      { update: (dt) => this.renderer.nature.update(dt, { world: this.world, bodies: this.walkers, rain: this.survival.rain }) },
      { update: (dt) => this.placement.update(dt) },
      { update: (dt) => this.familyPanel.update(dt) },
      { update: () => this.firePanel.update() },
      { update: () => this.bag.update() },
      { update: () => this.craftPanel.update() },
      { update: (dt) => this.sandbox.update(dt) },
    );
    this.renderer.addLayer('ground', (r, view) => this.tracks.draw(r, view));
    new AgeBuildings(this).attach(this.renderer);
    this.siteArt.attach(this.renderer);
    new HomeArt(this).attach(this.renderer);
    this.civilization.attach(this.renderer);
    this.renderer.addLight((view, add) => {
      const { stormy, weather } = this.survival;
      if (!stormy || !weather.bolt) return;
      const { x, y } = weather.boltSpot(this.camera.view(0));
      add(x, y, 320, weather.flash, 'bolt');
    });
    this.placement.attach(this.renderer);
    this.fieldwork.attach(this.renderer);
    this.pests.attach(this.renderer);
    this.herd.attach(this.renderer);
    this.trader.attach(this.renderer);
    this.renderer.addSource((view, add) => {
      this.herd.addTo(add, this.renderer.time, this.renderer.art, view);
      this.traps.addTo(add, this.renderer.time, this.renderer.art, view);
      if (this.vehicles.riding || this.onTitle) return;
      // At work the body stands in front of what it works on, so the tool is seen to land.
      const front = this.survival.work ? 14 : 0;
      add({ footY: this.player.y + front, x: this.player.x, shadow: this.player.wading ? 0 : 17, draw: (r) => this.player.draw(r, this.survival.inHand) });
    });
    this.renderer.addLayer('top', (r) => this.drawTargetBadge(r));
    this.survival.attach(this.renderer);
    this.villagers.attach(this.renderer);
    this.renderer.addLayer('top', (r) => {
      const { player } = this;
      if (player.sign && !player.dead && !this.vehicles.riding && !this.survival.work && signUp(r.time)) drawEmote(r, player.sign, player.x, player.y - 78 * (player.size ?? 1), r.time);
    });
    this.minimap.attach(this.renderer);
    // A faint copy on top when something hides the player.
    this.renderer.addLayer('top', (r) => !this.vehicles.riding && !this.onTitle && this.player.hiddenBy(r.list) && this.player.draw(r, null, 0.3));
    this.renderer.addLayer('top', (r) => {
      if (this.survival.inHand !== 'torch') return;
      const { x, y } = this.player.flame;
      drawTorchEmbers(r, x, y, r.time, r.lighting.quality.particles);
    });
    this.renderer.addLight((view, add) => {
      const { light, glow = 'torch' } = ITEMS[this.inventory.held] ?? {};
      if (light) add(this.player.x, this.player.y - 30, light, 0.9, glow);
    });

    // Every button of the page clicks, but the hand: that has the sound of what it does.
    addEventListener('click', (e) => e.target.closest?.('button:not(#act), input[type=checkbox]') && this.audio.play('click'), { passive: true, capture: true });
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 350)); // an iPhone knows its new size only after it has turned
    for (const kind of ['pointerdown', 'keydown', 'touchend']) addEventListener(kind, () => this.audio.wake(), { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.audio.sleep() : this.audio.ctx && this.audio.wake()));
    addEventListener('pagehide', () => saveGame(this));
    document.addEventListener('visibilitychange', () => document.hidden && saveGame(this));
    this.resize();
    this.camera.jumpTo(...this.titleScene.spot());
    this.instant = false; // the title paints its land bit by bit, behind a picture of its own
  }

  // --- What the player is about to act on -------------------------------------------

  /** Everyone who can bend grass and stir water. */
  get walkers() {
    const { player, villagers, survival } = this;
    return [player, ...villagers.bodies.values(), ...survival.animals.list, ...this.herd.list];
  }

  /**
   * What to mark: the thing under the mouse if it is within reach, else what the action
   * button would act on, else the thing under the mouse in a paler colour.
   */
  get focus() {
    if (this.player.dead || this.survival.work || this.vehicles.riding) return null;
    const { hover } = this;
    const prey = this.survival.aim()?.animal;
    const mine = prey ? { animal: prey } : this.trader.within(this.player) ? { trader: this.trader } : this.person ? { person: this.person } : this.target ? { object: this.target } : null;
    const near = hover && (hover.object ? this.inReach(hover.object) : hover.person ? this.villagers.within(hover.person, this.player) : hover.trader ? this.trader.within(this.player) : hover.pet ? true : this.armed);
    if (near) return { target: hover, color: '#ffe08a', near: true };
    if (mine) return { target: mine, color: '#ffe08a', near: true };
    return hover ? { target: hover, color: '#d8cba8', near: false } : null;
  }

  /** Which badge belongs to a target: {icon, missing}. */
  badgeFor({ object: o, animal, person, pet, trader }) {
    const { inventory, survival } = this;
    if (trader) return { icon: 'ui_trade' };
    if (pet) return { icon: 'ui_heart' };
    if (person) return { icon: 'talk' };
    if (animal) return { icon: this.armed ? inventory.held : 'woodspear', missing: !this.armed };
    const { item, use } = OBJECTS[o.type];
    if (item) return { icon: 'hand' };
    if (use === 'fire' && o.state === 'unlit') return { icon: ['handdrill', 'flint'].find((i) => inventory.count(i)) ?? 'twig' };
    if (use === 'fire') return { icon: o.state === 'ash' ? 'hand' : 'firewood' };
    if (use !== 'gather') return { icon: 'hand' };
    const job = survival.job(o);
    if (job.needs) return { icon: job.needs, missing: true };
    if (!job.usesTool) return { icon: 'hand' };
    const { held } = inventory;
    return { icon: ITEMS[held]?.tool?.kind === job.usesTool ? held : inventory.bestTool(job.usesTool) };
  }

  drawTargetBadge(r) {
    const at = r.marked;
    if (!at?.near) return;
    const { object, animal, person, pet, trader } = at.target;
    if (object && isWorkedOn(object)) return; // its sign is there already
    const p = object ?? animal ?? person ?? pet ?? trader;
    const { icon, missing } = this.badgeFor(at.target);
    const entry = r.list.find((d) => r.isMarked(d));
    const height = entry?.box ? p.y - entry.box.y0 : 40;
    // Trees are taller than the screen is patient: their badge hangs beside the trunk.
    drawBadge(r, icon, p.x, p.y - Math.min(height, object ? 74 : 90) - 4 - Math.round(Math.sin(r.time * 3) + 1), missing);
  }

  // --- Worlds ---------------------------------------------------------------

  /** A fresh game, from the character screen on. */
  newWorld(seed) {
    const last = this.player.character;
    this.layWorld(seed);
    this.creator.open('new', last);
  }

  /** Untouched land with a first camp, and nobody in it yet. */
  layWorld(seed) {
    this.difficulty = 'normal';
    this.world = new World(seed);
    const { camp } = this.world.gen;
    this.world.place('campfire', camp.x, camp.y);
    Object.assign(this.clock, new Clock(), { frozen: this.clock.frozen });
    Object.assign(this.player, FRESH, { facing: 'front' }, this.world.freeSpot(camp.x - 54, camp.y + 6));
    this.inventory.slots.fill(null);
    this.inventory.selected = 0;
    this.crafting.era = 0;
    this.crafting.plans.clear();
    for (const part of [this.pests, this.tracks, this.traps, this.raids, this.places, this.records, this.quests, this.trader]) part.reset();
    this.survival.reset();
    this.villagers.reset();
    this.homes.reset();
    this.progress.reset();
    this.herd.reset();
    this.vehicles.reset();
    this.map.reset();
    this.minimap.reset();
    this.renderer.reset();
    this.snapView();
    this.player.setCharacter(null);
  }

  /** Called by the character screen. mode: 'new' game, 'continue' an older save, or 'edit' from the QA Sandbox. */
  setCharacter(character, leftovers, mode) {
    this.player.setCharacter(character);
    this.villagers.meet(character);
    if (mode !== 'edit') for (const [item, n] of Object.entries(leftovers)) this.give(item, n);
    if (mode === 'next') this.hud.toast(`${character.name} finds the old camp and starts again`, 4);
    if (mode === 'new') this.hud.toast(`Day 1, ${character.name}. Make a fire before dark.`, 4);
    if (!saveGame(this) && mode !== 'edit') this.hud.toast('This device has no room to save. Export your game from the menu now and then', 6);
  }

  /** Into the bag, or onto the ground if there is no room. */
  give(item, n, from) {
    const left = this.inventory.add(item, n);
    if (!left) return;
    const o = this.world.place(item, this.player.x + 30, this.player.y + 10, left);
    if (from) this.renderer.nature.hop(o, from.x, from.y);
  }

  restore(s) {
    this.difficulty = DIFFICULTY[s.difficulty] ? s.difficulty : 'normal';
    this.world = new World(s.seed, s.gen ?? 1);
    this.world.removed = new Set(s.removed);
    this.world.placed = s.placed.filter((o) => OBJECTS[o.type]);
    // Fires from before they had states were always burning.
    for (const o of this.world.fires) if (!o.state) Object.assign(o, newFire('lit', 140));
    for (const o of this.world.placed) {
      mend(o);
      mendPlaza(o);
      if (o.slots) o.slots = o.slots.map((slot) => (ITEMS[slot?.item] ? slot : null));
    }
    this.buildings.reset();
    this.crafting.era = s.era ?? 0;
    this.crafting.plans = new Set(s.plans ?? []);
    this.tracks.reset();
    this.traps.reset();
    this.raids.reset(s.raids);
    this.places.reset(s.places);
    this.trader.reset(s.trader);
    this.quests.reset(s.quests ?? null);
    this.records.reset(s.records, { era: s.era ?? 0, generation: s.people?.generation ?? 1, day: s.clock.day - 1 });
    this.world.marks = new Map(s.marks ?? []);
    this.world.soil.load(s.soil);
    this.world.pits.load(s.pits);
    this.pests.reset();
    this.world.nextId = s.nextId;
    this.world.regrow = new Map(s.regrow ?? []);
    Object.assign(this.player, { thirst: 100 }, s.player); // older saves know no thirst
    Object.assign(this.player, this.world.freeSpot(this.player.x, this.player.y));
    Object.assign(this.clock, s.clock);
    this.inventory.slots = this.inventory.slots.map((_, i) => (ITEMS[s.slots[i]?.item] ? s.slots[i] : null));
    this.inventory.selected = s.selected;
    this.survival.reset();
    this.villagers.reset(s.people);
    this.homes.reset();
    this.progress.reset(s.progress);
    this.herd.reset(s.herd);
    this.vehicles.reset();
    this.map.reset(s.seen);
    this.minimap.reset(s.minimap);
    if (s.torchLeft > 0) this.survival.torchLeft = s.torchLeft;
    if (s.character) {
      const wardrobe = new Wardrobe(s.character, s.character.trait);
      this.villagers.meet({ ...s.character, look: { ...cleanLook(s.character.look), grows: s.character.look.grows }, outfit: wardrobe.outfit, made: wardrobe.made, sewn: wardrobe.sewn });
    } else this.creator.open(s.character === undefined ? 'continue' : 'new');
  }

  /** Another saved game takes the place of this one, while the page stays open. */
  swap(save) {
    this.crafting.stop();
    this.closePanels();
    this.input.clear();
    this.gaze = this.hover = this.target = this.person = null;
    this.restore(save);
    this.renderer.reset();
    this.snapView();
    this.tick(0);
  }

  // --- To and from the title screen, see mainMenu.js ----------------------------------

  /** The game in a slot, checked and ready for enter(), or null. */
  saved(slot) { return loadGame(slot); }

  /** Plays the game that was saved in a slot. */
  enter(slot, save) {
    this.arrive(slot);
    this.swap(save);
  }

  /** Starts a new game, to be kept in an empty slot. era: only to try a later age. */
  begin({ slot, seed, difficulty = 'normal', era = 0 }) {
    this.arrive(slot);
    this.newWorld(seed);
    this.difficulty = difficulty;
    this.crafting.era = era;
    for (let i = 1; i <= era; i++) this.records.ages[i] = null; // not reached by playing
    this.tick(0);
  }

  arrive(slot) {
    this.titleScene.end();
    this.slot = slot;
    this.clearUp();
    this.gamePanel.before = null; // that was another slot
  }

  /** The game stops and the title's land takes its place. Whoever calls this has saved it. */
  leave() {
    this.crafting.stop();
    this.clearUp();
    this.creator.close();
    this.player.setCharacter(null);
    this.titleScene.stage();
    this.tick(0);
  }

  clearUp() {
    this.closePanels();
    this.sandbox.toggle(false);
    this.input.clear();
    this.gaze = this.hover = this.target = this.person = null;
    document.getElementById('toast').classList.remove('show');
    document.getElementById('death').hidden = true;
    this.hud.shown = {};
  }

  /** The leader has died and `id` takes over, where they stand. */
  succeed(id) {
    const { player, villagers } = this;
    const { people } = villagers;
    const name = player.name;
    villagers.bury(player);
    const heir = people.succeed(id);
    villagers.bodies.delete(id);
    villagers.meet(heir.character);
    Object.assign(player, FRESH, { hunger: Math.max(50, heir.food), facing: 'front', cause: 'their wounds' }, this.world.freeSpot(heir.x, heir.y));
    this.survival.work = null;
    this.survival.animals.clear();
    this.snapView();
    this.hud.toast(`Generation ${roman(people.generation)} begins. ${heir.character.name} leads after ${name}.`, 5);
    saveGame(this);
  }

  respawn() {
    const { camp } = this.world.gen;
    const { lead } = this.villagers.people;
    if (lead && lead.age >= lead.span + this.progress.years) { // died of old age with nobody to follow: someone new finds the camp
      this.villagers.people.leave(lead, 'died');
      this.villagers.people.leadId = null;
      this.villagers.bury(this.player);
      Object.assign(this.player, FRESH, this.world.freeSpot(camp.x - 54, camp.y + 6));
      this.snapView();
      this.player.setCharacter(null);
      this.creator.open('next');
      return;
    }
    Object.assign(this.player, FRESH, { hunger: 60 }, this.world.freeSpot(camp.x - 54, camp.y + 6));
    this.survival.animals.clear();
    this.snapView();
  }

  /** Puts the camera straight on the player and paints the whole view at once. */
  snapView() {
    this.camera.jumpTo(this.player.x, this.player.y - 26);
    this.instant = true;
  }

  /** The panel of a pet, from its little picture or a tap on it. */
  openPet(pet) {
    if (Math.hypot(pet.x - this.player.x, pet.y - this.player.y) > 420) return this.hud.toast(`Your ${pet.kind} is too far away. A training whistle calls it`, 2.6);
    if (this.firePanel.fire?.pet === pet) return this.firePanel.close();
    return this.firePanel.open({ pet });
  }

  /** Talks business with whoever stands there. */
  openTrade() {
    if (this.trader.within(this.player)) this.tradePanel.open(this.trader);
    else this.hud.toast('Too far away. Walk closer.');
  }

  /** One panel at a time. */
  closePanels(except) {
    if (except !== this.firePanel) this.firePanel.close();
    if (except !== this.bag) this.bag.toggle(false);
    if (except !== this.tradePanel) this.tradePanel.close();
    if (except !== this.craftPanel) this.craftPanel.toggle(false);
    if (except !== this.familyPanel) this.familyPanel.toggle(false);
    if (except !== this.agesPanel) this.agesPanel.toggle(false);
    if (except !== this.map) this.map.toggle(false);
    if (except !== this.questPanel) this.questPanel.toggle(false);
    if (except !== this.gamePanel) this.gamePanel.toggle(false);
  }

  // --- Actions --------------------------------------------------------------

  key(code) {
    if (this.onTitle || this.creator.isOpen || this.heirPanel.isOpen) return false;
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
    if (digit) this.select((Number(digit[1]) + 9) % 10);
    else if (code === 'F9') this.sandbox.toggle();
    else if (code === 'F3') this.debug.toggle();
    else if (code === 'KeyE') this.act();
    else if (code === 'KeyF') this.useHeld();
    else if (code === 'KeyC') this.craftPanel.toggle();
    else if (code === 'KeyB') this.bag.toggle();
    else if (code === 'KeyP') this.familyPanel.toggle();
    else if (code === 'KeyG') this.agesPanel.toggle();
    else if (code === 'KeyM') this.map.toggle();
    else if (code === 'KeyN') this.minimap.fold();
    else if (code === 'KeyJ') this.questPanel.toggle();
    else if (code === 'KeyV') this.hud.toggleSound();
    else if (code === 'Escape') {
      const open = !!document.querySelector('.panel:not([hidden]), #craftPanel:not([hidden]), #tradePanel:not([hidden])');
      this.closePanels();
      this.sandbox.toggle(false);
      if (!open && !this.placement.open) this.gamePanel.toggle(true);
    } else if (code === 'Equal' || code === 'NumpadAdd') this.camera.zoomStep(1);
    else if (code === 'Minus' || code === 'NumpadSubtract') this.camera.zoomStep(-1);
    else return false;
    return true;
  }

  /** Does a press here start work in the field? Then dragging goes on with it. */
  press(sx, sy) {
    const p = this.camera.screenToWorld(sx, sy);
    if (this.placement.open || !this.fieldwork.press(p.x, p.y)) return false;
    const hit = this.renderer.pick(p.x, p.y);
    return !hit?.person && !hit?.animal && !hit?.pet && !hit?.trader && !(hit?.object && this.inReach(hit.object));
  }

  tap(sx, sy) {
    const p = this.camera.screenToWorld(sx, sy);
    if (this.sandbox.tapTeleport) {
      this.sandbox.teleport(p.x, p.y);
      return;
    }
    if (this.player.dead || this.vehicles.riding) return;
    const hit = this.renderer.pick(p.x, p.y);
    const { placement } = this;
    if (placement.open && !hit?.person && !hit?.animal && !hit?.trader && !(hit?.object && this.inReach(hit.object) && !placement.onGhost(p.x, p.y))) {
      // A mouse has shown the ghost already. A finger first moves it, then puts it down.
      const sure = this.input.hovering || placement.onGhost(p.x, p.y);
      if (this.input.hovering || !sure) placement.point(p.x, p.y);
      if (sure) this.useHeld();
      else if (!placement.settle().ok) this.hud.toast(placement.site.why);
      return;
    }
    this.fieldwork.aim(p.x, p.y);
    if (!placement.open && !hit?.person && !hit?.animal && !hit?.pet && !hit?.trader && this.fieldwork.can(p.x, p.y)) {
      this.fieldwork.drag(p.x, p.y);
      this.fieldwork.release();
      return;
    }
    this.fieldwork.release();
    if (hit?.animal && hit.animal === this.herd.feedable()) this.act();
    else if (hit?.animal) {
      if (this.armed) this.survival.attack(hit.animal);
      else this.hud.toast('Hold a stone, a spear or a bow to hunt');
    } else if (hit?.trader) this.openTrade();
    else if (hit?.pet) this.openPet(hit.pet);
    else if (hit?.person) {
      if (this.villagers.within(hit.person, this.player)) this.familyPanel.toggle(true, hit.person);
      else this.hud.toast('Too far away. Walk closer.');
    } else if (hit?.object) {
      if (this.inReach(hit.object)) this.use(hit.object);
      else this.hud.toast('Too far away. Walk closer.');
    }
  }

  /** Is a weapon in the player's hand? */
  get armed() {
    const { throws, thrust, shoots } = ITEMS[this.inventory.held] ?? {};
    return !!(throws || thrust || shoots);
  }

  inReach(o) {
    const def = OBJECTS[o.type];
    return Math.hypot(o.x - this.player.x, o.y - this.player.y) <= (def.item ? REACH * 1.3 : def.solid + 62);
  }

  select(i) {
    this.inventory.selected = i;
  }

  /** What the action button would do now, or null. */
  actionLabel() {
    if (this.player.dead || this.survival.work) return null;
    if (this.vehicles.riding) return this.vehicles.label;
    const mouth = this.herd.feedable();
    if (mouth) return `Feed the ${SPECIES[mouth.kind].name}`;
    const field = this.fieldwork.brush.item && this.fieldwork.label;
    if (field) return field;
    const aim = this.survival.aimLabel();
    if (aim) return aim;
    if (this.building) return this.placement.site.ok ? `Place ${ITEMS[this.inventory.held].name.toLowerCase()}` : this.placement.site.why;
    if (this.trader.within(this.player)) return `Trade with the ${this.trader.look.name.toLowerCase()}`;
    if (this.person) return `Talk to ${this.person.character.name}`;
    if (!this.fieldwork.brush.item && this.fieldwork.label) return this.fieldwork.label;
    if (this.target) return this.useLabel(this.target);
    const item = ITEMS[this.inventory.held];
    if (item?.food) return `Eat ${item.name.toLowerCase()}`;
    if (item?.heal) return `Use ${item.name.toLowerCase()}`;
    if (item?.places) return `Place ${item.name.toLowerCase()}`;
    if (item?.blasts || item?.scares || item?.looks || item?.calls || item?.fetches || item?.fishes || item?.fills || item?.drink) return `Use ${item.name.toLowerCase()}`;
    return null;
  }

  /** Does the action button put up what is in the hand? Yes when a spot was pointed at, or when all it could use is one of the same kind. */
  get building() {
    const { placement, target, person } = this;
    if (!placement.site || !placement.open || (!placement.spot && person)) return false;
    return !!placement.spot || !target || target.type === placement.type || (JOINED[target.type] && JOINED[target.type].family === JOINED[placement.type]?.family);
  }

  /** Share of the usual time the player's hands need for work of this job. */
  hands(job) { return job ? handsOf(this.villagers.people.lead, job) : 1; }

  /** The player learns by doing. */
  practise(job, n) {
    const level = practise(this.villagers.people.lead, job, n);
    if (level) this.hud.toast(`You are now ${/^[AE]/.test(level) ? 'an' : 'a'} ${level.toLowerCase()} ${JOBS[job].name.toLowerCase()}. Your hands work faster`, 3);
  }

  useLabel(o) {
    const { item, use } = OBJECTS[o.type];
    if (item) return `Pick up ${ITEMS[item].name.toLowerCase()}`;
    if (use === 'cave') return o.type === 'caveentrance' ? 'Enter the cave' : 'Leave the cave';
    if (use === 'fire') return { unlit: 'Make a fire', ash: 'Clear the ash' }[o.state] ?? 'Tend the fire';
    if (use === 'building' && isWorkedOn(o)) return `See the work: ${ITEMS[typeOf(o)].name.toLowerCase()}`;
    if (use === 'building') return `Use ${(OBJECTS[o.type].name ?? ITEMS[o.type].name).toLowerCase()}`;
    const job = this.survival.job(o);
    return job.needs ? `${GATHER[o.type].verb}: needs a stone ${job.needs}` : `${job.verb} ${job.name}`;
  }

  act() {
    if (this.player.dead || this.survival.work) return;
    if (this.vehicles.riding) {
      if (!this.vehicles.leave()) this.hud.toast('No dry ground is near enough');
      return;
    }
    const mouth = this.herd.feedable();
    if (mouth) {
      const text = this.herd.feed(mouth);
      if (text) this.hud.toast(text, 2.6);
    } else if (this.fieldwork.brush.item && this.fieldwork.act()) return;
    else if (this.survival.aim()) this.survival.attack();
    else if (this.building) this.useHeld();
    else if (this.trader.within(this.player)) this.openTrade();
    else if (this.person) this.familyPanel.toggle(true, this.person);
    else if (!this.fieldwork.brush.item && this.fieldwork.act()) return;
    else if (this.target) this.use(this.target);
    else this.useHeld();
  }

  /** Does what an object in the world is for. */
  use(o) {
    const { item, use } = OBJECTS[o.type];
    if (item) this.pickUp(o);
    else if (o.type === 'workbench') this.craftPanel.open('table');
    else if (use === 'gather') this.survival.gather(o);
    else if (use === 'cave') this.survival.travel(o);
    else if (use === 'fire' || use === 'building') {
      if (this.firePanel.fire === o) this.firePanel.close();
      else this.firePanel.open(o);
    }
  }

  /** A building is ready, or better than before. */
  raised(o, { upgraded, crew }) {
    const { villagers, survival, player } = this;
    const { solid } = OBJECTS[o.type];
    this.quests.note(`put:${o.type}`);
    for (let i = 0; i < 9; i++) survival.feedback.dust(o.x + (i / 8 - 0.5) * solid * 2, o.y + 4 - Math.abs(i - 4) * 2, i < 4 ? -1 : 1, 3);
    survival.burst(o.x, o.y - 30, '#ffe08a', 10);
    this.audio.play('found', o);
    if (Math.hypot(o.x - player.x, o.y - player.y) < 400) this.camera.shake(1);
    for (const id of crew) villagers.cheer(villagers.people.byId(id));
    this.hud.toast(upgraded ? `Upgraded: ${ITEMS[o.type].name}, level ${o.level}` : `Finished: ${ITEMS[o.type].name}`, 3);
    saveGame(this);
  }

  pickUp(o) {
    const { item, extra, amount: base = 1 } = OBJECTS[o.type];
    // Only things that grew there: dropping and picking up again must not multiply them.
    const wild = !this.world.placed.includes(o);
    const amount = o.n ?? base + (wild && ITEMS[item].foraged ? this.player.effects.forage : 0);
    const left = this.inventory.add(item, amount, { age: o.age, used: o.used, water: o.water });
    if (left === amount) {
      this.hud.toast('Your bag is full');
      return;
    }
    const { nature } = this.renderer;
    if (wild && OBJECTS[o.type].picked) nature.hit(o, this.player, 0.5);
    nature.gain([[item, amount - left]], o.x, o.y, this.player);
    this.feel.toBag(item, o.x, o.y - 12);
    this.audio.play('pick', o);
    if (left && !wild) o.n = left;
    else this.world.remove(o);
    this.target = null;
    if (!this.player.moving) this.player.animator.act('forage');
    this.survival.above(`+${amount - left}`, { item });
    let text = `+${amount - left} ${ITEMS[item].name}`;
    if (wild) this.quests.took(item, amount - left);
    if (extra && wild) {
      this.give(extra, 1);
      this.survival.above('+1', { item: extra });
      text += `, +1 ${ITEMS[extra].name}`;
    }
    this.hud.toast(text);
  }

  useHeld() {
    const { player, inventory, world } = this;
    const id = inventory.held;
    const item = ITEMS[id];
    if (!item || player.dead || this.vehicles.riding) return;
    const before = player.health;
    if (item.fills || item.drink) return this.survival.drink(id, item);
    if (item.fishes) return this.survival.fish();
    if (this.fieldwork.brush.item && !item.food) return this.fieldwork.act() || this.hud.toast(this.fieldwork.why, 3);
    if (item.food) {
      if (player.hunger > 99 && !(item.water && player.thirst < 90) && !(item.cheers && player.stamina < 90)) return this.hud.toast('You are not hungry');
      const ill = eat(player, item);
      this.quests.ate(id);
      if (item.cheers) player.stamina = Math.min(100, player.stamina + item.cheers);
      if (item.heal) player.health = Math.min(100, player.health + item.heal * this.progress.healing);
      this.hud.toast(ill ? 'That meat was bad. You feel sick.' : `You ate the ${item.name.toLowerCase()}`);
    } else if (item.heal) {
      if (player.health > 99 && !player.sick) return this.hud.toast('You are already healthy');
      player.health = Math.min(100, player.health + item.heal * this.progress.healing);
      player.sick = 0;
    } else if (item.places) {
      const p = this.placement.settle(item.places);
      if (!p.ok) return this.hud.toast(p.why, 2.6);
      if (isBuilt(item.places)) {
        this.buildings.begin(putUp(world, `site:${item.places}`, p));
        if (!this.buildings.qa.instant) this.hud.toast(`${ITEMS[id].name}: tap the site to assign builders`, 2.8);
      } else {
        putUp(world, item.places, p);
        this.quests.note(`put:${item.places}`);
      }
      this.placement.spot = null;
      this.renderer.nature.dust?.(p.x, p.y);
      this.audio.play('place', p);
      this.camera.shake(1);
    } else if (item.blasts) {
      if (!this.survival.blast(item.blasts)) return this.hud.toast('There is no rock near enough');
    } else if (item.scares) {
      this.survival.animals.scare(player.x, player.y, item.scares);
      return this.hud.toast('Every animal around takes flight');
    } else if (item.calls) return this.herd.pets.call();
    else if (item.looks) return this.look(item.looks);
    else if (item.fetches) {
      this.progress.deed('drone');
      this.map.reveal(player.x, player.y, 4);
      return this.fetch(item.fetches);
    }
    else if (this.armed) return this.survival.attack();
    else return undefined;
    this.survival.healed(player.health - before);
    inventory.take(id, 1);
    return undefined;
  }

  /** Through the spyglass: the view swings out that way, and the map learns what is there. */
  look(chunks) {
    const { player } = this;
    if (this.survival.inCave) return this.hud.toast('It is too dark in here');
    const at = player.ahead(1);
    const [dx, dy] = [Math.sign(Math.round(at.x - player.x)), Math.sign(Math.round(at.y - player.y))];
    for (let d = 1; d <= chunks; d++) this.map.reveal(player.x + dx * d * CHUNK_PX, player.y + dy * d * CHUNK_PX, 1 + (d >> 2));
    this.gaze = { x: player.x + dx * 620, y: player.y + dy * 460, left: 2.4 };
    this.progress.deed('looked');
    return this.hud.toast('You look far ahead. Your map shows it now.');
  }

  /** The drone brings everything that lies around. */
  fetch(range) {
    const { player, world } = this;
    const found = [];
    world.eachObject(player.x - range, player.y - range, player.x + range, player.y + range, (o, picked) => {
      if (!picked && !o.lift && OBJECTS[o.type].item) found.push(o);
    });
    for (const o of found) this.pickUp(o);
    this.hud.toast(found.length ? `The drone brought ${found.length} things` : 'Nothing lies around here');
  }

  /** Called when something has been made. */
  crafted(recipe, era) {
    this.quests.made(recipe);
    if (!recipe.wear) this.survival.above(`+${recipe.amount ?? 1}`, { item: recipe.makes });
    if (era || recipe.wear) this.player.cheer();
    this.audio.play(era ? 'age' : 'craft');
    if (!recipe.wear) this.feel.toBag(recipe.makes, this.player.x, this.player.y - 40);
    if (era) this.hud.newAge(era);
    else this.hud.toast(`Crafted: ${recipeName(recipe)}${recipe.amount > 1 ? ` x${recipe.amount}` : ''}`);
    this.practise(craftOf(recipe), 3 + recipe.era);
    this.craftPanel.celebrate(recipe, era);
    saveGame(this);
  }

  /** Is a burning campfire within working distance? */
  get byFire() {
    return heatAt(this.world.fires, this.player.x, this.player.y) > 0;
  }

  // --- Loop -----------------------------------------------------------------

  resize() {
    // On a device that cannot keep up, one px of the canvas is one px of the art. The page stretches it
    // by a whole number, so it looks the same, for a fraction of the work.
    let dpr = Math.min(devicePixelRatio || 1, 3);
    // Copying a huge canvas to the graphics chip costs more than it shows: halve it, or more, by a whole number.
    if (this.post.wanted && this.post.program) {
      const whole = dpr;
      for (let k = 2; innerWidth * innerHeight * dpr * dpr > MAX_PIXELS && whole / k >= 1; k++) dpr = whole / k;
    }
    this.lowRes = this.renderer.lighting.level === QUALITY.length - 1;
    const fit = Math.max(1, Math.round(Math.sqrt(innerWidth * innerHeight) * dpr / 720));
    this.camera.resize(innerWidth, innerHeight, this.lowRes ? dpr / fit : dpr);
    this.renderer.resize();
    this.instant = true;
  }

  start() {
    let last = performance.now();
    let sinceSave = 0;
    const frame = (now) => {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); // a paused tab does not fast-forward
      last = now;
      this.debug.frame(now);
      this.tick(dt);
      sinceSave += dt;
      if (sinceSave > 5) {
        sinceSave = 0;
        saveGame(this);
      }
    };
    requestAnimationFrame(frame);
  }

  tick(dt) {
    const { lighting } = this.renderer;
    if (this.lowRes && lighting.slowFor > 4 && this.post.active && !this.post.asked) {
      this.post.giveUp();
      lighting.slowFor = 0;
    }
    if (this.lowRes !== (this.renderer.lighting.level === QUALITY.length - 1)) this.resize();
    this.audio.sing();
    if (this.onTitle) return this.titleScene.tick(dt);
    if (this.creator.isOpen) return; // the world waits
    if (!this.heirPanel.isOpen) for (const s of this.systems) s.update(dt, this);
    if (this.player.dead && !this.heirPanel.isOpen && this.villagers.people.heirs().length) this.heirPanel.open(this.player.cause);
    const { player, camera, world, input } = this;
    this.target = player.dead ? null : world.nearestTarget(player.x, player.y, REACH);
    // Whoever is closer than the nearest thing to use is spoken to instead.
    const { target } = this;
    const folk = player.dead ? null : this.villagers.nearest(player.x, player.y);
    const gap = target ? Math.hypot(target.x - player.x, target.y - player.y) - OBJECTS[target.type].solid : Infinity;
    this.person = folk && Math.hypot(folk.x - player.x, folk.y - player.y) - 30 < gap ? folk : null;
    if (this.person) this.target = null;
    if (this.gaze) this.gaze.left -= dt;
    if (this.gaze?.left <= 0 || this.gaze?.x !== undefined && (player.dead || player.moving)) this.gaze = null;
    camera.update(dt, this.gaze?.x ?? player.x, (this.gaze?.y ?? player.y) - 26);
    this.draw(dt);
    if (input.hovering && !player.dead) {
      const p = camera.screenToWorld(input.pointer.x, input.pointer.y);
      this.hover = this.renderer.pick(p.x, p.y);
      if (this.placement.open && input.pointer.seen !== true) this.placement.point(p.x, p.y);
      input.pointer.seen = true; // until the mouse moves again
    } else this.hover = null;
    this.canvas.style.cursor = this.hover ? 'pointer' : '';
    this.hud.update();
    this.feel.update();
  }

  /** The world as it is now, and the shader over it. */
  draw(dt) {
    const { renderer, post } = this;
    renderer.era = this.crafting.era;
    renderer.marked = this.onTitle ? null : this.focus;
    renderer.shaded = post.active;
    renderer.render(this.world, this.player, { dt, ...this.survival.daylight, instant: this.instant });
    post.render(this, dt, this.instant);
    this.instant = false;
  }
}

try {
  const sprites = await loadSprites(new URL('../assets/atlas.png', import.meta.url).href);
  addWildArt(sprites.art);
  addFamilyArt(sprites.art);
  addStationArt(sprites.art);
  await addItemArt(sprites.art, new URL('../assets/items.png', import.meta.url).href);
  await addAgesArt(sprites.art, new URL('../assets/ages.png', import.meta.url).href);
  await addSheet(sprites.art, SHEETS.packs, new URL(`../assets/${SHEETS.packs.file}`, import.meta.url).href);
  // Without this sheet older and plainer pictures do the job.
  await addSheet(sprites.art, SHEETS.farm, new URL(`../assets/${SHEETS.farm.file}`, import.meta.url).href).catch((err) => console.warn('assets/farm.png did not load', err));
  await addSheet(sprites.art, SHEETS.icons, new URL(`../assets/${SHEETS.icons.file}`, import.meta.url).href).catch((err) => console.warn('assets/icons.png did not load', err));
  await addSheet(sprites.art, SHEETS.homestead, new URL(`../assets/${SHEETS.homestead.file}`, import.meta.url).href).catch((err) => console.warn('assets/homestead.png did not load', err));
  await addSheet(sprites.art, SHEETS.eras, new URL(`../assets/${SHEETS.eras.file}`, import.meta.url).href).catch((err) => console.warn('assets/eras.png did not load', err));
  await addSheet(sprites.art, SHEETS.landmarks, new URL(`../assets/${SHEETS.landmarks.file}`, import.meta.url).href).catch((err) => console.warn('assets/landmarks.png did not load', err));
  addFarmArt(sprites.art);
  addHomesteadArt(sprites.art);
  addErasArt(sprites.art);
  addScaffoldArt(sprites.art);
  addMenuArt(sprites.art);
  const game = new Game(sprites);
  game.start();
  menu.attach(game);
  window.game = game; // for the console and for tests
} catch (err) {
  menu.fail();
  throw err;
}
