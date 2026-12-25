// Draws the buildings that are more than one picture: walls and rails that join up, bridges,
// fields, pens, the mill at the river, ships and trains. What each looks like follows from
// the world, so nothing about its picture is kept with it.
import { isWet, stageOf } from './farm.js';
import { soilPicture } from './farmArt.js';
import { drawPits } from './homesteadArt.js';
import { roastItem } from './fire.js';
import { JOINED, joinsOf, railLook } from './grid.js';
import { channelLook, wetChannels } from './irrigation.js';
import { heldPicture } from './production.js';
import { OBJECTS } from './objects.js';
import { ITEMS } from './items.js';
import { drawBadge, outlineOf } from './targetArt.js';
import { drawIdleRing, drawStoneFoam } from './water.js';

/** The picture of a building in this age. */
export function lookOf(type, era) {
  const { looks, sprite } = OBJECTS[type];
  return looks?.findLast(([from]) => era >= from)[1] ?? sprite;
}

export class AgeBuildings {
  constructor(game) {
    this.game = game;
  }

  /** Adds what stands of one placed object to the renderer's list. */
  addTo(add, o) {
    const def = OBJECTS[o.type];
    if (o.type === 'bridge') return undefined;
    if (def.building) return this.game.siteArt.site(add, o);
    if (JOINED[o.type]?.family === 'wall') return this.wall(add, o);
    return this[o.type]?.(add, o, def);
  }

  attach(renderer) {
    renderer.own = this;
    renderer.addSource((view, add) => {
      const { nature } = this.game.renderer;
      for (const t of this.game.world.soil.tiles.values()) {
        if (t.crop && t.x > view.x0 - 40 && t.x < view.x1 + 40 && t.y > view.y0 - 10 && t.y < view.y1 + 60) this.crop(add, t, t.x, t.y + 11, nature.wind(t.x, t.y));
      }
    });
    renderer.addLayer('ground', (r, view) => {
      this.soil(r, view);
      drawPits(r, view, this.game.world.pits, this.game.survival.weather.rain);
    });
    // Bridges are longer than the margin in which the renderer looks for things.
    renderer.addSource((view, add) => {
      for (const o of this.game.world.placed) {
        if (o.type === 'bridge') this.planks(add, o);
        else if (o.hearth && o.x > view.x0 - 60 && o.x < view.x1 + 60 && o.y > view.y0 - 40 && o.y < view.y1 + 60) this.hearth(add, o);
      }
    });
    // What goes on at the workshops: a bar while it does, the finished thing when it is done.
    renderer.addLayer('top', (r, view) => {
      for (const o of this.game.world.placed) {
        if (!o.jobs || o.x < view.x0 - 40 || o.x > view.x1 + 40 || o.y < view.y0 || o.y > view.y1 + 90) continue;
        const { ready, share, item } = heldPicture(o);
        const y = o.y - Math.min(62, r.art[lookOf(o.type, this.game.crafting.era)]?.[0].h ?? 40) - 8;
        if (ready) drawBadge(r, ITEMS[item].icon ?? item, o.x, y - Math.round(Math.sin(r.time * 3) + 1));
        else {
          r.rect(o.x - 15, y - 3, 30, 6, '#1e1510');
          r.rect(o.x - 14, y - 2, 28, 4, '#5a4632');
          r.rect(o.x - 14, y - 2, Math.round(28 * share), 4, '#e0a23c');
          r.rect(o.x - 14, y - 2, Math.round(28 * share), 1, '#ffd98a');
        }
      }
    });
    renderer.addLayer('ground', (r, view) => {
      const { world, crafting } = this.game;
      const on = (o, rx, ry) => o.x + rx > view.x0 && o.x - rx < view.x1 && o.y + ry > view.y0 && o.y - ry < view.y1;
      for (const o of world.placed) {
        if (o.type === 'farmplot' && on(o, 80, 50)) this.field(r, o);
        else if (o.type === 'rail' && on(o, 30, 30)) for (const look of railLook(joinsOf(world, o))) r.sprite(`rail_${look}`, 0, o.x, o.y + 27);
        else if (o.type === 'channel' && on(o, 30, 24)) this.ditch(r, o);
        else if (o.type === 'bridge' && on(o, 300, 300)) this.deck(r, o, crafting.era >= 4 ? 'stone' : 'wood');
        else if (o.type === 'pen' && on(o, 110, 80)) this.yard(r, o);
      }
    });
  }

