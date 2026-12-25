// What a people must have before the next age can begin: things they know how to do, a blueprint and
// the materials. The step itself is the recipe that `unlocks` the age, see recipes.js. No DOM.
import { wetChannels } from './irrigation.js';
import { hash2 } from './noise.js';
import { OBJECTS } from './objects.js';
import { PALETTE } from './palette.js';
import { isPool } from './pits.js';
import { skillOf } from './skills.js';
import { ITEMS } from './items.js';
import { ERAS, RECIPES } from './recipes.js';
import { recipeName } from './crafting.js';

/** Seconds between two blows of a hammer. */
export const STROKE = 0.9;

/** Index: the age it leads to. any: one of these was made, built or is carried; deed: see Progress.deed(). */
const SKILLS = [
  [],
  [
    { id: 'fire', icon: 'campfire_big', text: 'Light a campfire', deed: 'fire' },
    { id: 'axe', icon: 'axe', text: 'Make a stone axe', any: ['axe', 'boundaxe'] },
    { id: 'roof', icon: 'leanto', text: 'Build a lean-to hut', any: ['leanto', 'hut'] },
  ],
  [
    { id: 'clay', icon: 'brick', text: 'Bake clay into brick', any: ['brick'] },
    { id: 'hide', icon: 'leather', text: 'Tan leather', any: ['leather'] },
    { id: 'store', icon: 'basket', text: 'Build a basket or a pit cache', any: ['basket', 'pitcache', 'chest', 'amphorarack'] },
  ],
  [
    { id: 'metal', icon: 'bronze', text: 'Smelt bronze', any: ['bronze'] },
    { id: 'tool', icon: 'bronzeaxe', text: 'Make a tool or weapon of bronze', any: ['bronzeaxe', 'bronzepickaxe', 'bronzehoe', 'bronzesickle', 'bronzeshovel', 'bronzespear', 'bronzesword', 'bronzeknife'] },
    { id: 'hall', icon: 'longhouse', text: 'Build a longhouse, a chest or amphorae', any: ['longhouse', 'chest', 'amphorarack'] },
  ],
  [
    { id: 'iron', icon: 'ironaxe', text: 'Make a tool or weapon of iron', any: ['ironaxe', 'ironpickaxe', 'ironshovel', 'ironspear', 'shortsword', 'broadsword', 'sickle', 'scythe', 'hammer', 'crossbow'] },
    { id: 'guard', icon: 'sentrytower', text: 'Build a palisade or a sentry tower', any: ['palisade', 'palisadegate', 'sentrytower', 'stonewall', 'sandwall'] },
    { id: 'trade', icon: 'raisedgranary', text: 'Build a granary, a crate or an anvil', any: ['granary', 'ironcrate', 'anvil', 'grindstone'] },
  ],
  [
    { id: 'steel', icon: 'steel', text: 'Harden iron into steel', any: ['steel'] },
    { id: 'keep', icon: 'keep', text: 'Build a keep, a castle or a tower', any: ['keep', 'castle', 'tower', 'watchtower', 'gatehouse'] },
    { id: 'plenty', icon: 'bakery', text: 'Build a bakery, a barn or a vault', any: ['bakery', 'bakeoven', 'barn', 'stonevault'] },
  ],
];

const LIT_BY_WORK = new Set(['kiln', 'forge']);
const TONGUES = [[5, 7, 8, 7, 6, 5, 4, 3, 2, 1], [6, 8, 8, 6, 6, 4, 3, 2, 2, 1, 1], [5, 8, 7, 7, 5, 5, 3, 2, 1], [6, 7, 8, 7, 5, 4, 4, 3, 1, 1]]; // half-rows of a flame, from below

/** A small flame in four pictures, in rows of two px. */
function flame(r, x, y, time) {
  const n = Math.floor(time * 9 + Math.abs(x)) % 4;
  const lean = Math.sin(time * 5 + x);
  TONGUES[n].forEach((w, i) => {
    const at = Math.round(x + lean * i * 0.25);
    const top = Math.round(y - i * 2);
    r.rect(at - w, top, w * 2, 2, PALETTE.fireEdge);
    if (w > 2) r.rect(at - w + 2, top, w * 2 - 4, 2, PALETTE.fireMid);
    if (w > 4 && i < 6) r.rect(at - w + 4, top, w * 2 - 8, 2, PALETTE.fireCore);
  });
}

export class Civilization {
  constructor(game) { this.game = game; }

  // --- Who builds ---------------------------------------------------------------------------

  /** Everyone who can build, but the player: [{p, busy}], those with the Builder role first. busy: the site they are at. */
  getAvailableBuilders() {
    const { buildings, villagers: { people } } = this.game;
    return people.members.filter((p) => p.id !== people.leadId && buildings.able(p))
      .sort((a, b) => (b.job === 'builder') - (a.job === 'builder') || skillOf(b, 'builder') - skillOf(a, 'builder'))
      .map((p) => ({ p, busy: buildings.siteOf(p.id) }));
  }

  /** Sends someone to a site. They keep their role and go back to it when the building stands. */
  assignVillagerToBuild(npcId, buildingId) { return this.game.buildings.addBuilder(buildingId, npcId); }

  unassignVillager(npcId) { this.game.buildings.unassign(npcId); }

  /** What someone is busy with: 'BUILDING' while they are assigned to a site, else 'IDLE' or 'WORKING'. */
  taskOf(p) { return this.game.buildings.siteOf(p.id) ? 'BUILDING' : p.job ? 'WORKING' : 'IDLE'; }

