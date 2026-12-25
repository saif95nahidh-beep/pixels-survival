// The land behind the title screen: a real village by a river, painted by the same renderer as the
// game. People walk, smoke drifts and the fires flicker, but nothing here is saved and no day passes.
import { ERAS } from './recipes.js';
import { OBJECTS } from './objects.js';

const SEED = 'ember';
const CENTRE = [-5174, -835]; // the river runs through here, with flat ground on both sides
const HOUR = 17.1; // the sun is low: warm light, and fires already show
const SWAY = [46, 14]; // px the view drifts to each side, and up and down
const GRID = 48; // of walls

/** What stands there: [type, px from the centre]. */
const VILLAGE = [
  ['longhouse', -470, -150], ['kiln', -330, -235], ['leanto', -300, -60], ['well', -400, 30], ['leanto', -560, 40], ['standtorch', -250, -120],
  ['chest', -520, -60], ['workbench', -235, 60], ['standtorch', -480, 120],
  ['sentrytower', 330, -190], ['forge', 440, -110], ['anvil', 385, -70], ['smelter', 540, -120], ['hut', 560, -10], ['pen', 420, 215], ['standtorch', 330, -40],
];
const GUESTS = [[318, 78], [406, 84], [362, 52]]; // they sit at a fire of their own, across the river
const FOLK = [['farmer', -470, 215], ['farmer', -400, 235], ['merchant', -380, -40], [null, -330, 40], [null, -260, 10], ['blacksmith', -280, -190], [null, -430, 60]];

export class TitleScene {
  constructor(game) {
    this.game = game;
    this.t = 0;
    this.ready = false; // everything in view has been painted
    this.kept = null; // the switches of the QA Sandbox, which stay as they were for the game
  }

  /** Builds the land anew. */
  stage() {
    const { game } = this;
    const { clock, survival, crafting, herd, villagers, player } = game;
    this.end();
    game.onTitle = true;
    this.ready = false;
    game.layWorld(SEED);
    const { world } = game;
    const { weather, seasons } = survival;
    this.kept = { rain: weather.forced, sand: weather.forcedSand, season: seasons.forced };
    Object.assign(weather, { forced: 0, forcedSand: 0, rain: 0, sand: 0 });
    seasons.forced = 1;
    survival.turnYear(0);
    clock.hour = HOUR;
    crafting.era = ERAS.findIndex((e) => e.short === 'Iron');
    const [cx, cy] = CENTRE;
    Object.assign(player, { x: cx - 230, y: cy + 110, moving: false });
    this.clear(world, cx, cy);
    const put = (type, x, y) => OBJECTS[type] && world.place(type, cx + x, cy + y);
    for (const [type, x, y] of VILLAGE) put(type, x, y);
    Object.assign(put('campfire', -300, 130), { state: 'blazing', fuel: 9e5 });
    for (let i = 0; i < 6; i++) put('palisade', 288 + i * GRID, -250);
    for (let j = 1; j < 5; j++) put('palisade', 288 + 6 * GRID, -250 + j * GRID);
    for (const [x, y] of [[-560, 200], [-420, 200], [-560, 270], [-420, 270]]) {
      const field = put('farmplot', x, y);
      if (field) Object.assign(field, { crop: 'wheat', grown: 0.92, wet: 1 });
    }
    const pen = world.placed.find((o) => o.type === 'pen');
    for (let i = 0; i < 3; i++) herd.add('sheep', pen, { x: pen.x - 30 + i * 30, y: pen.y + 6 });
    const { people } = villagers;
    for (const p of [...people.people]) people.leave(p, 'left');
    for (const [job, x, y] of FOLK) Object.assign(people.stranger({ x: cx + x, y: cy + y }, true), { age: 24, job, food: 90, warm: 90 });
    const fire = Object.assign(put('campfire', 362, 92), { state: 'lit', fuel: 9e5 });
    for (const [x, y] of GUESTS) people.stranger({ x: cx + x, y: cy + y, fire: fire.id });
    herd.add('dog', null, { x: cx - 250, y: cy + 150 });
    game.homes.settle();
    game.camera.jumpTo(...this.spot());
  }

  /** Wild things make room for the village; the woods around it stay. */
  clear(world, cx, cy) {
    const gone = [];
    world.eachObject(cx - 660, cy - 290, cx + 660, cy + 470, (o) => gone.push(o));
    for (const o of gone) if (OBJECTS[o.type].tall ? o.y - cy > -235 && Math.abs(o.x - cx) < 600 : OBJECTS[o.type].solid) world.remove(o);
  }

  /** Where the view is now. On a narrow screen it looks at the village, not at the river alone. */
  spot() {
    const { camera } = this.game;
    const narrow = camera.width / camera.scale < 760;
    const sway = camera.steady ? 0 : 1;
    this.at ??= [0, 0];
    this.at[0] = CENTRE[0] - (narrow ? 250 : 0) + Math.sin(this.t / 13) * SWAY[0] * sway;
    this.at[1] = CENTRE[1] + Math.sin(this.t / 9) * SWAY[1] * sway;
    return this.at;
  }

  /** One frame: only what is seen moves. No hunger, no raids, no days, no goals. */
  tick(dt) {
    const { game } = this;
    const { villagers, herd, renderer, audio } = game;
    this.t += dt;
    villagers.due = villagers.clock = 0;
    villagers.update(dt);
    herd.update(dt);
    game.survival.feedback.update(dt);
    renderer.nature.update(dt, { world: game.world, bodies: game.walkers, rain: 0 });
    audio.update(dt);
    const [x, y] = this.spot();
    game.camera.update(dt, x, y);
    game.draw(dt);
    this.ready ||= renderer.painted(game.camera.view(0));
    renderer.hurry = !this.ready;
  }

  /** Everything that was set up only for the picture is put back. */
  end() {
    const { game, kept } = this;
    game.onTitle = false;
    if (!kept) return;
    this.kept = null;
    const { weather, seasons } = game.survival;
    Object.assign(weather, { forced: kept.rain, forcedSand: kept.sand });
    seasons.forced = kept.season;
  }
}
