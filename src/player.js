// The survivor: movement, animation and body stats.
import { gaitOf, shiver } from './feel.js';
import { Animator } from './animator.js';
import { drawBody, flameOf } from './body.js';
import { PLAYER_SPEED, RUN_FACTOR, WADE_FACTOR } from './config.js';
import { EMPTY_OUTFIT, GARMENTS, survivalEffects } from './garments.js';
import { overlaps } from './drawList.js';
import { backOf, shieldOf } from './costumes.js';
import { moodOf } from './emotes.js';
import { composeSurvivor, DEFAULT_LOOK } from './survivor.js';
import { DIFFICULTY, FRESH, stepVitals } from './vitals.js';

export class Player {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.facing = 'front'; // front, back, left, right
    this.animator = new Animator();
    this.moving = false;
    this.wading = false;
    this.running = false;
    Object.assign(this, FRESH); // health, warmth, hunger, stamina, illness
    this.noclip = false;
    this.invincible = false;
    this.cause = 'their wounds'; // what would be to blame for a death now
    this.character = null; // {name, look, trait, outfit, made}, set by the character screen
    this.off = null; // the shield on the arm
    this.back = null; // what is slung on the back, see gear.js
    this.joy = 0; // seconds of a good mood left
    this.sign = null; // see emotes.js
    this.setCharacter(null);
  }

  /** Puts on a look, clothes and trait. Everything the player draws or feels follows from this. */
  setCharacter(character, size = 1, look = character?.look ?? DEFAULT_LOOK) {
    this.character = character;
    this.size = size; // less than 1 for a young heir
    this.look = look; // with the grey hair of old age
    const outfit = character?.outfit ?? EMPTY_OUTFIT;
    this.art = composeSurvivor(look, { ...outfit, back: this.back, off: this.off }, size);
    this.effects = survivalEffects(outfit, [character?.trait, ...(character?.legacy ?? [])]);
  }

  /** Shows on the back what the bag holds. */
  equip(game) {
    const back = game.inventory ? backOf(game.inventory, game.crafting?.era) : null;
    const off = game.inventory ? shieldOf(game.inventory) : null;
    if (back === this.back && off === this.off) return;
    this.back = back;
    this.off = off;
    this.art = composeSurvivor(this.look, { ...(this.character?.outfit ?? EMPTY_OUTFIT), back, off }, this.size);
  }

  /** Something good happened. */
  cheer() {
    this.joy = 5;
    if (!this.moving && !this.wading && !this.dead) this.animator.act('celebrate');
  }

  /** Down on the ground, while someone else is chosen to lead or the day starts again. */
  lie(dt) {
    this.sign = null;
    this.animator.update(dt, { facing: this.facing, moving: false, pose: this.wading ? null : 'knocked' });
  }

  /** Adds a garment made while playing, and puts it on. */
  sew(id) {
    const c = this.character;
    this.setCharacter({ ...c, made: [...c.made, id], sewn: [...(c.sewn ?? []), id], outfit: { ...c.outfit, [GARMENTS[id].slot]: id } }, this.size, this.look);
  }

  /** Puts a garment on, or takes it off. */
  wear(id) {
    const c = this.character;
    const { slot } = GARMENTS[id];
    this.setCharacter({ ...c, outfit: { ...c.outfit, [slot]: c.outfit[slot] === id ? null : id } }, this.size, this.look);
  }

  get name() {
    return this.character?.name ?? 'Survivor';
  }

  get dead() {
    return this.health <= 0;
  }

  update(dt, dir, game) {
    const { world } = game;
    const len = Math.hypot(dir.x, dir.y);
    this.wading = !this.noclip && world.isWater(this.x, this.y);
    this.moving = len > 0.12;
    this.running = this.moving && !!dir.run && !this.tired && !this.wading;
    const [x, y] = [this.x, this.y];
    if (this.moving) {
      const speed = PLAYER_SPEED * this.effects.speed * (game.progress?.has('trails') ? 1.06 : 1) * (this.wading ? WADE_FACTOR : game.survival.footing) * (this.noclip ? 3 : 1) * (this.invincible ? 1 : gaitOf(this)) * (this.running ? RUN_FACTOR : this.tired ? 0.8 : 1) * Math.min(1, len) * dt;
      const dx = (dir.x / len) * speed;
      const dy = (dir.y / len) * speed;
      if (this.noclip) {
        this.x += dx;
        this.y += dy;
      } else world.move(this, dx, dy);
      // Prefer the side view, which has real walk art, unless the move is mostly vertical.
      if (Math.abs(dir.x) >= Math.abs(dir.y) * 0.8) this.facing = dir.x < 0 ? 'left' : 'right';
      else this.facing = dir.y < 0 ? 'back' : 'front';
    }
    this.animator.update(dt, {
      facing: this.facing, moving: this.moving, running: this.running, moved: Math.min(24, Math.hypot(this.x - x, this.y - y)),
      rate: this.tired ? 1.9 : this.warmth < 30 ? 1.5 : 1, // short of breath, or shivering
      work: game.survival.pose,
      pose: this.wading && this.moving && dir.run ? 'swim' : null,
    });
    this.equip(game);
    this.joy = Math.max(0, this.joy - dt);
    const { sign, face } = moodOf({ alert: game.survival.hunted, hurt: this.health < 30, hungry: this.hunger < 20, cold: this.warmth < 30, joy: this.joy > 0 });
    this.sign = sign;
    this.animator.mood = face;
    if (!this.invincible) {
      this.cause = this.warmth === 0 ? 'cold' : this.thirst === 0 ? 'thirst' : this.hunger === 0 ? 'hunger' : this.sick > 0 ? 'food poisoning' : this.cause;
      stepVitals(this, dt, {
        ...game.survival.surroundings(),
        running: this.running && !this.noclip,
        moving: this.moving,
        wading: this.wading,
        heat: game.survival.heat,
        chill: this.effects.chill,
        hard: DIFFICULTY[game.difficulty] ?? 1,
      });
    }
  }

  /** Where the flame of a held torch is. */
  get flame() {
    return flameOf(this);
  }

  /** Is something drawn in front that covers the body? list is the renderer's, back to front. */
  hiddenBy(list) {
    const me = { x0: this.x - 12, y0: this.y - 70, x1: this.x + 12, y1: this.y - 6 };
    return list.some((d) => d.box && !d.target?.person && d.footY > this.y && overlaps(d.box, me));
  }

  /** The point just in front of the player. */
  ahead(distance) {
    const [a, b] = { front: [0, 0.8], back: [0, -0.8], left: [-1, 0], right: [1, 0] }[this.facing];
    return { x: this.x + a * distance, y: this.y + b * distance };
  }

  /** held: the id of what is in the hand, or null. */
  draw(r, held, alpha = 1) {
    const by = this.dead || this.wading ? 0 : shiver(this.warmth, r.time);
    if (!by) return drawBody(r, this, held, alpha);
    this.x += by; // teeth chatter, whole px at a time
    drawBody(r, this, held, alpha);
    this.x -= by;
    return undefined;
  }
}