  /** Each frame: sites and upgrades go on, and the player's own hammer swings. */
  updateCivilization(dt) {
    const { buildings, player, villagers } = this.game;
    const mine = buildings.siteOf(villagers.people.leadId);
    this.hammering = mine && buildings.onSite(mine, villagers.people.lead) ? mine : null;
    if (this.hammering) {
      player.facing = mine.x < player.x ? 'left' : 'right';
      this.stroke = (this.stroke ?? 0) + dt;
      if (this.stroke >= STROKE) {
        this.stroke = 0;
        this.blow(mine, player);
      }
    } else this.stroke = 0;
    buildings.update(dt);
  }

  /** One blow of a hammer: chips and dust where it lands. */
  blow(site, body) {
    const { survival, audio } = this.game;
    const side = site.x < body.x ? -1 : 1;
    const [x, y] = [body.x + side * 20, body.y - 14];
    survival.burst(x, y, Math.random() < 0.5 ? '#c89a5a' : '#8a5a30', 4);
    survival.feedback.dust(x, body.y - 2, side, 1);
    audio?.play('hammer', body, 0.5);
  }

  // --- What shines in a village -------------------------------------------------------------

  /** Does someone who walks home in the dark carry a light? About one in three does, and holds it a while after a stop. */
  lightsWay(p, b) {
    if (this.game.clock.night < 0.55 || b.asleep || hash2(94, String(p.id).length, [...String(p.id)].reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, 7)) < 0.65) return false;
    if (b.walking) b.lampUntil = this.game.clock.day * 24 + this.game.clock.hour + 0.35;
    return (b.lampUntil ?? 0) > this.game.clock.day * 24 + this.game.clock.hour;
  }

  /** How strongly something that was built shines, 0..1. A downpour puts out what burns in the open, and a hearth at work burns higher. */
  shine(o) {
    if (o.type === 'standtorch') return this.game.survival.stormAt(o) ? 0 : 1;
    return OBJECTS[o.type].station && LIT_BY_WORK.has(OBJECTS[o.type].glow) && !o.jobs?.some((j) => j.left > 0) ? 0.72 : 1;
  }

  /** Water that was led or dug, in view: where firelight is mirrored. */
  *waters(view) {
    const { world, survival } = this.game;
    if (survival.seasons.frost > 0.6) return; // ice
    const seen = (o) => o.x > view.x0 && o.x < view.x1 && o.y > view.y0 && o.y < view.y1;
    for (const o of wetChannels(world)) if (seen(o)) yield { x: o.x, y: o.y + 1, w: 8, h: 4 };
    for (const t of world.pits?.tiles.values() ?? []) if (isPool(t) && seen(t)) yield { x: t.x, y: t.y + 2, w: 16, h: 9 };
  }

  attach(renderer) {
    renderer.shine = (o) => this.shine(o);
    renderer.waters = (view) => [...this.waters(view)];
    renderer.sparks = (view) => {
      const out = [];
      for (const o of this.game.world.placed) {
        if (o.x < view.x0 || o.x > view.x1 || o.y < view.y0 || o.y > view.y1 + 60) continue;
        if (o.type === 'standtorch' ? this.shine(o) > 0 : o.jobs && this.shine(o) === 1 && LIT_BY_WORK.has(OBJECTS[o.type].glow)) out.push({ x: o.x, y: o.y - (o.type === 'standtorch' ? 46 : 58), n: o.type === 'standtorch' ? 5 : 9 });
      }
      return out;
    };
    renderer.addSource((view, add) => {
      for (const o of this.game.world.placed) {
        if (o.type !== 'standtorch' || o.x < view.x0 - 20 || o.x > view.x1 + 20 || o.y < view.y0 || o.y > view.y1 + 70 || !this.shine(o)) continue;
        add({ footY: o.y + 0.5, x: o.x, alpha: 1, box: { x0: o.x - 8, y0: o.y - 66, x1: o.x + 8, y1: o.y }, draw: (r) => flame(r, o.x, o.y - 40, r.time) });
      }
    });
  }

  /** Is this known here? */
  met({ any, deed }) {
    const { progress, world, inventory } = this.game;
    if (deed) return !!progress?.deeds.has(deed);
    return any.some((id) => progress?.made.has(id) || inventory.count(id) > 0) || !!world.placed?.some((o) => any.includes(o.type));
  }

  /** The skills an age asks for: [{id, icon, text, done}] */
  skillsFor(era) { return (SKILLS[era] ?? []).map((s) => ({ ...s, done: this.met(s) })); }

  /** The first skill that is missing for a recipe that begins an age, in words, or ''. */
  bar(recipe) {
    const { era } = this.game.crafting;
    if (!((recipe.unlocks ?? 0) > era)) return '';
    const skill = (SKILLS[recipe.unlocks] ?? []).find((s) => !this.met(s));
    return skill ? `First: ${skill.text.replace(/^./, (c) => c.toLowerCase())}` : '';
  }

  /**
   * The way into the age after this one, or null in the last:
   * {era, name, recipe, skills, blueprint, materials, ready}. blueprint and materials: [{item, name, have, need, done}]
   */
  get way() {
    const { crafting } = this.game;
    const era = crafting.era + 1;
    const recipe = RECIPES.find((r) => r.unlocks === era);
    if (!recipe) return null;
    const shelves = crafting.shelves();
    const rows = Object.entries(recipe.needs).map(([item, need]) => {
      const have = crafting.have(item, shelves);
      return { item, name: ITEMS[item].name, have, need, done: have >= need };
    });
    const skills = this.skillsFor(era);
    return {
      era, name: ERAS[era].name, recipe, title: recipeName(recipe), skills,
      blueprint: rows.filter((r) => r.item === 'blueprint'), materials: rows.filter((r) => r.item !== 'blueprint'),
      ready: skills.every((s) => s.done) && rows.every((r) => r.done),
    };
  }
}