  marks(r, o, name, x, y, flip) {
    if (r.marked?.target.object === o) r.sprite([outlineOf(r.art[name][0], r.marked.color)], 0, x, y, flip, r.markAlpha);
  }

  // --- Walls ---------------------------------------------------------------------

  wall(add, o) {
    const { world, player, villagers } = this.game;
    const joins = joinsOf(world, o);
    const kind = o.type === 'stonewall' ? 'stonewall' : o.type === 'fence' ? 'fence' : 'palisade';
    const target = { object: o };
    if (OBJECTS[o.type].door) {
      const near = [player, ...villagers.bodies.values()].some((b) => Math.abs(b.x - o.x) < 46 && Math.abs(b.y - o.y) < 52);
      add({ footY: o.y + 4, x: o.x, sprite: near ? `${o.type}_open` : o.type, frame: 0, target, shadow: 0, alpha: 1 });
      return;
    }
    const across = /[ew]/.test(joins) || !joins;
    const along = /[ns]/.test(joins);
    if (along) add({ footY: o.y + 13, x: o.x, sprite: `${kind}_y`, frame: 0, target, alpha: 1 });
    if (across) {
      // Only towards the neighbours, so a corner has no loose end.
      const full = !along || (joins.includes('e') && joins.includes('w'));
      const box = { x0: o.x - 25, y0: o.y - 70, x1: o.x + 25, y1: o.y + 5 };
      add({
        footY: o.y + 2, x: o.x, box, target,
        draw: (r) => {
          const s = r.art[`${kind}_x`][0];
          const y = o.y + 5 - s.h;
          if (full) r.image(s.img, s.sx, s.sy, s.w, s.h, o.x - 25, y);
          else if (joins.includes('e')) r.image(s.img, s.sx + 25, s.sy, s.w - 25, s.h, o.x, y);
          else r.image(s.img, s.sx, s.sy, 25, s.h, o.x - 25, y);
        },
        outline: (r, color, alpha) => full && r.sprite([outlineOf(r.art[`${kind}_x`][0], color)], 0, o.x, o.y + 2, false, alpha),
      });
    }
  }

  // --- Fields and pens --------------------------------------------------------------

  field(r, o) {
    r.sprite('field_bare', 0, o.x, o.y + 34);
    if (isWet(o)) r.rect(o.x - 62, o.y - 30, 124, 60, 'rgba(28,20,24,0.34)');
    this.marks(r, o, 'field_bare', o.x, o.y + 34);
  }

  /** The logs and stones of the plaza, and its flames while there is wood. */
  plaza(add, o) {
    add({ footY: o.y - 30, x: o.x, sprite: 'plaza_base', frame: 0, lift: -30, target: { object: o }, alpha: 1 });
    if (o.fuel > 0) add({ footY: o.y, x: o.x, sprite: `plaza_flame${Math.floor(this.game.renderer.time * 7) % 3}`, frame: 0, alpha: 1 });
  }

  watertrough(add, o) {
    add({ footY: o.y + 8, x: o.x, sprite: o.level > 0.04 ? 'waterlog' : 'waterlog_empty', frame: 0, target: { object: o }, alpha: 1 });
  }

  farmplot(add, o) {
    const box = { x0: o.x - 64, y0: o.y - 34, x1: o.x + 64, y1: o.y + 34 };
    add({ footY: o.y - 36, x: o.x, box, target: { object: o }, draw() {} });
    if (o.crop) for (const y of [-2, 26]) for (const x of [-42, 0, 42]) this.crop(add, o, o.x + x, o.y + y, this.game.renderer.nature.wind(o.x, o.y));
  }

