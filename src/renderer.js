// Draws the world, always on whole screen pixels and without smoothing.
//
// Each frame goes: ground, moving water (water.js), flat overlays, contact shadows, then one list of
// everything that stands, sorted by the y of its foot (see drawList.js), then smoke,
// darkness, mist, glow (lighting.js), sparks and fireflies (atmosphere.js) and debug overlays. Only what overlaps the screen gets that far.
//
// Later phases plug in without editing this file:
//   renderer.addSource((view, add) => add(entry))                  things that stand
//     entry: {footY, x, shadow, target} and either {sprite, frame, flip, alpha, lift} or {draw(r)}
//     lean and shove move a sprite as nature.js says; flash 0..1 lights it up; outline(r, color) or a sprite can be marked
//   renderer.sprite(frames, i, x, y, flip)                         a frame of any clip, see animator.js
//   renderer.addLayer('ground' | 'top', (r, view) => {...})        flat overlays
//   renderer.addLight((view, add) => add(x, y, radius, strength, kind))  light in the dark;
//     kind is a row of LIGHTS in lighting.js, such as 'torch' or 'lantern'
import { drawEmbers, drawFireflies, drawAir, drawMist, drawSmoke } from './atmosphere.js';
import { CELL, CHUNK_PX, CLIFF_HEIGHT } from './config.js';
import { overlaps, pick, sortByFoot, spriteBox } from './drawList.js';
import { lookOf } from './ageBuildings.js';
import { fireStats } from './fire.js';
import { Lighting, cullLights, drawPoolLight, drawReflections } from './lighting.js';
import { OBJECTS } from './objects.js';
import { Nature } from './nature.js';
import { PALETTE, createPixelCanvas } from './palette.js';
import { flashOf, outlineOf } from './targetArt.js';
import { paintChunk } from './terrainArt.js';
import { RIM } from './worldGen.js';
import { hash2 } from './noise.js';
import { winterCold } from './seasons.js';
import { framesOf } from './sprites.js';
import { Foam, drawIdleRing, drawRings, drawStoneFoam, drawWater } from './water.js';

const TALL = 250; // nothing drawn reaches further than this above its foot
// biome -> [colour of the glaze, how strong]. What only grows in one biome was painted for it, see OWN.
const ZONE_TINT = {
  forest: ['#1d4a4a', 0.13], meadow: ['#e6c74e', 0.1], valley: ['#b06a3c', 0.13], riverbank: ['#3f8a86', 0.08], desert: ['#dd9a4a', 0.26], oasis: ['#d9b04a', 0.1], snow: ['#cfe2f6', 0.36],
  autumn: ['#d9762a', 0.34], gold: ['#e0b13a', 0.34], // leaves that turn
};
/** Is a spot in the river covered by a bridge? */
const underBridge = (world, p) => world.placed.some((o) => o.type === 'bridge' && Math.abs(p.x - o.x) < (o.along === 'x' ? o.length / 2 : 44) + 14 && Math.abs(p.y - o.y) < (o.along === 'x' ? 44 : o.length / 2) + 14);
const OWN = new Set(['frostpine', 'frosttree', 'snowpine', 'sandrock', 'sandstone', 'houdoo', 'cactus', 'cactusyoung', 'prickly', 'barrelcactus', 'agave', 'aloe', 'tumbleweed', 'thornbush', 'drytuft', 'tamarisk', 'geode', 'claypile', 'cranberry', 'caveentrance']);
const LEAFY = new Set(['oak', 'oakyoung', 'oakmature', 'oakancient', 'birch', 'willow', 'hawthorn', 'appletree', 'peartree', 'cherrytree', 'hazeltree', 'hivetree', 'autumntree', 'oaksapling']);
const TURNS = new Set([...LEAFY, 'bush', 'berrybush', 'fern', 'tallgrass', 'highgrass']);
const SOFT = [[1, 0.28], [0.84, 0.36], [0.66, 0.5], [0.46, 0.55]]; // rings of a contact shadow: size, share of the full tint

