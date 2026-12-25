// QA Sandbox (F9, or the QA button). Everything here goes through the same public
// calls the game uses, so what it sets up behaves like normal play.
import { SHADER_LEVELS } from './webglPost.js';
import { CAVE_Y, TILE } from './config.js';
import { SPECIES } from './animals.js';
import { CROPS, SEEDS } from './farm.js';
import { ITEMS } from './items.js';
import { TILE_H, TILE_W } from './soil.js';
import { STORES } from './storage.js';
import { LANDMARKS } from './buildings.js';
import { JOINED, cellOf } from './grid.js';
import { practise } from './skills.js';
import { ERAS } from './recipes.js';
import { KINDS } from './places.js';
import { SEASONS } from './seasons.js';
import { quarry } from './traps.js';
import { showPresets } from './ui.js';
import { BIOMES } from './worldGen.js';

const $ = (id) => document.getElementById(id);

/** What the buttons 'Era Kit' and 'Era Buildings' bring: Stone, Bronze, Iron and Middle Ages. */
const ERA_KITS = [
  { places: ['campfire', 'leanto', 'workbench', 'basket', 'pitcache', 'dryingrack'], wear: [],
    items: [['axe', 1], ['pickaxe', 1], ['woodhoe', 1], ['flintspear', 1], ['spikedclub', 1], ['bow', 1], ['arrow', 20], ['flintknife', 1], ['blueprint', 1], ['rope', 6], ['drygrass', 10], ['pelt', 4]] },
  { places: ['longhouse', 'kiln', 'smelter', 'channel', 'amphorarack', 'chest'], wear: [],
    items: [['bronzeaxe', 1], ['bronzepickaxe', 1], ['bronzehoe', 1], ['bronzesickle', 1], ['bronzespear', 1], ['bronzesword', 1], ['roundshield', 1], ['bronzeknife', 1], ['castmold', 1], ['blueprint', 1], ['copperore', 8], ['tinore', 4], ['bronze', 8], ['claypots', 3]] },
  { places: ['forge', 'granary', 'sentrytower', 'ironcrate', 'millstone', 'anvil'], wear: ['leatherArmor'],
    items: [['ironaxe', 1], ['ironpickaxe', 1], ['ironshovel', 1], ['scythe', 1], ['ironspear', 1], ['broadsword', 1], ['kiteshield', 1], ['crossbow', 1], ['bolt', 20], ['sickle', 1], ['blueprint', 2], ['ironingot', 10], ['coal', 10], ['rations', 4]] },
  { places: ['keep', 'tradingpost', 'barn', 'stonevault', 'tower', 'bakery'], wear: ['plateHelm', 'hauberk'],
    items: [['steelaxe', 1], ['steelpickaxe', 1], ['longsword', 1], ['halberd', 1], ['heavycrossbow', 1], ['bolt', 20], ['heatershield', 1], ['steelshovel', 1], ['warhammer', 1], ['blueprint', 2], ['steel', 8], ['spice', 4], ['silk', 4], ['grainsack', 3]] },
];

