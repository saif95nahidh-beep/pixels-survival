// The map of where the player has been. Ground that was never seen stays blank; a map, a
// spyglass, a drone or a voyage uncover more. The colours come from the world generator.
import { CHUNK_PX } from './config.js';
import { landColor } from './minimap.js';
import { PALETTE } from './palette.js';
import { KINDS as PLACES } from './places.js';

const $ = (id) => document.getElementById(id);
const DOTS = 6; // per side of a chunk
const LEAST = 9; // chunks across that are shown at least

export class WorldMap {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.tiles = new Map(); // key -> colours, made when first shown
    this.reset();
    $('map').addEventListener('click', () => this.toggle());
    $('mapClose').addEventListener('click', () => this.toggle(false));
  }

  reset(seen = []) {
    this.seen = new Set(seen);
    this.tiles.clear();
    this.last = '';
  }

  toggle(open = !this.isOpen) {
    if (open) this.game.closePanels(this);
    this.isOpen = open;
    $('mapPanel').hidden = !open;
    $('map').setAttribute('aria-expanded', open);
    this.wait = 0;
    if (open) this.draw();
  }

  /** Uncovers all chunks within r chunks of a point. */
  reveal(x, y, r) {
    const [cx, cy] = [Math.floor(x / CHUNK_PX), Math.floor(y / CHUNK_PX)];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.hypot(i, j) <= r + 0.4) this.seen.add(`${cx + i},${cy + j}`);
  }

  /** How far the player can see, in chunks. */
  get sight() {
    const { inventory, progress } = this.game;
    return (progress.has('satellites') ? 14 : inventory.count('tablet') ? 3 : inventory.count('map') ? 2 : 1) + (progress.has('trails') ? 1 : 0);
  }

  update(dt) {
    const { player, survival } = this.game;
    if (survival.inCave) return;
    const key = `${Math.floor(player.x / CHUNK_PX)},${Math.floor(player.y / CHUNK_PX)},${this.sight}`;
    if (key !== this.last) {
      this.last = key;
      this.reveal(player.x, player.y, this.sight);
    }
    this.wait = (this.wait ?? 0) - dt;
    if (this.isOpen && this.wait <= 0) {
      this.wait = 0.12;
      this.draw();
    }
  }

  tile(key) {
    let t = this.tiles.get(key);
    if (t) return t;
    const { gen } = this.game.world;
    const [cx, cy] = key.split(',').map(Number);
    t = [];
    for (let j = 0; j < DOTS; j++) {
      for (let i = 0; i < DOTS; i++) {
        const x = (cx + (i + 0.5) / DOTS) * CHUNK_PX;
        const y = (cy + (j + 0.5) / DOTS) * CHUNK_PX;
        t.push(landColor(gen, x, y, cx * DOTS + i, cy * DOTS + j));
      }
    }
    this.tiles.set(key, t);
    return t;
  }

  draw() {
    const { player, world, inventory, renderer, villagers, survival } = this.game;
    const canvas = $('mapCanvas');
    const size = canvas.width;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#d8bf8c';
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < 260; i++) { // the grain of old paper
      c.fillStyle = i % 2 ? '#cfb47e' : '#e0ca9a';
      c.fillRect((i * 83) % size, (i * 151) % size, 6, 3);
    }
    const at = survival.inCave ? world.gen.camp : player;
    const px = at.x / CHUNK_PX;
    const py = at.y / CHUNK_PX;
    let across = LEAST;
    for (const key of this.seen) {
      const [cx, cy] = key.split(',').map(Number);
      const far = Math.max(Math.abs(cx + 0.5 - px), Math.abs(cy + 0.5 - py)) * 2 + 1;
      if (far <= 34) across = Math.max(across, far);
    }
    const dot = Math.max(2, Math.floor(size / across / DOTS)); // whole px, so the map stays crisp
    const cell = dot * DOTS;
    const spot = (x, y) => [Math.round(size / 2 + (x / CHUNK_PX - px) * cell), Math.round(size / 2 + (y / CHUNK_PX - py) * cell)];
    const start = performance.now();
    let late = false;
    for (const key of this.seen) {
      const [cx, cy] = key.split(',').map(Number);
      const [x, y] = spot(cx * CHUNK_PX, cy * CHUNK_PX);
      if (x > size || y > size || x < -cell || y < -cell) continue;
      if (!this.tiles.has(key) && performance.now() - start > 14) {
        late = true;
        continue;
      }
      this.tile(key).forEach((color, i) => {
        c.fillStyle = color;
        c.fillRect(x + (i % DOTS) * dot, y + Math.floor(i / DOTS) * dot, dot, dot);
      });
      for (const [i, j, w, h, dx, dy] of [[0, -1, cell, 2, 0, 0], [0, 1, cell, 2, 0, cell - 2], [-1, 0, 2, cell, 0, 0], [1, 0, 2, cell, cell - 2, 0]]) {
        if (this.seen.has(`${cx + i},${cy + j}`)) continue;
        c.fillStyle = PALETTE.outline;
        c.fillRect(x + dx, y + dy, w, h);
      }
    }
    if (late) this.wait = 0;
    const known = (x, y) => this.seen.has(`${Math.floor(x / CHUNK_PX)},${Math.floor(y / CHUNK_PX)}`);
    const icon = (name, x, y, most = 34) => {
      const s = renderer.art[name]?.[0];
      const [mx, my] = spot(x, y);
      if (!s || !known(x, y) || mx < 0 || my < 0 || mx > size || my > size) return;
      const k = most / Math.max(s.w, s.h);
      c.drawImage(s.img, s.sx, s.sy, s.w, s.h, Math.round(mx - (s.w * k) / 2), Math.round(my - (s.h * k) / 2), Math.round(s.w * k), Math.round(s.h * k));
    };
    for (const at of this.game.places?.made.values() ?? []) if (at.state !== 'made') icon(PLACES[at.kind].icon, at.x, at.y, 26);
    for (const o of world.placed) {
      if (o.type === 'rail' || o.type === 'bridge') {
        const [mx, my] = spot(o.x, o.y);
        const n = Math.max(3, Math.round((cell * 48) / CHUNK_PX));
        c.fillStyle = o.type === 'rail' ? '#3a2f2a' : '#a5703c';
        const long = o.type === 'bridge' ? Math.max(n * 2, Math.round((cell * o.length) / CHUNK_PX)) : n;
        const [w, h] = o.along === 'y' ? [n, long] : [long, n];
        c.fillRect(mx - (w >> 1), my - (h >> 1), w, h);
      }
    }
    if (inventory.count('map') || inventory.count('tablet') || this.game.progress.has('satellites')) {
      for (const key of this.seen) {
        for (const o of world.chunks.get(key)?.objects ?? []) if (o.type === 'caveentrance') icon('cave_mouth', o.x, o.y, 30);
      }
    }
    icon('campfire_ring', world.gen.camp.x, world.gen.camp.y, 28);
    for (const o of world.placed) if (['castle', 'caravel', 'locomotive', 'windmill', 'waterwheel', 'factory', 'market'].includes(o.type)) icon(o.type === 'waterwheel' ? 'wheel0' : o.type, o.x, o.y, 36);
    const { home } = villagers;
    if (home.type) icon(home.type === 'hut' ? 'house1' : home.type, home.x, home.y, 40);
    for (const p of villagers.people.strangers) icon('campfire_big', p.x, p.y, 24);
    const { waypoint } = this.game.minimap;
    if (waypoint) {
      const [wx, wy] = spot(waypoint.x, waypoint.y).map((v) => Math.max(8, Math.min(size - 24, v)));
      const g = this.game.minimap.glyph('flag');
      c.drawImage(g, wx - 3, wy - 21, g.width * 3, g.height * 3);
    }
    const [mx, my] = spot(at.x, at.y);
    c.fillStyle = '#21150d';
    c.fillRect(mx - 7, my - 7, 14, 14);
    c.fillStyle = '#ff5a3c';
    c.fillRect(mx - 5, my - 5, 10, 10);
    c.fillStyle = '#ffe08a';
    c.fillRect(mx - 2, my - 2, 4, 4);
    const text = `${this.seen.size} areas explored. ${inventory.count('map') || inventory.count('tablet') ? 'Your map shows caves and uncovers more as you walk.' : 'Make a paper map or a spyglass to uncover more.'}`;
    if ($('mapText').textContent !== text) $('mapText').textContent = text;
  }
}
