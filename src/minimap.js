// The small map in the corner. Explored chunks are painted once each into tiny offscreen
// pictures; those are put together into one ground picture only when the player enters another
// chunk or uncovers one. A redraw is then one stamp of that ground and a few markers, five times
// a second, so it costs next to nothing on a phone.
//
// What has been explored is kept by worldMap.js, which shows the same land on a whole page.
import { CHUNK_PX, TILE } from './config.js';
import { SPECIES } from './animals.js';
import { hash2 } from './noise.js';
import { OBJECTS } from './objects.js';
import { STORES } from './storage.js';
import { createPixelCanvas } from './palette.js';
import { KINDS as PLACES } from './places.js';

const $ = (id) => document.getElementById(id);

// biome -> [ground, a darker spot, a lighter spot, share of spots]
export const BIOME_COLORS = {
  forest: ['#4c7034', '#36552a', '#5d8440', 0.42],
  woodland: ['#6b9145', '#4f7634', '#82a856', 0.24],
  meadow: ['#8db254', '#7aa046', '#a9c86a', 0.2],
  highlands: ['#8b8676', '#716c60', '#a39d8b', 0.3],
  riverbank: ['#8fa35a', '#7b8c4a', '#a8b56e', 0.2],
  valley: ['#a58457', '#86693f', '#bf9f6c', 0.34],
  desert: ['#e3bb6c', '#cf9f52', '#f2d592', 0.3],
  oasis: ['#7fb35a', '#5f9648', '#a9cf7a', 0.3],
  snow: ['#e6eef6', '#c3d5e6', '#ffffff', 0.32],
};
export const WATER = '#4f8fae';
export const CLIFF = '#66625c';
export const ICE = '#93c9e0';
const CLIFFS = { desert: '#a8623c', oasis: '#a8623c', snow: '#7b8ca6', valley: '#5c4d3e' };
const FOG = ['#2a2017', '#33281d', '#231a12'];

const DOTS = 12; // px of a chunk's picture
const EVERY = 0.2; // seconds between two redraws
const BUDGET = 5; // ms a redraw may spend on chunks it has not painted yet
const KEEP = 500; // chunk pictures kept
const ARRIVED = 70; // world px
const OFF = Math.PI / 5.5; // half the width of the cone in front of the player
const HEADING = { front: Math.PI / 2, back: -Math.PI / 2, left: Math.PI, right: 0 };

// Markers: rows of px. The letters are colours.
const INK = { '#': '#1d130b', r: '#e8503a', o: '#ffb03a', y: '#ffe08a', w: '#fff3d6', g: '#b9bcc4', G: '#7f838d', b: '#b5713a', B: '#7a4726', t: '#e0b277', p: '#ff6f9c' };
const GLYPHS = {
  fire: ['..#..', '.#o#.', '#oyo#', '#oyo#', '.###.'],
  home: ['...#...', '..#r#..', '.#rrr#.', '#rrrrr#', '.#wBw#.', '.#wBw#.', '.#####.'],
  castle: ['#.#.#.#', '#g#g#g#', '#ggggg#', '#gg#gg#', '#g###g#', '#######'],
  store: ['.#####.', '#tbbbt#', '#######', '#bbybb#', '#bbbbb#', '#######'],
  forge: ['.#####.', '#GgggG#', '.#GGG#.', '..#G#..', '.#ror#.', '#######'],
  trade: ['...#...', '#######', '#y#y#y#', '.#.#.#.', '#yy#yy#', '.##.##.'],
  work: ['.####..', '#gggg#.', '#gGGg#.', '.#bb#..', '.#bb#..', '.#bb#..', '..##...'],
  tower: ['#.#.#', '#g#g#', '.#g#.', '.#g#.', '#ggg#', '#####'],
  cave: ['.####.', '#gGGg#', '#G##G#', '#G##G#', '######'],
  people: ['.##.', '#tt#', '#tt#', '#pp#', '#pp#', '.##.'],
  trader: ['.###.', '#ooo#', '#oyo#', '#ooo#', '.###.'],
  hunter: ['#.#.#', 'r#r#r', '#rrr#', '#rrr#', '.###.'],
  boss: ['#.#.#.#', 'r#r#r#r', '#rrrrr#', '#rwrwr#', '#rrrrr#', '.#####.'],
  beast: ['.###.', '#ttt#', '#twt#', '.###.'],
  pet: ['##.##', '#p#p#', '#ppp#', '.#p#.', '..#..'],
  ruin: ['##.....', '#g#.##.', '#g##gg#', '#g##gG#', '#gG#gG#', '#######'],
  ship: ['..#w...', '..#ww..', '..#www.', '#bbbbb#', '.#bbb#.'],
  flag: ['#y...', '#yyo.', '#yyyo', '#yyo.', '#y...', '#....', '#....'],
};
/** What stands for a building: the name of its glyph, or undefined for one that is not shown. */
const SIGN = {
  castle: 'castle', keep: 'castle', watchtower: 'tower', tower: 'tower', sentrytower: 'tower', market: 'trade', tradingpost: 'trade', caravanstop: 'trade', caravel: 'ship',
  forge: 'forge', smithy: 'forge', hut: 'home', leanto: 'home', longhouse: 'home', greenhouse: 'home',
};
/** Of glyphs that fall on one another the first is shown. */
const RANK = ['castle', 'trade', 'forge', 'store', 'tower', 'fire', 'ship', 'home', 'work'];
const CLEAR = 7; // px between two of them
export function signOf(type) {
  if (type === 'campfire' || type === 'plaza') return 'fire';
  return SIGN[type] ?? (STORES[type] && type !== 'feedtrough' ? 'store' : undefined) ?? (OBJECTS[type]?.station && OBJECTS[type].solid > 25 ? 'work' : undefined);
}