export class Sandbox {
  constructor(game) {
    this.game = game;
    this.open = false;
    this.tapTeleport = false;
    this.fps = 60;
    this.sinceText = 0;

    $('qa').addEventListener('click', () => this.toggle());
    $('qaClose').addEventListener('click', () => this.toggle(false));

    for (const [key, b] of Object.entries(BIOMES)) {
      if (b.until) continue;
      this.button('qaBiomes', b.name, () => {
        const p = game.world.gen.findBiome(key, game.player.x + TILE * 14, game.player.y);
        if (p) this.teleport(p.x, p.y);
        else game.hud.toast(`No ${b.name} found nearby`);
      });
    }
    this.button('qaBiomes', 'Cave', () => {
      const m = game.world.gen.findMouth(game.player.x, game.player.y % CAVE_Y);
      if (m) this.teleport(m.x, m.y + 40);
      else game.hud.toast('No cave found nearby');
    });
    const { villagers } = game;
    const folk = villagers.people;
    const home = () => {
      if (!villagers.beds) game.world.place('leanto', ...Object.values(game.world.freeSpot(game.world.gen.camp.x + 130, game.world.gen.camp.y + 20)));
      return villagers.home;
    };
    this.button('qaFolk', 'Shelter and food', () => {
      const { x, y } = home();
      const p = game.world.freeSpot(x + 90, y + 40);
      const b = game.world.place('basket', p.x, p.y);
      ['cookedmeat', 'blueberry', 'firewood'].forEach((item, i) => { b.slots[i] = { item, n: 40 }; });
      const f = villagers.fire;
      if (f && f.state !== 'ash') Object.assign(f, { state: 'lit', fuel: 200 });
    });
    this.button('qaFolk', 'Newcomer', () => villagers.tell({ type: 'arrived', person: folk.stranger({ bond: 50 }, true) }));
    this.button('qaFolk', 'Baby', () => villagers.tell({ type: 'born', person: folk.bear(folk.lead, folk.byId(folk.lead.partner)) }));
    for (const [label, days] of [['1 day passes', 1], ['5 years pass', 2.5]]) this.button('qaFolk', label, () => {
      game.clock.skip(days * 24);
      villagers.pass(days);
    });
    this.button('qaFolk', 'Everyone learns', () => { for (const p of folk.members) practise(p, p.job ?? p.gift ?? 'forager', 25); });
    this.button('qaFolk', 'Die now', () => {
      game.player.cause = 'the QA Sandbox';
      game.player.health = 0;
    });
    const { progress, herd, map } = game;
    this.button('qaGoals', 'Complete Step', () => {
      const step = game.quests.skip();
      if (!step) game.hud.toast('All chapters are complete');
    });
    this.button('qaGoals', 'Reset Goals', () => {
      game.quests.restart();
      game.questPanel.refresh();
      game.hud.toast('The goals start again from chapter 1');
    });
    this.button('qaAges', '+50 points', () => progress.earn(50));
    this.button('qaAges', 'Unlock Era', () => {
      const next = Math.min(ERAS.length - 1, game.crafting.era + 1);
      game.crafting.era = next;
      $('qaEra').value = next;
      game.hud.newAge(ERAS[next]);
    });
    this.button('qaAges', 'Work gets done', () => { for (const o of game.world.placed) for (const j of o.jobs ?? []) j.left = 0; });
    this.button('qaAges', 'Fields ripen', () => { for (const o of game.world.placed) if (o.crop) o.grown = 1; for (const t of game.world.soil.tiles.values()) if (t.crop) t.grown = 1; });
    this.button('qaAges', 'Ready field', () => this.field());
    this.button('qaAges', 'Farm kit', () => this.kit());
    this.button('qaAges', 'Crows come', () => game.pests.come('crow', true));
    this.button('qaAges', 'Hares come', () => game.pests.come('hare', true));
    this.button('qaAges', 'Era Kit', () => this.eraKit());
    this.button('qaAges', 'Era Buildings', () => this.eraBuildings());
    this.button('qaAges', 'All eight stores', () => this.stores());
    this.button('qaAges', 'Herds and ships ready', () => {
      for (const a of herd.list) Object.assign(a, { ready: 1, age: 1 });
      for (const o of game.world.placed) if (o.away > 0) o.away = 0.0001;
    });
    this.button('qaAges', 'Uncover the map', () => map.reveal(game.player.x, game.player.y, 12));
    this.button('qaAges', 'To the river', () => {
      const p = game.world.gen.findBiome('riverbank', game.player.x, game.player.y);
      if (p) this.teleport(p.x, p.y);
    });
    for (const [kind, s] of Object.entries(SPECIES)) {
      this.button('qaAnimals', s.name, () => {
        const p = game.world.freeSpot(game.player.x + 230, game.player.y);
        game.survival.animals.add(kind, p.x, p.y);
      });
    }
    for (const [label, rain, sand] of [['Natural weather', null, null], ['Dry', 0, 0], ['Rain', 1, 0], ['Sandstorm', 0, 1]]) {
      this.button('qaWeather', label, () => Object.assign(game.survival.weather, { forced: rain, forcedSand: sand }));
    }
    for (const [label, i] of [['Natural season', null], ...SEASONS.map((s, k) => [s.name, k])]) this.button('qaSeason', label, () => { game.survival.seasons.forced = i; });
    const { trader } = game;
    this.button('qaEvents', 'Spawn Trader', () => { this.clear(210, 210); trader.come(true); });
    this.button('qaEvents', 'Give Coins', () => { for (const [item, n] of game.crafting.era < 3 ? [['bronzecoin', 60], ['coin', 30]] : [['goldcoin', 3], ['silvercoin', 12], ['coin', 40]]) game.give(item, n); });
    this.button('qaEvents', 'Spawn Pet/Livestock', () => this.friends());
    this.button('qaEvents', 'Fill Rain Pit', () => this.pit());
    for (const [key, label, on] of [['instant', 'Instant Build/Upgrade', 'Everything is built at once'], ['fast', 'Speed x5 Construction', 'Builders work five times as fast']]) {
      this.button('qaBuild', label, (e) => {
        const { qa } = game.buildings;
        qa[key] = !qa[key];
        e.currentTarget.setAttribute('aria-pressed', qa[key]);
        game.hud.toast(qa[key] ? on : `${label} is off`);
      });
    }
    this.button('qaBuild', 'Next era', () => $('qaAges').querySelector('[data-id="Unlock Era"]').click());
    for (const row of LANDMARKS) this.button('qaBuild', `${row.name} landmarks`, () => this.landmarks(row));
    this.button('qaBuild', 'Builders come', () => { for (let i = 0; i < 2; i++) Object.assign(folk.stranger({ bond: 60, ...game.world.freeSpot(game.player.x + 60 + i * 40, game.player.y + 30) }, true), { age: 24 + i * 9, job: 'builder', food: 100, health: 100 }); });
    this.button('qaBuild', 'Upgrade materials', () => { const near = game.world.placed.filter((o) => game.buildings.upgradeOf(o)).sort((a, b) => Math.hypot(a.x - game.player.x, a.y - game.player.y) - Math.hypot(b.x - game.player.x, b.y - game.player.y))[0]; if (near) for (const { item, need } of game.buildings.upgradeOf(near).parts) game.give(item, need); });
    this.button('qaEvents', 'Wolf raid', () => {
      if (game.clock.night < 0.5) game.clock.hour = 21;
      if (!game.raids.start()) game.hud.toast('Nothing to raid here: have a shelter with people, or animals in a pen');
    });
    this.button('qaEvents', 'Fresh tracks', () => {
      let trail = null;
      for (let i = 0; i < 12 && !trail; i++) trail = game.tracks.lay();
      if (trail) this.teleport(trail.points[1].x, trail.points[1].y);
      else game.hud.toast('No open ground for a trail here');
    });
    this.button('qaEvents', 'Traps catch', () => {
      for (const o of game.traps.list) if (!o.held) game.traps.snap(o, game.survival.animals.pick(quarry(o.type, game.world.gen.biomeAt(o.x, o.y)), 0.3));
    });
    for (const [kind, k] of Object.entries(KINDS)) this.button('qaEvents', k.name, () => {
      const [site] = game.places.around(game.player.x, game.player.y % CAVE_Y, 12000, kind);
      if (!site) return void game.hud.toast(`No ${k.name.toLowerCase()} left nearby`);
      if (!game.places.made.has(site.id)) game.places.build(site);
      const at = game.places.made.get(site.id);
      this.teleport(at.x + 60, at.y + 70);
    });
    const { audio } = game;
    $('qaVolume').value = audio.volume;
    $('qaVolume').addEventListener('input', (e) => audio.set({ volume: Number(e.target.value), muted: false }) ?? game.hud.showSound());
    this.button('qaSound', 'Mute or unmute', () => game.hud.toggleSound());
    for (const [label, name] of [['Chop', 'chop'], ['Mine', 'mine'], ['Snow step', 'step_snow'], ['Water step', 'step_water'], ['Howl', 'howl'], ['New age', 'age']]) this.button('qaSound', label, () => audio.play(name));
    this.button('qaEvents', 'Freezing and starving', () => Object.assign(game.player, { warmth: 8, hunger: 6, stamina: 12 }));
    for (const [label, level] of [['Off', 'off'], ['Low', 'low'], ['Med', 'med'], ['High', 'high']]) {
      this.button('qaShader', label, () => {
        if (game.post.choose(level) !== (level !== 'off')) game.hud.toast('WebGL2 does not work here. The game stays in Canvas2D.');
        game.resize();
        this.sinceText = 1;
      });
    }
    game.lightLevels.show($('qaLight'));
    showPresets($('qaPresets'), game);
    this.button('qaBiomes', 'Camp', () => this.teleport(game.world.gen.camp.x, game.world.gen.camp.y + 50));
    $('qaGo').addEventListener('submit', (e) => {
      e.preventDefault();
      const x = Number($('qaX').value);
      const y = Number($('qaY').value);
      if (Number.isFinite(x) && Number.isFinite(y)) this.teleport((x + 0.5) * TILE, (y + 0.5) * TILE);
    });
    $('qaTap').addEventListener('change', (e) => { this.tapTeleport = e.target.checked; });

    for (const [key, item] of Object.entries(ITEMS)) $('qaItem').add(new Option(item.name, key));
    for (const [i, era] of ERAS.entries()) $('qaEra').add(new Option(era.name, i));
    $('qaEra').addEventListener('change', (e) => { game.crafting.era = Number(e.target.value); });
    $('qaKit').addEventListener('click', () => {
      for (const [item, n] of Object.entries(game.craftPanel.chosen.needs)) game.inventory.add(item, n);
    });
    const amount = () => Math.max(1, Math.min(99, Math.floor(Number($('qaCount').value)) || 1));
    $('qaGive').addEventListener('click', () => {
      const left = game.inventory.add($('qaItem').value, amount());
      if (left) game.hud.toast(`Bag full: ${left} did not fit`);
    });
    $('qaDrop').addEventListener('click', () => this.drop($('qaItem').value, amount()));
    $('qaClear').addEventListener('click', () => game.inventory.slots.fill(null));

    $('qaHour').addEventListener('input', (e) => { game.clock.hour = Number(e.target.value); });
    $('qaFreeze').addEventListener('change', (e) => { game.clock.frozen = e.target.checked; });

    $('qaNoclip').addEventListener('change', (e) => {
      game.player.noclip = e.target.checked;
      if (!e.target.checked) this.teleport(game.player.x, game.player.y); // never leave the player inside a rock
    });
    $('qaGod').addEventListener('change', (e) => { game.player.invincible = e.target.checked; });
    $('qaCollide').addEventListener('change', (e) => { game.renderer.debug.collision = e.target.checked; });
    $('qaChunks').addEventListener('change', (e) => { game.renderer.debug.chunks = e.target.checked; });
    $('qaFill').addEventListener('click', () => Object.assign(game.player, { health: 100, warmth: 100, hunger: 100, stamina: 100, sick: 0, tired: false }));
    $('qaDrain').addEventListener('click', () => Object.assign(game.player, { health: 30, warmth: 15, hunger: 15, stamina: 15 }));

    $('qaCharacter').addEventListener('click', () => {
      this.toggle(false);
      game.creator.open('edit', game.player.character);
    });

    $('qaSeedForm').addEventListener('submit', (e) => {
      e.preventDefault();
      game.newWorld($('qaSeed').value.trim() || Math.random().toString(36).slice(2, 8));
      this.toggle(false);
    });
  }

