// What building sites look like: the building grows from the ground up inside its scaffolding, and
// a sign above says how long it will take. Also the pegs that show the level of a finished one.
import { lookOf } from './ageBuildings.js';
import { clockText, defOf, healthOf, isWorkedOn, levelOf, scaffoldOf, typeOf } from './buildings.js';
import { JOINED } from './grid.js';
import { OBJECTS } from './objects.js';
import { framesOf } from './sprites.js';
import { outlineOf } from './targetArt.js';

const INK = '#1e1815';
const FACE = '700 PXpx system-ui, "Segoe UI", Roboto, "Noto Sans Arabic", sans-serif';
/** Walls and ditches are more than one picture; this one stands for them while they are built. */
const PICTURE = { channel: 'channel_dry_ew' };
const pictureOf = (type, era) => PICTURE[type] ?? lookOf(type, era);
const PAUSE = ['.oo..oo.', '.oo..oo.', '.oo..oo.', '.oo..oo.', '.oo..oo.', '.oo..oo.'];

export class SiteArt {
  constructor(game) { this.game = game; }

  attach(renderer) {
    renderer.addSource((view, add) => {
      for (const o of this.game.world.placed) if (o.state === 'upgrading' && this.near(o, view)) this.frame(add, o);
    });
    renderer.addLayer('ground', (r, view) => {
      for (const o of this.game.world.placed) if (isWorkedOn(o) && this.near(o, view)) r.sprite(`${scaffoldOf(OBJECTS[o.type].solid)}_ground`, 0, o.x, o.y);
    });
    renderer.addLayer('top', (r, view) => {
      for (const o of this.game.world.placed) {
        if (!this.near(o, view)) continue;
        if (isWorkedOn(o)) (!JOINED[o.type] || o.assignedNpcs.length) && this.sign(r, o); // a long wall has one sign, not twenty
        else if (o.level > 1 && !defOf(o)?.ladder) this.pegs(r, o);
      }
    });
  }

  near(o, v) { return o.x > v.x0 - 110 && o.x < v.x1 + 110 && o.y > v.y0 - 30 && o.y < v.y1 + 170; }

  /** A site: poles behind, as much of the building as is done, poles in front. */
  site(add, o) {
    const { sprite, shadow } = OBJECTS[o.type];
    const art = this.game.renderer.art;
    const poles = art[sprite][0];
    const target = { object: o };
    add({ footY: o.y - 12, x: o.x, sprite: `${sprite}_back`, frame: 0, lift: -12, alpha: 1 });
    const whole = framesOf(art, pictureOf(typeOf(o), this.game.crafting.era))[0];
    const rows = Math.round(whole.h * Math.min(1, 0.06 + o.buildProgress * 0.94));
    const y = o.y + whole.foot - rows;
    add({
      footY: o.y, x: o.x, shadow, target, box: { x0: o.x - (whole.w >> 1), y0: y, x1: o.x + (whole.w >> 1), y1: o.y + whole.foot },
      draw: (r) => r.image(whole.img, whole.sx, whole.sy + whole.h - rows, whole.w, rows, o.x - Math.round(whole.w / 2), y),
    });
    add({
      footY: o.y + 1, x: o.x, target, box: { x0: o.x - (poles.w >> 1), y0: o.y + poles.foot - poles.h, x1: o.x + (poles.w >> 1), y1: o.y + poles.foot },
      draw: (r) => r.sprite(sprite, 0, o.x, o.y),
      outline: (r, color, alpha) => r.sprite([outlineOf(poles, color)], 0, o.x, o.y, false, alpha),
    });
  }

  /** Poles around a building that is getting better. */
  frame(add, o) {
    const sprite = scaffoldOf(OBJECTS[o.type].solid);
    add({ footY: o.y - 12, x: o.x, sprite: `${sprite}_back`, frame: 0, lift: -12, alpha: 1 });
    add({ footY: o.y + 1, x: o.x, sprite, frame: 0, lift: 1, alpha: 1, target: { object: o } });
  }

  /** Top of what stands there, for the sign. */
  topOf(o) {
    const { art } = this.game.renderer;
    const s = framesOf(art, scaffoldOf(OBJECTS[o.type].solid))[0];
    const b = framesOf(art, pictureOf(typeOf(o), this.game.crafting.era))[0];
    return o.y - Math.max(s.h - s.foot, o.state === 'upgrading' ? b.h - b.foot : 0) - 6;
  }