export class Minimap {
  constructor(game) {
    this.game = game;
    this.canvas = $('miniCanvas');
    this.glyphs = {};
    this.reset();
    $('miniZoom').addEventListener('click', () => this.setZoom(this.zoom === 1 ? 2 : 1));
    $('miniFold').addEventListener('click', () => this.fold());
    this.canvas.addEventListener('pointerdown', (e) => {
      const box = this.canvas.getBoundingClientRect();
      this.tap(((e.clientX - box.left) / box.width) * this.canvas.width, ((e.clientY - box.top) / box.height) * this.canvas.height);
      e.preventDefault();
    });
  }

  /** saved: what toJSON() gave, or nothing for a new world. */
  reset(saved) {
    this.tiles = new Map(); // chunk key -> its picture
    this.ground = null; // {img, key, late}: the explored land around the player
    this.wait = 0;
    this.pings = [];
    this.spots = []; // what an owl saw: {x, y, glyph, t}, for a while
    this.heading = Math.PI / 2;
    this.was = null;
    const at = saved?.waypoint;
    this.waypoint = Number.isFinite(at?.x) && Number.isFinite(at?.y) ? { x: at.x, y: at.y } : null;
    this.zoom = saved?.zoom === 1 ? 1 : 2;
    this.folded = !!saved?.folded;
    this.show();
  }

  toJSON() {
    return { zoom: this.zoom, folded: this.folded, waypoint: this.waypoint };
  }

  /** Shows places for so many seconds, on the rim when they are far. */
  spy(spots, seconds) {
    this.spots = spots.map((s) => ({ ...s, t: seconds }));
    for (const s of spots) this.pings.push({ x: s.x, y: s.y, t: 0 });
    this.wait = 0;
  }

  setZoom(zoom) {
    this.zoom = zoom;
    this.show();
  }

  fold(folded = !this.folded) {
    this.folded = folded;
    this.show();
  }

  show() {
    $('minimap').classList.toggle('folded', this.folded);
    $('miniFold').textContent = this.folded ? 'Map' : '–';
    $('miniFold').setAttribute('aria-expanded', !this.folded);
    $('miniFold').setAttribute('aria-label', this.folded ? 'Show the small map (N)' : 'Hide the small map (N)');
    $('miniZoom').textContent = `${this.zoom}x`;
    this.wait = 0;
  }

  /** px of the map for one world px. */
  get scale() {
    return (DOTS * this.zoom) / CHUNK_PX;
  }

  /** The world point in the middle: the player, or the way out while they are in a cave. */
  get centre() {
    const { player, world, survival } = this.game;
    return survival.inCave ? (this.surface ?? world.gen.camp) : player;
  }

  toMap(x, y) {
    const { width, height } = this.canvas;
    const c = this.centre;
    return [width / 2 + (x - c.x) * this.scale, height / 2 + (y - c.y) * this.scale];
  }