  button(parent, label, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.dataset.id = label;
    b.addEventListener('click', fn);
    $(parent).append(b);
  }

  toggle(open = !this.open) {
    this.open = open;
    $('qaPanel').hidden = !open;
    $('qa').setAttribute('aria-expanded', open);
    if (open) {
      $('qaEra').value = this.game.crafting.era;
      $('qaSeed').value = this.game.world.gen.seedText;
      this.sinceText = 1;
    } else {
      $('qaTap').checked = false;
      this.tapTeleport = false;
    }
  }

  teleport(x, y) {
    const { player, world } = this.game;
    const p = player.noclip ? { x, y } : world.freeSpot(x, y);
    player.x = p.x;
    player.y = p.y;
    this.game.snapView();
  }

  /** A field of every crop in every stage round the player, on ground that is cleared for it. */
  field() {
    const { player, world } = this.game;
    this.clear(230, 150);
    const crops = Object.keys(CROPS);
    for (let j = 0; j < crops.length; j++) {
      for (let i = 0; i < 8; i++) {
        const t = world.soil.till(player.x + (i - 3.5) * TILE_W, player.y + (j - 2.5) * TILE_H);
        if (t) Object.assign(t, { crop: crops[j], grown: [0.05, 0.35, 0.7, 1][i % 4], wet: i < 4 ? 1 : 0, fed: i % 4 === 3 ? 1 : 0 });
      }
    }
  }