/** Does something that was built stand on this tuft? Looked up again when something is built. */
function builtOver(world, p) {
  const n = world.placed.length;
  if (p.checked !== n || p.of !== world) {
    p.checked = n;
    p.of = world;
    p.under = world.placed.some((o) => Math.abs(o.x - p.x) < 46 && Math.abs(o.y - p.y) < 34);
  }
  return p.under;
}

export class Renderer {
  constructor(canvas, camera, sprites) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.camera = camera;
    this.art = sprites.art;
    this.chunkArt = new Map();
    this.spare = [];
    this.job = null; // the chunk being painted
    this.shadows = new Map();
    this.foam = new Foam();
    this.leaning = new Map(); // small plants drawn leaning, ready to stamp: see leant()
    this.tints = new Map(); // copies in the colours of a biome: see tinted()
    this.lighting = new Lighting();
    this.nature = new Nature();
    this.marked = null; // {target, color}: what gets an outline
    this.list = []; // what the last frame drew, back to front
    this.sources = [];
    this.own = null; // draws the buildings that are more than one picture, see ageBuildings.js
    this.era = 0; // houses follow the age
    this.season = { frost: 0, fall: 0 }; // in steps, see seasons.js
    this.lights = [];
    this.lit = []; // the lights of the last frame, and how dark it was: for webglPost.js
    this.sky = { night: 0 };
    this.layers = { ground: [], top: [] };
    this.debug = { collision: false, chunks: false };
    this.stats = { chunks: 0, drawn: 0 };
    this.time = 0;
  }

  addSource(fn) { this.sources.push(fn); }

  addLight(fn) { this.lights.push(fn); }

  addLayer(name, fn) { this.layers[name].push(fn); }

  reset() {
    this.hurry = false; // for the title screen: nothing waits for its frames, so more of each is spent on painting
    for (const a of this.chunkArt.values()) this.spare.push(a.ground);
    this.chunkArt.clear();
    this.job = null; // half-painted for the old world
    this.nature.reset();
  }

  resize() {
    const { width, height } = this.camera;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  // --- Drawing helpers, all in world px -----------------------------------

  /** Draws part of an image with its top-left corner at (x, y). */
  image(img, sx, sy, w, h, x, y, flip = false, alpha = 1) {
    const { scale, ox, oy } = this.camera;
    const { ctx } = this;
    const dx = Math.round(x * scale) - ox;
    const dy = Math.round(y * scale) - oy;
    const dw = Math.round((x + w) * scale) - ox - dx;
    const dh = Math.round((y + h) * scale) - oy - dy;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    if (flip) {
      ctx.setTransform(-1, 0, 0, 1, dx * 2 + dw, 0);
      ctx.drawImage(img, sx, sy, w, h, dx, dy, dw, dh);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else ctx.drawImage(img, sx, sy, w, h, dx, dy, dw, dh);
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  /**
   * Draws a sprite standing with its foot at (x, y). name can also be a set of frames,
   * such as those sliceSheet() makes. s.px is the column that stands on x (default: the middle).
   */
  sprite(name, frame, x, y, flip = false, alpha = 1) {
    const set = typeof name === 'string' ? framesOf(this.art, name) : name;
    const s = set[frame % set.length];
    this.image(s.img, s.sx, s.sy, s.w, s.h, Math.round(x - (flip ? s.w - (s.px ?? s.w / 2) : s.px ?? s.w / 2)), Math.round(y - s.h + s.foot), flip, alpha);
  }

  /**
   * Draws one frame leaning: its foot stays, its top moves `lean` px to the side. Rows are
   * shifted by whole px, so it stays pixel art. shove moves all of it.
   */
  bent(s, x, y, lean, flip = false, alpha = 1, shove = 0) {
    const x0 = Math.round(x - s.w / 2) + Math.round(shove);
    const y0 = Math.round(y - s.h + s.foot);
    const base = Math.max(1, s.h - s.foot - 1);
    const off = (row) => Math.round(lean * Math.max(0, 1 - row / base) ** 1.4);
    let from = 0;
    let now = off(0);
    for (let row = 1; row <= s.h; row++) {
      const next = row < s.h ? off(row) : NaN;
      if (next === now) continue;
      this.image(s.img, s.sx, s.sy + from, s.w, row - from, x0 + now, y0 + from, flip, alpha);
      from = row;
      now = next;
    }
  }

  /**
   * The same picture as bent() makes, kept for the next time. Grass and ferns are most of what
   * stands on screen, and this way each takes one stamp instead of one for every shifted row.
   */
  leant(s, lean) {
    const k = Math.round(lean * 2) / 2;
    const key = `${s.sx},${s.sy},${k}`;
    let copies = this.leaning.get(s.img);
    if (!copies) this.leaning.set(s.img, copies = new Map());
    let c = copies.get(key);
    if (!c) {
      const pad = Math.ceil(Math.abs(k));
      const base = Math.max(1, s.h - s.foot - 1);
      const img = createPixelCanvas(s.w + pad * 2, s.h, (ctx) => {
        ctx.imageSmoothingEnabled = false;
        for (let row = 0; row < s.h; row++) ctx.drawImage(s.img, s.sx, s.sy + row, s.w, 1, pad + Math.round(k * Math.max(0, 1 - row / base) ** 1.4), row, s.w, 1);
      });
      c = { img, sx: 0, sy: 0, w: s.w + pad * 2, h: s.h, foot: s.foot };
      copies.set(key, c);
      if (copies.size > 700) copies.delete(copies.keys().next().value);
    }
    return c;
  }

  /** A plant or stone in the light of its biome: a thin glaze that shifts its colours and its dark outline alike. */
  tinted(s, zone) {
    const [color, share] = ZONE_TINT[zone] ?? [];
    if (!color) return s;
    const key = `${zone},${s.sx},${s.sy}`;
    let copies = this.tints.get(s.img);
    if (!copies) this.tints.set(s.img, copies = new Map());
    let c = copies.get(key);
    if (!c) {
      const img = createPixelCanvas(s.w, s.h, (ctx) => {
        ctx.drawImage(s.img, s.sx, s.sy, s.w, s.h, 0, 0, s.w, s.h);
        ctx.globalCompositeOperation = 'source-atop';
        ctx.globalAlpha = share;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, s.w, s.h);
        if (zone !== 'snow') return;
        ctx.globalAlpha = 0.55; // a dusting on the upper third
        for (let x = 0; x < s.w; x++) {
          const deep = s.h * (0.14 + hash2(5, x >> 1, s.w) * 0.2);
          for (let y = 0; y < deep; y++) if (hash2(6, x, y) > 0.45) { ctx.fillStyle = '#eef6fd'; ctx.fillRect(x, y, 1, 1); }
        }
      });
      copies.set(key, c = { ...s, img, sx: 0, sy: 0 });
    }
    return c;
  }

  /** A sprite entry of the list, with how it moves, its flash and its outline. */
  prop(d) {
    const s = this.tinted(framesOf(this.art, d.sprite)[d.frame], d.zone);
    const y = d.footY - (d.lift ?? 0);
    if (d.lean && s.w * s.h < 6400) {
      const c = this.leant(s, d.flip ? -d.lean : d.lean);
      this.image(c.img, 0, 0, c.w, c.h, Math.round(d.x - c.w / 2) + Math.round(d.shove ?? 0), Math.round(y - c.h + c.foot), d.flip, d.alpha ?? 1);
    } else this.bent(s, d.x, y, d.lean ?? 0, d.flip, d.alpha ?? 1, d.shove);
    if (d.flash > 0) this.bent(flashOf(s), d.x, y, d.lean ?? 0, d.flip, d.flash * 0.32, d.shove);
    if (this.isMarked(d)) this.bent(outlineOf(s, this.marked.color), d.x, y, d.lean ?? 0, d.flip, this.markAlpha, d.shove);
  }

  /** Is this entry what the player would act on? */
  isMarked({ target }) {
    const at = this.marked?.target;
    return !!at && !!target && ['object', 'animal', 'person', 'pet', 'trader'].some((k) => at[k] && at[k] === target[k]);
  }

  /** The outline breathes a little, so it is seen without shouting. */
  get markAlpha() {
    return 0.72 + Math.sin(this.time * 3.4) * 0.16;
  }

  /** Draws a sprite at another size, its top-left corner at (x, y). */
  scaled(s, x, y, w, h) {
    const { scale, ox, oy } = this.camera;
    this.ctx.drawImage(s.img, s.sx, s.sy, s.w, s.h, Math.round(x * scale) - ox, Math.round(y * scale) - oy, Math.round(w * scale), Math.round(h * scale));
  }

  /**
   * The trail of a swung tool: a crescent of whole px about (x, y), from angle a to b in degrees
   * (0 ahead, -90 up), wide and bright where the head is now. left: mirrored.
   */
  arc(x, y, reach, a, b, alpha, left = false) {
    if (alpha <= 0) return;
    const { ctx } = this;
    const seen = new Set(); // each px once, or the see-through ones would show a grid
    const n = Math.max(6, Math.ceil((Math.abs(b - a) * Math.PI / 180) * reach * 1.5));
    for (let i = n; i >= 0; i--) {
      const t = i / n;
      const at = ((a + (b - a) * t) * Math.PI) / 180;
      ctx.globalAlpha = alpha * t * 0.7;
      for (let k = 0; k < Math.max(1, t * 6); k++) {
        const px = Math.round(x + (left ? -1 : 1) * Math.cos(at) * (reach - k));
        const py = Math.round(y + Math.sin(at) * (reach - k));
        if (seen.has(px * 8192 + py)) continue;
        seen.add(px * 8192 + py);
        this.rect(px, py, 1, 1, k < 2 ? '#fff4d6' : '#e8cf9a');
      }
    }
    ctx.globalAlpha = 1;
  }

  /** A sprite turned about its foot, in radians: only for a tree that comes down. */
  turned(s, x, y, angle, flip = false) {
    const { ctx, camera: { scale, ox, oy } } = this;
    const [sin, cos] = [Math.sin(angle) * scale, Math.cos(angle) * scale];
    ctx.setTransform(cos * (flip ? -1 : 1), sin * (flip ? -1 : 1), -sin, cos, Math.round(x * scale) - ox, Math.round(y * scale) - oy);
    ctx.drawImage(s.img, s.sx, s.sy, s.w, s.h, -Math.round(s.w / 2), s.foot - s.h, s.w, s.h);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  rect(x, y, w, h, color) {
    const { scale, ox, oy } = this.camera;
    this.ctx.fillStyle = color;
    const dx = Math.round(x * scale) - ox;
    const dy = Math.round(y * scale) - oy;
    this.ctx.fillRect(dx, dy, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  }

  /** A soft, cool ellipse on the ground, darkest where the thing touches it. */
  shadow(x, y, r) {
    if (!r) return;
    let s = this.shadows.get(r);
    if (!s) {
      const h = Math.max(3, Math.round(r * 0.42));
      const [tint, full] = /^rgba\((.+),\s*([\d.]+)\)$/.exec(PALETTE.shadow).slice(1);
      s = createPixelCanvas(r * 2, h * 2, (c) => {
        for (const [size, share] of SOFT) {
          const [rx, ry] = [r * size, h * size];
          c.fillStyle = `rgba(${tint},${(full * share).toFixed(3)})`;
          for (let j = Math.round(h - ry); j < Math.round(h + ry); j++) {
            const half = Math.round(Math.sqrt(Math.max(0, 1 - ((j - h + 0.5) / ry) ** 2)) * rx);
            c.fillRect(r - half, j, half * 2, 1);
          }
        }
      });
      this.shadows.set(r, s);
    }
    this.image(s, 0, 0, s.width, s.height, Math.round(x - s.width / 2), Math.round(y - s.height / 2));
  }

  // --- Frame ----------------------------------------------------------------

  /** Chunk pictures for the view. Paints missing ones within a time budget. */
  /** Has all the land in a view been painted? */
  painted(view) {
    for (let cy = Math.floor(view.y0 / CHUNK_PX); cy <= Math.floor((view.y1 + CLIFF_HEIGHT) / CHUNK_PX); cy++) {
      for (let cx = Math.floor(view.x0 / CHUNK_PX); cx <= Math.floor(view.x1 / CHUNK_PX); cx++) if (!this.chunkArt.has(`${cx},${cy}`)) return false;
    }
    return true;
  }

  visibleChunks(world, view, budgetMs) {
    const list = [];
    const missing = [];
    const x0 = Math.floor(view.x0 / CHUNK_PX);
    const x1 = Math.floor(view.x1 / CHUNK_PX);
    const y0 = Math.floor(view.y0 / CHUNK_PX);
    const y1 = Math.floor((view.y1 + CLIFF_HEIGHT) / CHUNK_PX);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const key = `${cx},${cy}`;
        const art = this.chunkArt.get(key);
        if (art) {
          this.chunkArt.delete(key);
          this.chunkArt.set(key, art);
          list.push(art);
          if (art.frost !== this.season.frost) missing.push([cx, cy, key, true]);
        } else missing.push([cx, cy, key]);
      }
    }
    const start = performance.now();
    const limit = Math.max(24, (list.length + missing.length) * 2);
    // Nearest first, so what is about to scroll in is ready soonest.
    const mx = (view.x0 + view.x1) / 2 / CHUNK_PX - 0.5;
    const my = (view.y0 + view.y1) / 2 / CHUNK_PX - 0.5;
    const far = ([x, y, , stale]) => Math.hypot(x - mx, y - my) + (stale ? 1000 : 0);
    missing.sort((a, b) => far(a) - far(b));
    for (const [cx, cy, key] of missing) {
      const { frost } = this.season;
      if (this.job?.key !== key || this.job.frost !== frost) {
        if (this.job) this.spare.push(this.job.ground);
        const ground = this.spare.pop() ?? createPixelCanvas(CHUNK_PX, CHUNK_PX);
        this.job = { key, ground, frost, painter: paintChunk(ground, world.gen, cx, cy, frost) };
      }
      const { ground, painter } = this.job;
      let step = painter.next();
      while (!step.done && performance.now() - start < budgetMs) step = painter.next();
      if (!step.done) break;
      this.job = null;
      const art = { cx, cy, ground, frost, ...step.value };
      const before = this.chunkArt.get(key); // from another season: it stayed until this one was ready
      if (before) {
        this.spare.push(before.ground);
        this.chunkArt.delete(key);
        list[list.indexOf(before)] = art;
      } else list.push(art);
      this.chunkArt.set(key, art);
      if (this.chunkArt.size > limit) {
        const [oldKey, old] = this.chunkArt.entries().next().value;
        this.chunkArt.delete(oldKey);
        this.spare.push(old.ground);
      }
      if (performance.now() - start > budgetMs) break;
    }
    return list;
  }

  render(world, player, { dt, ambient, dark, night, flash = 0, cloud = 0, instant, air = true, rain = 0, weather = rain }) {
    this.time += dt;
    const { ctx, camera } = this;
    const { scale } = camera;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = PALETTE.grassDark;
    ctx.fillRect(0, 0, camera.width, camera.height);

    // A margin paints chunks just before they scroll into view.
    const chunks = this.visibleChunks(world, camera.view(instant ? 0 : 288), instant ? Infinity : this.hurry ? 14 : 4);
    for (const c of chunks) {
      this.image(c.ground, 0, 0, CHUNK_PX, CHUNK_PX, c.cx * CHUNK_PX, c.cy * CHUNK_PX);
    }
    const view = camera.view(100);
    const { particles } = this.lighting.quality;
    const lights = dark > 0.02 ? this.findLights(world, camera.view(300), camera.view(0)) : [];
    this.lit = lights;
    Object.assign(this.sky, { night, dark, flash, cloud });
    this.foam.draw(this, chunks, camera.view(0), this.time);
    drawWater(this, chunks, view, this.time, particles);
    drawRings(this, this.nature.rings);
    this.afloat(chunks, world, view);
    for (const fn of this.layers.ground) fn(this, view);
    if (lights.length) {
      drawReflections(this, world.gen, chunks, lights, dark, this.time);
      if (this.waters) drawPoolLight(this, this.waters(view), lights, dark, this.time);
    }

    this.collect(world, player, camera.view(0), chunks);
    for (const w of this.wet) drawIdleRing(this, w.x, w.y, 9, this.time);
    for (const d of this.flat) {
      if (d.sprite === 'steppingstone' && underBridge(world, { x: d.x, y: d.footY })) continue;
      if (d.sprite === 'steppingstone') this.shadow(d.x + 2, d.footY + 3, 25);
      this.sprite(d.sprite, d.frame, d.x, d.footY, d.flip);
      if (d.sprite === 'steppingstone') drawStoneFoam(this, d.x, d.footY - (d.box.y1 - d.box.y0) / 2 + framesOf(this.art, d.sprite)[d.frame].foot, d.box.x1 - d.box.x0, d.box.y1 - d.box.y0, this.time);
    }
    for (const d of this.list) if (d.shadow) this.shadow(d.x + (d.tall ? 8 : 0), d.footY - 1, d.shadow);
    for (const d of this.list) {
      if (d.draw) {
        d.draw(this);
        if (d.outline && this.isMarked(d)) d.outline(this, this.marked.color, this.markAlpha);
      }
      else if (d.band) this.image(d.band.img, d.band.sx, d.band.sy, d.band.w, d.band.h, d.box.x0, d.box.y0);
      else this.prop(d);
    }
    this.stats.chunks = chunks.length;
    this.stats.drawn = this.list.length;

    this.lighting.measure(dt);
    drawSmoke(this, this.smokes ? [...world.fires, ...this.smokes(view)] : world.fires, view, this.time, particles);
    if (dark > 0.02) {
      const open = air ? Math.min(1, Math.max(0, night - 0.25) * 1.6) : 0; // how far evening has come, outdoors
      this.lighting.gain = this.shaded ? 0.6 : 1;
      this.lighting.prepare(camera, lights, { ambient, dark, time: this.time });
      this.lighting.drawShade(ctx);
      drawMist(this, world.gen, lights, camera.view(0), this.time, open, particles);
      this.lighting.drawGlow(ctx);
      drawFireflies(this, world, camera.view(0), this.time, open * (1 - rain), particles);
    }
    if (flash > 0) { // for a moment even the air is bright
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(150,176,232,${(flash * 0.2).toFixed(3)})`;
      ctx.fillRect(0, 0, camera.width, camera.height);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (air) drawAir(this, world.gen, camera.view(0), this.time, { night: dark, rain: weather, amount: particles, nature: this.nature });
    drawEmbers(this, world.fires, view, this.time, particles, this.sparks?.(view));
    for (const fn of this.layers.top) fn(this, view);
    if (this.debug.collision) this.drawCollision(world, camera.view(0));
    if (this.debug.chunks) this.drawChunkGrid(camera.view(0), scale);
  }

  /** The coat of the season on something that grew here: {sprite, zone}. */
  seasonal(o, sprite, zone, picked) {
    const { frost, fall } = this.season;
    if ((!frost && !fall) || o.id[0] === 'p' || picked || zone === 'desert' || zone === 'oasis' || zone === 'snow' || OWN.has(o.type)) return null;
    const own = hash2(91, Math.round(o.x), Math.round(o.y)); // each tree turns at its own time
    if (frost > 0.3 && own < winterCold(frost) * 1.1) {
      const bare = LEAFY.has(o.type) && OBJECTS[o.type].tall && hash2(92, Math.round(o.x), Math.round(o.y)) < 0.6;
      return { sprite: bare ? 'bare' : sprite, zone: 'snow' };
    }
    if (own < fall && TURNS.has(o.type)) return { sprite, zone: own * 7 % 1 < 0.6 ? 'autumn' : 'gold' };
    return null;
  }

  /** Fills `list` with everything standing on screen, back to front, and `flat` with what lies under it. */
  collect(world, player, screen, chunks = []) {
    const { gen } = world;
    this.flat = [];
    this.list = [];
    this.wet = []; // reeds that stand in the water
    const flicker = Math.floor(this.time * 8);
    const add = (d) => {
      if (d.sprite) {
        const set = framesOf(this.art, d.sprite);
        d.frame %= set.length;
        d.box = spriteBox(set[d.frame], d.x, d.footY - (d.lift ?? 0));
      }
      // A shadow can reach the screen before its owner does.
      const r = d.shadow ?? 0;
      if (d.box && !overlaps(d.box, screen) && !(r && overlaps({ x0: d.x - r, y0: d.footY - r, x1: d.x + r + 8, y1: d.footY + r }, screen))) return;
      (d.flat ? this.flat : this.list).push(d);
    };
    world.eachObject(screen.x0 - 110, screen.y0 - 40, screen.x1 + 110, screen.y1 + TALL, (o, picked) => {
      const def = OBJECTS[o.type];
      if (o.type === 'trunk' && this.nature.falls.some((f) => f.hides === o.id)) return undefined;
      if (def.own) return void this.own?.addTo(add, o);
      if (o.lift && gen.rimAt(o.x, o.y) < RIM + 0.12) return undefined; // the rounded edge leaves it no ground
      const sprite = def.looks ? lookOf(o.type, this.era) : picked ? def.picked : o.type === 'campfire' ? fireStats(o).art : def.empty && world.isStripped(o) ? def.empty : def.sprite ?? def.item;
      const tall = def.tall && !picked;
      // Trees in front of the player turn see-through.
      const faded = tall && o.y > player.y && o.y - player.y < 190 && Math.abs(o.x - player.x) < Math.max(74, def.solid + 26) - ((def.like ?? o.type) === 'pine' ? 18 : 0);
      const n = this.nature.look(o);
      const dress = gen.isCave(o.y) ? null : this.seasonal(o, sprite, o.zone, picked);
      const wet = o.type === 'reeds' && world.gen.isWater(o.x, o.y); // these ride the water
      if (wet && !picked) this.wet.push(o);
      add({
        footY: o.y + n.y, x: o.x + n.x, sprite: dress?.sprite ?? sprite, zone: OWN.has(o.type) ? undefined : dress?.zone ?? o.zone, lean: picked ? 0 : n.lean, shove: n.shove, flash: picked ? 0 : n.flash,
        frame: o.type === 'campfire' ? flicker : o.variant, flip: o.flip, lift: (o.lift ?? 0) + n.lift + (wet ? Math.round(Math.sin(this.time * 1.4 + o.x)) : 0), flat: def.flat, tall, faded,
        alpha: faded ? 0.3 : 1,
        shadow: o.lift ? 0 : picked ? Math.min(20, def.shadow) : def.shadow,
        target: picked || o.lift || !(def.item || def.use) ? null : { object: o },
      });
    });
    for (let cy = Math.floor(screen.y0 / CHUNK_PX); cy <= Math.floor((screen.y1 + CLIFF_HEIGHT) / CHUNK_PX); cy++) {
      for (let cx = Math.floor(screen.x0 / CHUNK_PX); cx <= Math.floor(screen.x1 / CHUNK_PX); cx++) {
        const cliffs = this.chunkArt.get(`${cx},${cy}`)?.cliffs;
        for (const b of cliffs?.bands ?? []) {
          add({ footY: b.sortY, x: b.x, band: { ...b, img: cliffs.img }, box: { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h } });
        }
      }
    }
    for (const c of chunks) {
      for (const p of c.props) if (p.type === 'riverrock' && !underBridge(world, p)) add({ footY: p.y, x: p.x, sprite: 'riverrock', frame: p.variant, flip: p.flip, alpha: 1 });
    }
    // Small grass that moves. It is only to look at, so slow devices go without.
    const { tufts } = this.nature;
    tufts.length = 0;
    if (this.lighting.quality.particles > 0.4) {
      for (const c of chunks) {
        for (const p of c.props) {
          if (p.type !== 'tuft' || p.x < screen.x0 - 20 || p.x > screen.x1 + 20 || p.y < screen.y0 || p.y > screen.y1 + 24 || builtOver(world, p)) continue;
          tufts.push(p);
          add({ footY: p.y, x: p.x, sprite: 'tuft', frame: p.variant, flip: p.flip, alpha: 1, lean: this.nature.look(p).lean });
        }
      }
    }
    this.nature.addTo(add, this.art);
    for (const fn of this.sources) fn(screen, add);
    sortByFoot(this.list);
  }

  /** What floats, and what the water does round stones. Under everything that stands. */
  afloat(chunks, world, view) {
    for (const c of chunks) {
      for (const p of c.props) {
        if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1 || underBridge(world, p)) continue;
        if (p.type === 'riverrock') {
          this.shadow(p.x + 2, p.y + 1, 24);
          drawStoneFoam(this, p.x, p.y - 1, 34 + (p.variant % 3) * 6, 13, this.time);
          drawIdleRing(this, p.x, p.y, 25, this.time);
        } else {
          const bob = Math.round(Math.sin(this.time * 1.1 + p.x) * 0.8);
          const drift = Math.round(Math.sin(this.time * 0.35 + p.y) * 1.5);
          this.shadow(p.x + drift + 1, p.y + 3, 17);
          this.sprite('lilypad', p.variant, p.x + drift, p.y + bob, p.flip);
          if (p.variant < 2) drawIdleRing(this, p.x, p.y, 14, this.time);
        }
      }
    }
  }

  /** What the last frame shows at a world point: {object} or {animal}, or null. */
  pick(x, y) {
    return pick(this.list, x, y)?.target ?? null;
  }

  /**
   * Everything that shines on the screen: fires, ways out of caves, and what addLight() brings, but no more than
   * the quality allows. view: where to look for it, wider than the screen by the reach of a big fire.
   */
  findLights(world, view, screen) {
    const lights = [];
    const add = (x, y, radius, strength = 1, kind = 'torch') => radius && lights.push({ x, y, radius, strength, kind });
    for (const o of world.fires) if (fireStats(o).light) add(o.x, o.y - 14, fireStats(o).light, 1, o.state);
    world.eachObject(view.x0, view.y0, view.x1, view.y1, (o) => {
      if (OBJECTS[o.type].light && !this.unlit?.(o)) add(o.x, o.y + (o.type === 'standtorch' ? -26 : OBJECTS[o.type].glow ? -14 : 10), OBJECTS[o.type].light, this.shine?.(o) ?? 1, OBJECTS[o.type].glow ?? 'daylight');
    });
    for (const fn of this.lights) fn(view, add);
    return cullLights(lights, screen, this.lighting.quality.lights);
  }

  drawCollision(world, view) {
    for (let j = Math.floor(view.y0 / CELL); j <= view.y1 / CELL; j++) {
      for (let i = Math.floor(view.x0 / CELL); i <= view.x1 / CELL; i++) {
        const x = (i + 0.5) * CELL;
        const y = (j + 0.5) * CELL;
        if (world.isCliff(x, y)) this.rect(i * CELL, j * CELL, CELL, CELL, 'rgba(226,80,50,0.45)');
        else if (world.gen.isDeepWater(x, y)) this.rect(i * CELL, j * CELL, CELL, CELL, 'rgba(60,120,240,0.45)');
      }
    }
    const { ctx, camera } = this;
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = Math.max(1, camera.scale);
    world.eachObject(view.x0, view.y0, view.x1, view.y1, (o, picked) => {
      const r = OBJECTS[o.type].solid * camera.scale;
      if (!r || picked || o.lift) return;
      ctx.beginPath();
      ctx.ellipse(o.x * camera.scale - camera.ox, o.y * camera.scale - camera.oy, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  drawChunkGrid(view, scale) {
    const line = 1 / scale;
    for (let x = Math.ceil(view.x0 / CHUNK_PX); x * CHUNK_PX < view.x1; x++) this.rect(x * CHUNK_PX, view.y0, line, view.y1 - view.y0, '#ffe9a8');
    for (let y = Math.ceil(view.y0 / CHUNK_PX); y * CHUNK_PX < view.y1; y++) this.rect(view.x0, y * CHUNK_PX, view.x1 - view.x0, line, '#ffe9a8');
    const { ctx, camera } = this;
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `${12 * camera.dpr}px monospace`;
    for (const { cx, cy } of this.chunkArt.values()) {
      ctx.fillText(`${cx}, ${cy}`, cx * CHUNK_PX * scale - camera.ox + 8, cy * CHUNK_PX * scale - camera.oy + 16 * camera.dpr);
    }
  }
}