  toWorld(px, py) {
    const { width, height } = this.canvas;
    const c = this.centre;
    return { x: c.x + (px - width / 2) / this.scale, y: c.y + (py - height / 2) / this.scale };
  }

  /** A tap sets a waypoint, or takes it away when it is on it. With the QA Sandbox open it teleports. */
  tap(px, py) {
    const { game } = this;
    const at = this.toWorld(px, py);
    if (game.sandbox.open) {
      if (game.survival.inCave) return;
      game.sandbox.teleport(at.x, at.y);
      this.wait = 0;
      return;
    }
    if (this.waypoint) {
      const [wx, wy] = this.toMap(this.waypoint.x, this.waypoint.y);
      if (Math.hypot(this.held(wx, this.canvas.width) - px, this.held(wy, this.canvas.height) - py) < 9) return this.clear('Waypoint removed');
    }
    this.waypoint = { x: Math.round(at.x), y: Math.round(at.y) };
    this.pings.push({ ...this.waypoint, t: 0 });
    this.wait = 0;
    game.hud.toast(`Waypoint set, ${this.steps} steps away`);
  }

  clear(text) {
    this.waypoint = null;
    this.wait = 0;
    if (text) this.game.hud.toast(text);
  }

  get steps() {
    const { player } = this.game;
    return Math.round(Math.hypot(this.waypoint.x - player.x, this.waypoint.y - player.y) / TILE);
  }

  /** Every frame: follows the way the player goes. Draws only now and then. */
  update(dt) {
    const { player, survival, map } = this.game;
    if (!survival.inCave) this.surface = { x: player.x, y: player.y };
    const [dx, dy] = this.was ? [player.x - this.was.x, player.y - this.was.y] : [0, 0];
    const gone = Math.hypot(dx, dy);
    if (gone > 0.4 && gone < 60) this.heading = Math.atan2(dy, dx);
    else if (this.was && player.facing !== this.was.facing) this.heading = HEADING[player.facing] ?? this.heading;
    this.was = { x: player.x, y: player.y, facing: player.facing };
    for (const p of this.pings) p.t += dt;
    this.pings = this.pings.filter((p) => p.t < 1.4);
    for (const s of this.spots) s.t -= dt;
    this.spots = this.spots.filter((s) => s.t > 0);
    if (this.waypoint && !survival.inCave && Math.hypot(this.waypoint.x - player.x, this.waypoint.y - player.y) < ARRIVED) this.clear('You reached your waypoint');
    this.wait -= dt;
    if (this.folded) return;
    if (this.known !== map.seen.size) this.wait = 0;
    if (this.wait > 0) return;
    this.wait = EVERY;
    this.known = map.seen.size;
    this.draw();
  }

  // --- The land ---------------------------------------------------------------------

  /** The picture of one chunk, DOTS px wide. */
  tile(key) {
    let img = this.tiles.get(key);
    if (img) {
      this.tiles.delete(key); // re-inserted below: the oldest unused go first
      this.tiles.set(key, img);
      return img;
    }
    const { gen } = this.game.world;
    const [cx, cy] = key.split(',').map(Number);
    img = createPixelCanvas(DOTS, DOTS, (c) => {
      for (let j = 0; j < DOTS; j++) {
        for (let i = 0; i < DOTS; i++) {
          c.fillStyle = landColor(gen, (cx + (i + 0.5) / DOTS) * CHUNK_PX, (cy + (j + 0.5) / DOTS) * CHUNK_PX, cx * DOTS + i, cy * DOTS + j);
          c.fillRect(i, j, 1, 1);
        }
      }
    });
    this.tiles.set(key, img);
    if (this.tiles.size > KEEP) this.tiles.delete(this.tiles.keys().next().value);
    return img;
  }