  /** One pet after another, each with a pair of animals in a paddock, and food for all. */
  friends() {
    const { herd, player, world, hud } = this.game;
    const kinds = ['dog', 'cat', 'owl'];
    const n = this.turn = (this.turn ?? -1) + 1;
    const pet = herd.pets.list.length < 6 ? herd.add(kinds[n % 3], null, world.freeSpot(player.x - 50, player.y + 18)) : null;
    const beast = ['sheep', 'fowl', 'pig', 'cow', 'goat'][n % 5];
    let pen = herd.penWithRoom(beast);
    if (!pen || herd.homeOf(pen).room - herd.inPen(pen).length < 2 || Math.hypot(pen.x - player.x, pen.y - player.y) > 900) pen = this.paddock();
    for (let i = 0; i < 2; i++) herd.add(beast, pen, { x: pen.x + i * 30 - 15, y: pen.y - 70 });
    for (const item of ['meattreat', 'hay', 'collar']) if (this.game.inventory.count(item) < 3) this.game.give(item, item === 'collar' ? 1 : 6);
    hud.toast(`${pet ? `A ${pet.kind} is yours now, and two` : 'Two'} ${SPECIES[beast].name} live in the paddock`, 3);
  }

  /** A ring of fences with a gate, a shed and a trough. Returns the gate. */
  paddock() {
    const { player, world } = this.game;
    const [i0, j0] = [Math.floor(player.x / 48) + 3, Math.floor(player.y / 32) - 4];
    const old = { x: player.x, y: player.y };
    Object.assign(player, { x: (i0 + 3.5) * 48, y: (j0 + 3) * 32 });
    this.clear(230, 150);
    Object.assign(player, old);
    let gate = null;
    for (let j = 0; j <= 6; j++) for (let i = 0; i <= 7; i++) {
      if (i > 0 && i < 7 && j > 0 && j < 6) continue;
      const type = i === 3 && j === 6 ? 'fencegate' : 'fence';
      const [x, y] = [(i0 + i + 0.5) * 48, (j0 + j + 0.5) * 32];
      if (world.cells.has(`wall${i0 + i},${j0 + j}`)) continue;
      const o = world.place(type, x, y);
      if (type === 'fencegate') gate = o;
    }
    world.place('watertrough', (i0 + 5.5) * 48, (j0 + 1.6) * 32).level = 1;
    return gate ?? world.placed.find((o) => o.type === 'fencegate');
  }

