// Putting up a building: a ghost shows where it would stand and whether it can. It stands
// ahead of the player, or where the mouse or a finger points. The rules are in build.js.
import { lookOf } from './ageBuildings.js';
import { checkSite, footprint } from './build.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { createPixelCanvas } from './palette.js';
import { framesOf } from './sprites.js';

const GOOD = '#8fe07a';
const BAD = '#ff6a55';
const GHOSTS = { farmplot: 'field_bare', pen: 'pen_front', bridge: null, channel: 'channel_dry_ew', campfire: 'campfire_ring', waterwheel: 'granary' };
const tinted = new WeakMap(); // frame -> {colour: frame}

/** The picture in one colour, half see-through over itself. */
function ghostOf(frame, color) {
  let set = tinted.get(frame);
  if (!set) tinted.set(frame, set = {});
  return (set[color] ??= [{
    ...frame, sx: 0, sy: 0,
    img: createPixelCanvas(frame.w, frame.h, (c) => {
      c.imageSmoothingEnabled = false;
      c.drawImage(frame.img, frame.sx, frame.sy, frame.w, frame.h, 0, 0, frame.w, frame.h);
      c.globalCompositeOperation = 'source-atop';
      c.globalAlpha = 0.42;
      c.fillStyle = color;
      c.fillRect(0, 0, frame.w, frame.h);
    }),
  }]);
}

export class Placement {
  constructor(game) {
    this.game = game;
    this.spot = null; // where the player points, in world px; null: ahead
    this.site = null; // {x, y, ok, why, ...}
  }

  /** The kind of building in the hand, or null. */
  get type() {
    const { player, inventory, vehicles, survival } = this.game;
    const type = ITEMS[inventory.held]?.places;
    return type && !player.dead && !vehicles.riding && !survival.work ? type : null;
  }

  get open() { return !!this.type; }

  /** The mouse or a finger points here. */
  point(x, y) {
    const { player } = this.game;
    this.spot = Math.hypot(x - player.x, y - player.y) < 260 ? { x, y } : null;
    this.stale = true;
  }

  /** Is a tap at this point on the ghost? */
  onGhost(x, y) {
    if (!this.site) return false;
    const [rx, ry] = footprint(this.type, this.site);
    return Math.abs(x - this.site.x) < Math.max(26, rx + 8) && y > this.site.y - 60 && y < this.site.y + Math.max(20, ry + 10);
  }

  update(dt) {
    const { type } = this;
    if (!type) {
      this.site = this.spot = null;
      return;
    }
    const { player, world } = this.game;
    if (player.moving) this.spot = null;
    const key = `${type},${Math.round(player.x / 3)},${Math.round(player.y / 3)},${player.facing},${world.changes}`;
    this.wait = (this.wait ?? 0) - dt;
    if (key === this.key && !this.stale && this.wait > 0) return;
    Object.assign(this, { key, stale: false, wait: 0.4 });
    this.site = checkSite(world, player, type, this.spot, this.people);
  }

  /** Everyone who must not end up inside a wall. */
  get people() {
    const { player, villagers, survival } = this.game;
    return [player, ...villagers.bodies.values(), ...survival.animals.list, ...this.game.herd.list];
  }

  /** Where it goes now, looked up afresh: {ok, why, x, y, ...}. */
  settle(type = this.type) {
    const { world, player } = this.game;
    this.site = checkSite(world, player, type, this.spot, this.people);
    return this.site;
  }

  attach(renderer) {
    renderer.addLayer('ground', (r) => this.site && this.open && this.ground(r));
    renderer.addSource((view, add) => {
      const { site, type } = this;
      if (!site || !this.open) return;
      const def = OBJECTS[type];
      const name = type in GHOSTS ? GHOSTS[type] : lookOf(type, this.game.crafting.era) ?? type;
      if (!name) return;
      const frame = framesOf(renderer.art, name)[0];
      const flat = !def.solid && type !== 'pen';
      const lift = { farmplot: 34, channel: 20, rail: 27, pen: 46 }[type] ?? (def.own && def.solid ? 5 : 0);
      add({
        footY: site.y + (flat ? -30 : 0), x: site.x, box: { x0: site.x - frame.w / 2, y0: site.y - frame.h, x1: site.x + frame.w / 2, y1: site.y + lift + 4 },
        draw: (r) => r.sprite(ghostOf(frame, site.ok ? GOOD : BAD), 0, site.x, site.y + lift, false, 0.66 + Math.sin(r.time * 4) * 0.08),
      });
    });
  }

  /** The ground it takes up: a ring of dashes that walks round. */
  ground(r) {
    const { site, type } = this;
    const [rx, ry, square] = footprint(type, site);
    const color = site.ok ? GOOD : BAD;
    const n = Math.round((rx + ry) / 3.2);
    const at = Math.floor(r.time * 5);
    for (let i = 0; i < n * 2; i++) {
      if ((i + at) % 4 > 1) continue;
      const t = i / (n * 2);
      if (!square) {
        const a = t * Math.PI * 2;
        r.rect(Math.round(site.x + Math.cos(a) * rx) - 1, Math.round(site.y + Math.sin(a) * ry), 3, 2, color);
        continue;
      }
      const d = t * 4 * (rx + ry);
      const [x, y] = d < 2 * rx ? [d - rx, -ry] : d < 2 * rx + 2 * ry ? [rx, d - 2 * rx - ry] : d < 4 * rx + 2 * ry ? [3 * rx + 2 * ry - d, ry] : [-rx, 4 * rx + 3 * ry - d];
      r.rect(Math.round(site.x + x) - 1, Math.round(site.y + y) - 1, 3, 2, color);
    }
  }
}