  /** The bar, the clock, and who is at work. In whole pixels of the screen, so the letters stay sharp. */
  sign(r, o) {
    const { ctx, camera } = r;
    const { buildings } = this.game;
    const { paused, names, why } = buildings.statusOf(o);
    const u = Math.max(1, Math.round(camera.dpr ?? 1)); // one pixel of the sign
    const cx = Math.round(o.x * camera.scale) - camera.ox;
    let y = Math.round(this.topOf(o) * camera.scale) - camera.oy - 52 * u;
    y = Math.max(4 * u, y);
    const plate = (text, top, size, color, icon) => {
      ctx.font = FACE.replace('PX', size * u);
      const wide = Math.ceil(ctx.measureText(text).width);
      const gap = icon ? 16 * u : 0;
      const w = wide + gap + 12 * u;
      const h = (size + 6) * u;
      const x = Math.round(cx - w / 2);
      ctx.fillStyle = INK;
      ctx.fillRect(x, top, w, h);
      ctx.fillStyle = '#4a3222';
      ctx.fillRect(x + u, top + u, w - 2 * u, h - 2 * u);
      ctx.fillStyle = '#5d412b';
      ctx.fillRect(x + u, top + u, w - 2 * u, u);
      if (icon === 'hammer') {
        const s = r.art.hammer[0];
        const k = (14 * u) / Math.max(s.w, s.h);
        ctx.drawImage(s.img, s.sx, s.sy, s.w, s.h, x + 4 * u, top + Math.round((h - s.h * k) / 2), Math.round(s.w * k), Math.round(s.h * k));
      } else icon?.forEach((row, j) => [...row].forEach((dot, i) => {
        if (dot === '.') return;
        ctx.fillStyle = '#ffd98a';
        ctx.fillRect(x + (5 + i) * u, top + (((size + 6 - icon.length) >> 1) + j) * u, u, u);
      }));
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = color;
      ctx.fillText(text, x + 6 * u + gap, top + Math.round(h / 2) + (u >> 1));
    };
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    plate(`${o.state === 'upgrading' ? 'UPGRADE' : 'BUILD'}: ${clockText(buildings.timeLeft(o))}`, y, 12, '#ffe9b8', paused ? PAUSE : 'hammer');
    // The bar
    const [bw, bh, by] = [84 * u, 9 * u, y + 20 * u];
    const bx = Math.round(cx - bw / 2);
    ctx.fillStyle = INK;
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#4a3222';
    ctx.fillRect(bx + u, by + u, bw - 2 * u, bh - 2 * u);
    const full = Math.round(((bw - 4 * u) * o.buildProgress) / u) * u;
    ctx.fillStyle = paused ? '#a08a4a' : '#8fb04a';
    ctx.fillRect(bx + 2 * u, by + 2 * u, full, bh - 4 * u);
    ctx.fillStyle = paused ? '#c4ad68' : '#d2dc74';
    ctx.fillRect(bx + 2 * u, by + 2 * u, full, u);
    plate(paused ? `Paused (${why})` : `${names.length > 1 ? 'Builders' : 'Builder'}: ${names.join(', ')}`, by + 11 * u, 10, paused ? '#ffc48a' : '#e9d9b4');
    ctx.restore();
  }

  /** A small board with a peg for each level, for buildings that keep their looks. */
  pegs(r, o) {
    const x = Math.round(o.x - OBJECTS[o.type].solid - 8);
    const y = o.y + 10;
    const n = levelOf(o);
    r.rect(x - 2, y - 10, 4, 11, INK);
    r.rect(x - 1, y - 10, 2, 10, '#7d5230');
    r.rect(x - 8, y - 21, 16, 12, INK);
    r.rect(x - 7, y - 20, 14, 10, healthOf(o) < 0.5 ? '#7a3b2a' : '#7d5230');
    r.rect(x - 7, y - 20, 14, 1, '#a06c3e');
    for (let i = 0; i < n; i++) r.rect(x - n * 2 + 1 + i * 4, y - 18, 2, 6, n === 3 ? '#ffd75e' : '#f0dcae');
  }
}