  /** One plant, or one tuft of them, standing in the soil. */
  crop(add, { crop, grown }, x, y, wind) {
    const stage = stageOf(grown);
    add({ footY: y, x, sprite: `crop_${crop}_${stage}`, frame: 0, alpha: 1, lean: stage && crop !== 'cabbage' && crop !== 'pumpkin' ? Math.round(wind * 2) : 0 });
  }

  /** The tilled tiles in view: the ground below everyone's feet, and what grows on it. */
  soil(r, view) {
    const { soil } = this.game.world;
    for (const t of soil.tiles.values()) {
      if (t.x < view.x0 - 24 || t.x > view.x1 + 24 || t.y < view.y0 - 16 || t.y > view.y1 + 16) continue;
      const look = `${isWet(t)}${t.fed > 0}${soil.changes}`;
      if (t.look !== look) Object.defineProperties(t, { look: { value: look, writable: true, enumerable: false, configurable: true }, art: { value: soilPicture(soil.joins(t), isWet(t), t.fed > 0, Math.abs(Math.round(t.x / 48) + Math.round(t.y / 32)) % 3), writable: true, enumerable: false, configurable: true } });
      r.image(t.art.img, 0, 0, t.art.w, t.art.h, t.x - 24, t.y - 16);
    }
  }

  feedtrough(add, o) {
    add({ footY: o.y, x: o.x, sprite: o.slots.some(Boolean) ? 'feedtrough_full' : 'feedtrough', frame: 0, target: { object: o }, shadow: 26, alpha: 1 });
  }

  yard(r, o) {
    r.sprite('trough', 0, o.x + 50, o.y - 34);
    r.sprite('pen_back', 0, o.x, o.y - 46);
  }

  pen(add, o) {
    for (const s of [-1, 1]) add({ footY: o.y + 12, x: o.x + s * 86, sprite: 'pen_side', frame: 0, lift: -14, alpha: 1 });
    add({ footY: o.y + 52, x: o.x, sprite: 'pen_front', frame: 0, target: { object: o }, alpha: 1, shadow: 0 });
  }

  /** A piece of water channel. Glints run along it, so one sees that the water flows. */
  ditch(r, o) {
    const { world } = this.game;
    const wet = wetChannels(world).has(o);
    const look = channelLook(world, o);
    r.sprite(`channel_${wet ? 'wet' : 'dry'}_${look}`, 0, o.x, o.y + 20);
    if (r.marked?.target.object === o) this.marks(r, o, `channel_${wet ? 'wet' : 'dry'}_${look}`, o.x, o.y + 20);
    if (!wet) return;
    const across = /[ew]/.test(look) || !look;
    for (let k = 0; k < 2; k++) {
      const d = Math.floor((r.time * 14 + k * 23 + (across ? o.x : o.y)) % (across ? 40 : 28)) - (across ? 20 : 14);
      if (across && !(d < 0 ? look.includes('w') : look.includes('e')) && Math.abs(d) > 6) continue;
      if (across) r.rect(o.x + d, o.y - 1 + k * 3, 4, 1, 'rgba(170,214,214,0.65)');
      else r.rect(o.x - 2 + k * 4, o.y + d, 1, 3, 'rgba(170,214,214,0.65)');
    }
  }

  channel(add, o) {
    add({ footY: o.y - 30, x: o.x, box: { x0: o.x - 22, y0: o.y - 14, x1: o.x + 22, y1: o.y + 14 }, target: { object: o }, draw() {} });
  }