  /** The explored land around the player's chunk. Made again only when it would look different. */
  land() {
    const { map } = this.game;
    const { x, y } = this.centre;
    const cell = DOTS * this.zoom;
    const [cx, cy] = [Math.floor(x / CHUNK_PX), Math.floor(y / CHUNK_PX)];
    const half = Math.ceil(this.canvas.width / 2 / cell) + 1; // chunks each way
    const key = `${cx},${cy},${this.zoom},${half},${map.seen.size}`;
    if (this.ground?.key === key && !this.ground.late) return this.ground;
    const size = (half * 2 + 1) * cell;
    const start = performance.now();
    let late = false;
    const img = this.ground?.img.width === size ? this.ground.img : createPixelCanvas(size, size);
    const c = img.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.fillStyle = FOG[0];
    c.fillRect(0, 0, size, size);
    for (let j = -half; j <= half; j++) {
      for (let i = -half; i <= half; i++) {
        const [u, v] = [cx + i, cy + j];
        const [px, py] = [(i + half) * cell, (j + half) * cell];
        const id = `${u},${v}`;
        if (!map.seen.has(id)) {
          for (let k = 0; k < 5; k++) { // wisps, so the unknown is not a flat black
            c.fillStyle = FOG[1 + (k & 1)];
            c.fillRect(px + Math.floor(hash2(k, u, v) * (cell - 4)), py + Math.floor(hash2(k + 9, u, v) * (cell - 1)), 4, 1);
          }
          continue;
        }
        if (!this.tiles.has(id) && performance.now() - start > BUDGET) {
          late = true;
          continue;
        }
        c.drawImage(this.tile(id), px, py, cell, cell);
        c.fillStyle = FOG[0]; // the rim of the known land frays out
        for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          if (map.seen.has(`${u + a},${v + b}`)) continue;
          for (let k = 0; k < cell; k++) {
            const deep = hash2(3, u * cell + (a ? 0 : k), v * cell + (b ? 0 : k) + a * 7 + b * 13) * 3 | 0;
            if (a) c.fillRect(a < 0 ? px : px + cell - deep, py + k, deep, 1);
            else c.fillRect(px + k, b < 0 ? py : py + cell - deep, 1, deep);
          }
        }
      }
    }
    this.ground = { img, key, late, x: (cx - half) * CHUNK_PX, y: (cy - half) * CHUNK_PX };
    return this.ground;
  }

  // --- Drawing ----------------------------------------------------------------------

  glyph(name) {
    return (this.glyphs[name] ??= createPixelCanvas(Math.max(...GLYPHS[name].map((r) => r.length)), GLYPHS[name].length, (c) => GLYPHS[name].forEach((row, y) => [...row].forEach((ch, x) => {
      if (!INK[ch]) return;
      c.fillStyle = INK[ch];
      c.fillRect(x, y, 1, 1);
    }))));
  }

  /** Keeps a marker inside the frame. */
  held(v, size) {
    return Math.max(5, Math.min(size - 5, v));
  }

  draw() {
    const { canvas, game } = this;
    const { player, world, survival, villagers, camera, map, herd } = game;
    const wide = Math.round(canvas.clientWidth);
    if (!wide) return;
    if (canvas.width !== wide) canvas.width = canvas.height = wide;
    const S = canvas.width;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.fillStyle = FOG[0];
    c.fillRect(0, 0, S, S);
    const land = this.land();
    const [gx, gy] = this.toMap(land.x, land.y);
    c.drawImage(land.img, Math.round(gx), Math.round(gy));

    const known = (x, y) => map.seen.has(`${Math.floor(x / CHUNK_PX)},${Math.floor(y / CHUNK_PX)}`);
    const mark = (name, x, y, edge = false) => {
      let [mx, my] = this.toMap(x, y);
      const out = mx < 0 || my < 0 || mx > S || my > S;
      if (!edge && (out || !known(x, y))) return;
      if (edge) [mx, my] = [this.held(mx, S), this.held(my, S)];
      const g = this.glyph(name);
      c.drawImage(g, Math.round(mx - g.width / 2), Math.round(my - g.height / 2));
    };

    if (!survival.inCave) this.drawView(c, camera);
    for (const o of world.placed) {
      if (o.type !== 'bridge' && o.type !== 'rail') continue;
      const [mx, my] = this.toMap(o.x, o.y);
      const long = o.type === 'bridge' ? Math.max(4, Math.round(o.length * this.scale)) : 2;
      const [w, h] = o.along === 'y' ? [2, long] : [long, 2];
      c.fillStyle = o.type === 'rail' ? '#3a2f2a' : '#c98d4e';
      c.fillRect(Math.round(mx - w / 2), Math.round(my - h / 2), w, h);
    }
    for (const key of this.near(land)) for (const o of world.chunks.get(key)?.objects ?? []) if (o.type === 'caveentrance') mark('cave', o.x, o.y);
    const spots = world.placed.map((o) => ({ sign: signOf(o.type), at: this.toMap(o.x, o.y), o })).filter((s) => s.sign).sort((a, b) => RANK.indexOf(a.sign) - RANK.indexOf(b.sign));
    const shown = [];
    for (const { sign, at, o } of spots) {
      if (shown.some((s) => Math.abs(s[0] - at[0]) < CLEAR && Math.abs(s[1] - at[1]) < CLEAR)) continue;
      shown.push(at);
      mark(sign, o.x, o.y);
    }
    for (const at of game.places?.made.values() ?? []) if (at.state === 'found') mark(PLACES[at.kind].glyph, at.x, at.y);
    for (const s of this.spots) if (s.t > 6 || Math.floor(s.t * 2) % 2) mark(s.glyph, s.x, s.y, true); // blinks before it goes
    const { trader } = game;
    if (trader?.here) mark('trader', trader.x, trader.y, true);
    for (const p of villagers.people.strangers) mark('people', p.x, p.y);
    for (const a of herd.list) if (a.age >= 1) mark(a.pen === null ? 'pet' : 'beast', a.x, a.y);
    if (!survival.inCave) {
      for (const a of survival.animals.list) {
        const s = SPECIES[a.kind];
        if (s.hunts || s.guards) mark(s.boss || s.hp >= 14 ? 'boss' : 'hunter', a.x, a.y);
        else if (s.size >= 18) mark('beast', a.x, a.y);
      }
    }
    // The way home, and the waypoint: they stay on the rim when they are further away.
    const home = villagers.home?.type ? villagers.home : world.gen.camp;
    const [hx, hy] = this.toMap(home.x, home.y);
    if (hx < 0 || hy < 0 || hx > S || hy > S) mark(villagers.home?.type ? 'home' : 'fire', home.x, home.y, true);
    if (this.waypoint) mark('flag', this.waypoint.x, this.waypoint.y, true);
    const goal = survival.inCave ? null : game.questPanel?.target;
    if (goal) this.pointTo(c, goal);
    for (const p of this.pings) this.ring(c, p);
    if (survival.inCave) {
      c.fillStyle = 'rgba(20,14,10,0.55)';
      c.fillRect(0, 0, S, S);
    }
    this.drawPlayer(c, S / 2, S / 2, player.dead);
    const text = this.waypoint ? `Flag: ${this.steps} steps` : survival.inCave ? 'In a cave' : game.sandbox.open ? 'Tap to teleport' : '';
    if ($('miniText').textContent !== text) $('miniText').textContent = text;
  }

  /** Keys of the explored chunks that the ground picture covers. */
  near({ x, y, img }) {
    const n = img.width / (DOTS * this.zoom);
    const [cx, cy] = [Math.round(x / CHUNK_PX), Math.round(y / CHUNK_PX)];
    const keys = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (this.game.map.seen.has(`${cx + i},${cy + j}`)) keys.push(`${cx + i},${cy + j}`);
    return keys;
  }

  /** What the screen shows now, as a thin frame. */
  drawView(c, camera) {
    const v = camera.view();
    const [x0, y0] = this.toMap(v.x0, v.y0).map(Math.round);
    const [x1, y1] = this.toMap(v.x1, v.y1).map(Math.round);
    c.fillStyle = 'rgba(255,243,214,0.5)';
    c.fillRect(x0, y0, x1 - x0, 1);
    c.fillRect(x0, y1, x1 - x0 + 1, 1);
    c.fillRect(x0, y0 + 1, 1, y1 - y0 - 1);
    c.fillRect(x1, y0, 1, y1 - y0);
  }

  /** The player, with a cone of light the way they face. Whole px, like everything else. */
  drawPlayer(c, x, y, dead) {
    const reach = 11 + this.zoom * 4;
    if (!dead) {
      for (let j = -reach; j <= reach; j++) {
        for (let i = -reach; i <= reach; i++) {
          const d = Math.hypot(i, j);
          if (d < 3 || d > reach) continue;
          const turn = Math.abs(((Math.atan2(j, i) - this.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (turn > OFF) continue;
          c.fillStyle = `rgba(255,236,170,${(0.6 * (1 - d / reach)).toFixed(2)})`;
          c.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1);
        }
      }
    }
    const [px, py] = [Math.round(x), Math.round(y)];
    c.fillStyle = INK['#'];
    c.fillRect(px - 2, py - 3, 5, 7);
    c.fillRect(px - 3, py - 2, 7, 5);
    c.fillStyle = dead ? '#9a9a9a' : '#ff5a3c';
    c.fillRect(px - 2, py - 2, 5, 5);
    c.fillStyle = '#ffe08a';
    c.fillRect(px + Math.round(Math.cos(this.heading) * 1.4) - 0, py + Math.round(Math.sin(this.heading) * 1.4), 1, 1);
    c.fillRect(px, py, 1, 1);
  }

  /** A ring that spreads from where the map was tapped. */
  ring(c, p) {
    const [x, y] = this.toMap(p.x, p.y);
    const r = 3 + (p.t % 0.7) * 14;
    c.fillStyle = `rgba(255,224,138,${Math.max(0, 1 - (p.t % 0.7) / 0.7).toFixed(2)})`;
    for (let k = 0; k < 28; k++) c.fillRect(Math.round(x + Math.cos((k / 28) * 6.283) * r), Math.round(y + Math.sin((k / 28) * 6.283) * r), 1, 1);
  }

  /** A small arrow near the player towards what the goal is about, and a frame on the thing itself. */
  pointTo(c, { x, y }) {
    const S = this.canvas.width;
    const [mx, my] = this.toMap(x, y);
    const d = Math.hypot(mx - S / 2, my - S / 2);
    if (mx > 4 && my > 4 && mx < S - 4 && my < S - 4) {
      const r = 5 + (Math.floor(performance.now() / 400) % 2);
      const [a, b] = [Math.round(mx), Math.round(my)];
      c.fillStyle = INK.y;
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        c.fillRect(a + i * r, b + j * r, 1, 1);
        c.fillRect(a + i * (r - 1), b + j * r, 1, 1);
        c.fillRect(a + i * r, b + j * (r - 1), 1, 1);
      }
    }
    if (d < 22) return;
    const [ux, uy] = [(mx - S / 2) / d, (my - S / 2) / d];
    const [ax, ay] = [Math.round(S / 2 + ux * 17), Math.round(S / 2 + uy * 17)];
    for (const [grow, ink] of [[1, INK['#']], [0, INK.y]]) {
      c.fillStyle = ink;
      for (let j = -6; j <= 6; j++) {
        for (let i = -6; i <= 6; i++) {
          const along = i * ux + j * uy;
          const side = Math.abs(j * ux - i * uy);
          if (along > -3 - grow && side <= (4 - along) * 0.5 + grow * 0.9 && along < 4.5 + grow) c.fillRect(ax + i, ay + j, 1, 1);
        }
      }
    }
  }

  /** The flag in the world itself. */
  attach(renderer) {
    renderer.addSource((view, add) => {
      const at = this.waypoint;
      if (!at || this.game.survival.inCave || at.x < view.x0 - 20 || at.x > view.x1 + 20 || at.y < view.y0 || at.y > view.y1 + 50) return;
      add({ footY: at.y, x: at.x, shadow: 6, draw: (r) => {
        const [x, y] = [at.x, at.y];
        r.rect(x - 1, y - 40, 3, 41, '#1d130b');
        r.rect(x, y - 39, 1, 39, '#a87a48');
        for (let i = 0; i < 18; i++) {
          const wave = Math.round(Math.sin(r.time * 5 - i * 0.45) * (i / 9));
          r.rect(x + 2 + i, y - 39 + wave, 1, 13, '#1d130b');
          r.rect(x + 2 + i, y - 38 + wave, 1, 11, i > 15 ? '#b5711f' : i % 6 < 3 ? '#ffc94d' : '#f0ae34');
        }
      } });
    });
  }
}

/** The colour of the land at a point: water, rock faces, or its biome with some spots in it. */
export function landColor(gen, x, y, i = 0, j = 0) {
  if (gen.riverDistance(x, y) < 0) return WATER;
  if (gen.isCliffCell(Math.floor(x / 16), Math.floor(y / 16))) return CLIFFS[gen.biomeAt(x, y)] ?? CLIFF;
  const biome = gen.biomeAt(x, y);
  if (biome === 'snow' && gen.isIce(x, y)) return ICE;
  const [ground, dark, light, share] = BIOME_COLORS[biome] ?? BIOME_COLORS.forest;
  const h = hash2(77, i, j);
  return h < share * 0.65 ? dark : h > 1 - share * 0.35 ? light : ground;
}