  /** A small pit full of rain water beside the player, or the one that is there filled up. */
  pit() {
    const { player, world } = this.game;
    const { pits } = world;
    const near = [...pits.tiles.values()].filter((t) => Math.hypot(t.x - player.x, t.y - player.y) < 420);
    if (!near.length) {
      const [x, y] = [player.x + 96, player.y + 10];
      const old = { x: player.x, y: player.y };
      Object.assign(player, { x, y });
      this.clear(100, 60);
      Object.assign(player, old);
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0]]) {
        const t = pits.dig(x + i * TILE_W, y + j * TILE_H);
        if (t) near.push(t);
      }
    }
    for (const t of near) pits.pour(t, 99);
    this.game.hud.toast(near.length ? 'The pit is full of rain water' : 'No room for a pit here');
  }

  /** Takes trees, stones and the like away, but nothing that was built. */
  clear(rx, ry) {
    const { player: { x, y }, world } = this.game;
    const list = [];
    world.eachObject(x - rx, y - ry, x + rx, y + ry, (o) => { if (!world.placed.includes(o)) list.push(o); });
    for (const o of list) world.remove(o);
  }

  kit() {
    for (const [item, n] of [['bronzehoe', 1], ['bucket', 1], ['scythe', 1], ['compost', 20], ...Object.keys(SEEDS).map((s) => [s, 12])]) this.game.give(item, n);
  }

  /** The two stores of each age in a row, for a look at them. */
  stores() {
    const { player, world } = this.game;
    this.clear(420, 220);
    Object.keys(STORES).filter((id) => id !== 'feedtrough').slice(0, 8).forEach((id, i) => world.place(id, player.x + ((i % 4) - 1.5) * 190, player.y + (i < 4 ? -90 : 130)));
  }

  /** The tools, weapons, armour and materials of the age, into the bag. */
  eraKit() {
    const { game } = this;
    const era = Math.min(3, Math.max(0, [0, 0, 1, 2, 3, 3, 3, 3][game.crafting.era]));
    for (const [item, n] of ERA_KITS[era].items) game.give(item, n);
    for (const id of ERA_KITS[era].wear) if (!game.player.character.made.includes(id)) game.player.sew(id);
  }

  /** Every building of the age in two rows around the player. */
  eraBuildings() {
    const { player, world, crafting } = this.game;
    const { places } = ERA_KITS[[0, 0, 1, 2, 3, 3, 3, 3][crafting.era]];
    this.clear(560, 330);
    places.forEach((id, i) => world.place(id, player.x + ((i % 3) - 1) * 260, player.y + (i < 3 ? -130 : 250)));
  }

  /** The landmarks of one age in rows around the player, and the age itself if it is still to come. */
  landmarks({ era, name, hubs }) {
    const { game } = this;
    const { player, world, crafting, hud } = game;
    if (crafting.era < era) {
      crafting.era = era;
      $('qaEra').value = era;
      hud.newAge(ERAS[era]);
    }
    this.clear(620, 420);
    hubs.forEach(([type], i) => {
      let p = { x: player.x + ((i % 4) - 1.5) * 260, y: player.y + (i < 4 ? -120 : 230) };
      if (JOINED[type]) p = cellOf(type, p.x, p.y);
      if (world.placed.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 70)) return;
      for (const dx of ['palisade', 'channel'].includes(type) ? [-48, 0, 48] : [0]) if (!JOINED[type] || !world.cells.has(cellOf(type, p.x + dx, p.y).key)) world.place(type, p.x + dx, p.y);
    });
    game.homes.settle();
    hud.toast(`${name}: ${hubs.length} landmarks`);
  }

  /** Scatters a stack on the ground in a ring around the player. */
  drop(item, n) {
    const { player, world } = this.game;
    if (ITEMS[item].places) n = 1;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = 58 + Math.sqrt(i) * 17;
      const spot = { x: player.x + Math.cos(a) * r, y: player.y + Math.sin(a) * r * 0.75 };
      const p = world.isBlocked(spot.x, spot.y) ? world.freeSpot(player.x, player.y) : spot;
      world.place(ITEMS[item].places ?? item, p.x, p.y);
    }
  }

  update(dt) {
    this.fps += (1 / Math.max(dt, 0.001) - this.fps) * 0.05;
    this.sinceText += dt;
    if (!this.open || this.sinceText < 0.15) return;
    this.sinceText = 0;
    const { player, world, input, camera, clock, renderer, audio } = this.game;
    const at = camera.screenToWorld(input.pointer.x, input.pointer.y);
    const tile = (v) => Math.floor(v / TILE);
    $('qaStats').textContent = [
      `FPS ${Math.round(this.fps)}   zoom ${camera.scale.toFixed(2)}   chunks ${renderer.stats.chunks}   sprites ${renderer.stats.drawn}   light ${renderer.lighting.quality.name}, ${renderer.lit.length} on   shader ${this.game.post.quality}`,
      `Player tile ${tile(player.x)}, ${tile(player.y)}   ${BIOMES[world.gen.biomeAt(player.x, player.y)]?.name ?? 'Cave'}   animals ${this.game.survival.animals.list.length}`,
      `Speed x${player.effects.speed.toFixed(2)}   cold x${player.effects.chill.toFixed(2)}   armor ${player.effects.armor}`,
      `Pointer tile ${tile(at.x)}, ${tile(at.y)}   px ${Math.floor(at.x)}, ${Math.floor(at.y)}`,
    ].join('\n');
    $('qaSoundText').textContent = audio.muted ? 'off' : `${Math.round(audio.volume * 100)}%, ${audio.ctx?.state ?? 'waits for a tap'}, ${audio.played} played`;
    [...$('qaShader').children].forEach((b, i) => b.setAttribute('aria-pressed', SHADER_LEVELS[i] === this.game.post.quality));
    if (document.activeElement !== $('qaHour')) $('qaHour').value = clock.hour;
    $('qaHourText').textContent = clock.time;
  }
}