  /** The stones behind a cooking hearth, and the spit with what hangs on it in front. */
  hearth(add, o) {
    add({ footY: o.y - 9, x: o.x, sprite: 'hearth_back', frame: 0, alpha: 1, shadow: 38 });
    add({ footY: o.y + 13, x: o.x, sprite: 'hearth_spit', frame: 0, alpha: 1 });
    o.roast.slice(0, 4).forEach((c, i) => add({ footY: o.y + 13.1 + i * 0.01, x: o.x + (i - (Math.min(4, o.roast.length) - 1) / 2) * 13, sprite: `spit_${roastItem(c)}`, frame: 0, lift: 14, alpha: 1 }));
  }

  // --- At the river --------------------------------------------------------------------

  waterwheel(add, o) {
    const s = o.side || 1;
    add({ footY: o.y, x: o.x, sprite: 'granary', frame: 0, flip: s < 0, target: { object: o }, shadow: 50, tall: false, alpha: 1 });
    add({ footY: o.y + 6, x: o.x + s * 70, sprite: `wheel${Math.floor(this.game.renderer.time * 7) % 4}`, frame: 0, alpha: 1, lift: -10 });
  }

  deck(r, o, kind) {
    const n = Math.round(o.length / 48);
    for (let k = 0; k < n; k++) {
      const d = (k - (n - 1) / 2) * 48;
      if (o.along === 'x') this.underDeck(r, o.x + d, o.y + 44);
      if (o.along === 'x') r.sprite(`bridge_${kind}_x`, 0, o.x + d, o.y + 47);
      else r.sprite(`bridge_${kind}_y`, 0, o.x, o.y + d + 27);
    }
  }

  /** The shadow of a bridge on the water, and foam where the current meets a post. */
  underDeck(r, x, y) {
    if (!this.game.world.gen.isWater(x, y + 8)) return;
    r.rect(x - 24, y, 48, 8, 'rgba(12,26,34,0.42)');
    r.rect(x - 24, y + 8, 48, 3, 'rgba(12,26,34,0.2)');
    drawStoneFoam(r, x, y + 5, 16, 6, r.time);
    drawIdleRing(r, x, y + 6, 15, r.time);
  }

  planks(add, o) {
    const kind = this.game.crafting.era >= 4 ? 'stone' : 'wood';
    const n = Math.round(o.length / 48);
    const end = o.length / 2;
    if (o.along === 'x') {
      for (let k = 0; k < n; k++) add({ footY: o.y + 32, x: o.x + (k - (n - 1) / 2) * 48, sprite: `bridge_${kind}_rail`, frame: 0, lift: -2, alpha: 1 });
      for (const s of [-1, 1]) for (const [y, foot] of [[-28, -28], [34, 34]]) add({ footY: o.y + foot, x: o.x + s * end, sprite: 'bridge_post', frame: 0, target: { object: o }, alpha: 1 });
    } else {
      for (const sy of [-1, 1]) for (const sx of [-1, 1]) add({ footY: o.y + sy * end + 4, x: o.x + sx * 38, sprite: 'bridge_post', frame: 0, target: { object: o }, alpha: 1 });
    }
  }

  caravel(add, o) {
    if (o.away > 0) {
      add({ footY: o.y, x: o.x, sprite: 'bridge_post', frame: 0, target: { object: o }, alpha: 1 });
      return;
    }
    const { vehicles, renderer } = this.game;
    const mine = vehicles.riding === o;
    if (mine) o.left = vehicles.left;
    const bob = Math.round(Math.sin(renderer.time * (mine && vehicles.moving ? 4 : 1.6) + o.x * 0.01));
    add({ footY: o.y + 12, x: o.x, sprite: 'caravel', frame: 0, flip: !o.left, lift: bob, target: mine ? null : { object: o }, alpha: 1 });
  }

  locomotive(add, o) {
    const { vehicles } = this.game;
    const mine = vehicles.riding === o;
    if (mine) o.left = vehicles.left;
    const shake = mine && vehicles.moving ? Math.floor(vehicles.gone / 12) % 2 : 0;
    add({ footY: o.y + 14, x: o.x, sprite: 'locomotive', frame: 0, flip: !!o.left, lift: shake, shadow: 44, target: mine ? null : { object: o }, alpha: 1 });
  }
}
