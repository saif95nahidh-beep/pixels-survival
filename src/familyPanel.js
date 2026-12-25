// The Family panel: everyone in the settlement, what they need, their job, and what the
// player can say or give to them. The rules are in people.js.
import { typeOf } from './buildings.js';
import { EMPTY_OUTFIT, TRAITS } from './garments.js';
import { ITEMS } from './items.js';
import { ERAS, RECIPES } from './recipes.js';
import { JOBS, LIFE, fitsJob, isAdult, jobIcon, jobName, roman, stageOf, traitsOf } from './people.js';
import { emotePicture } from './emotes.js';
import { recipeName } from './crafting.js';
import { bestOf, handDown, levelName, skillOf } from './skills.js';
import { cleanLook, composeSurvivor } from './survivor.js';
import { sizeAt } from './villagers.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  if (tag === 'button') e.type = 'button';
  e.append(...kids);
  return e;
};
const REACH = 95;
const PAUSE = 0.2; // days between talks, and between gifts
const STAGES = { baby: 'Baby', child: 'Child', adult: 'Adult', elder: 'Elder' };
const LINES = {
  stranger: ['I have been alone since the last snow.', 'Your fire looks warm. Do you have food to spare?', 'It is good to hear another voice.'],
  child: ['I found a shiny stone today!', 'When I am big I will hunt wolves.', 'Can we have berries tonight?'],
  worker: ['The work goes well.', 'My hands are sore, but the stores fill up.', 'We should put more by for the cold.'],
  idle: ['I could make myself useful. What should I do?', 'It is quiet here. I like it.', 'Tell me again how you made the first fire.'],
  elder: ['I remember when there was only one fire here.', 'My bones tell me it will rain.', 'Look after the little ones.'],
  partner: ['I am glad I found you.', 'Come and sit by the fire with me.', 'We have built something good here.'],
};

/** A picture of someone's head and shoulders. sign: how they feel, see emotes.js. */
export function portrait(frame, sign = null) {
  const c = el('canvas', { width: 48, height: 44, className: 'face' });
  c.setAttribute('aria-hidden', 'true');
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const baby = frame.h < 30;
  g.drawImage(frame.img, frame.sx, frame.sy, frame.w, frame.h, Math.round(24 - frame.w / 2), baby ? 20 : -Math.round((frame.top ?? 0)), frame.w, frame.h);
  if (sign) g.drawImage(emotePicture(sign), 31, 0);
  return c;
}

export class FamilyPanel {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.chosen = null; // id
    this.said = '';
    $('family').addEventListener('click', () => this.toggle());
    $('familyClose').addEventListener('click', () => this.toggle(false));
  }

  get people() { return this.game.villagers.people; }

  /** The person who stands still because the player is talking to them. */
  get talkingTo() {
    return this.isOpen && this.near(this.person) ? this.chosen : null;
  }

  get person() { return this.people.byId(this.chosen); }

  near(p) {
    const { player } = this.game;
    return !!p && Math.hypot(p.x - player.x, p.y - player.y) < REACH;
  }

  toggle(open = !this.isOpen, person = null) {
    if (open) this.game.quests?.note('family');
    if (open) this.game.closePanels(this);
    this.isOpen = open;
    this.said = '';
    if (person) this.chosen = person.id;
    else if (open && !this.person) this.chosen = this.people.leadId;
    $('familyPanel').hidden = !open;
    $('family').setAttribute('aria-expanded', open);
    this.shown = '';
    if (open) this.refresh();
  }

  choose(id) {
    this.chosen = id;
    this.said = '';
    this.refresh();
  }

  /** Looks for changes a few times a second. */
  update(dt) {
    if (!this.isOpen) return;
    this.wait = (this.wait ?? 0) - dt;
    if (this.wait > 0) return;
    this.wait = 0.3;
    this.refresh();
  }

  /** What can be done with the chosen person now, like Survival.fireOptions(). */
  options(p, env) {
    const { game, people } = this;
    const { inventory, hud, survival } = game;
    const { lead } = people;
    const out = [];
    const near = this.near(p);
    const add = (id, icon, label, note, off, run, far = false) => out.push({ id, icon, label, note, off: off || (near || far ? '' : 'Walk closer'), run });
    const stage = stageOf(p);
    const now = game.clock.day + game.clock.hour / 24;
    const { name } = p.character;
    const waits = (k) => (now - (p[k] ?? -1) < PAUSE && now >= (p[k] ?? -1) ? 'Wait a little' : '');
    const warmer = (n) => {
      p.bond = Math.min(100, p.bond + n);
      survival.feedback.popup(p.x, p.y - 84, `+${n}`, { item: 'ui_heart', color: '#ff9a9a' });
    };
    if (stage === 'baby') {
      add('hold', 'ui_heart', `Hold ${name}`, 'Gives care and warmth', '', () => { people.hold(p); warmer(4); });
      return out;
    }
    const kind = !p.member ? 'stranger' : p.partner === lead.id ? 'partner' : stage === 'child' ? 'child' : stage === 'elder' ? 'elder' : p.job ? 'worker' : 'idle';
    add('talk', 'ui_stamina', 'Talk', 'You get to know each other', waits('talked'), () => {
      p.talked = now;
      this.said = LINES[kind][Math.floor(Math.random() * LINES[kind].length)];
      warmer(10);
    });
    const { held } = inventory;
    const gift = held && !ITEMS[held].places ? ITEMS[held].name.toLowerCase() : null;
    add('give', gift ? held : 'redberry', gift ? `Give ${gift}` : 'Give a gift', gift ? 'One of what you hold' : 'Hold something in your hotbar first', gift ? waits('given') : 'Hold something first', () => {
      p.given = now;
      inventory.take(held, 1);
      p.food = Math.min(100, p.food + (ITEMS[held].food ?? 0));
      this.said = 'For me? Thank you!';
      warmer(ITEMS[held].food >= 30 || !ITEMS[held].food ? 16 : 12);
    });
    if (p.stranded) {
      const meal = inventory.slots.filter((s) => s && ITEMS[s.item].food && !ITEMS[s.item].risky).sort((a, b) => ITEMS[b.item].food - ITEMS[a.item].food)[0]?.item;
      add('rescue', meal ?? 'cookedmeat', `Share a meal with ${name}`, meal ? `Your ${ITEMS[meal].name.toLowerCase()} will save them` : 'They have not eaten for days', meal ? '' : 'You carry nothing they can eat', () => {
        inventory.take(meal, 1);
        game.places.rescued(p);
        this.said = 'You saved my life. I will not forget this.';
        hud.toast(`${name} is saved, and would follow you home`, 4);
        warmer(15);
      });
      return out;
    }
    if (!p.member) {
      const full = !env.beds ? 'Build a shelter first' : people.members.length >= env.beds ? 'No free bed. Build another shelter' : !people.surplus(env, 1) ? 'Store more food at home first' : '';
      add('invite', 'leanto', 'Invite to settle', 'They walk to your home', full, () => {
        p.member = true;
        p.bond = Math.max(p.bond, 20);
        hud.toast(`${name} joins your settlement`, 3);
        this.said = 'I will come with you.';
      });
      return out;
    }
    if (isAdult(p) && !p.partner && !lead.partner && isAdult(lead) && !people.related(p, lead)) {
      add('marry', 'ui_heart', `Marry ${name}`, 'You found a family together', people.proposalBar(p), () => {
        people.marry(lead, p);
        hud.toast(`You and ${name} are married!`, 4);
        this.said = 'Yes. With all my heart.';
        warmer(20);
      });
    }
    if (p.partner === lead.id) {
      add('child', 'ui_female', 'Have a child', `The baby comes after ${LIFE.pregnancy} day`, people.familyBar(lead, p, env), () => {
        const c = people.expect(lead, p, env);
        hud.toast(`${c === lead ? 'You are' : `${name} is`} expecting a baby`, 4);
      });
    }
    return out;
  }

  refresh() {
    if (!this.isOpen) return;
    const { game, people } = this;
    if (!this.person || !(this.person.member || this.near(this.person))) this.chosen = people.leadId;
    const p = this.person;
    if (!p) return;
    const { env } = game.villagers;
    const mine = p.id === people.leadId;
    const everyone = [people.lead, ...people.members.filter((q) => q !== people.lead), ...(p.member ? [] : [p])];
    const options = mine ? [] : this.options(p, env);
    const eats = people.members.reduce((n, q) => n + (LIFE.hunger[stageOf(q)] ?? LIFE.hunger.adult), 0);
    const days = env.stock.food() / eats;
    const bar = people.arrivalBar(env);
    const facts = this.facts(p, env);
    const key = JSON.stringify([everyone.map((q) => [q.id, this.under(q), this.game.villagers.mood(q).sign, sizeAt(q.age), q.cries, q.starving]), p.id, facts, bestOf(p).map(([j, n]) => [j, Math.round(n)]), p.order, p.job === 'builder' && this.orders(env).map((o) => o.short), options.map((o) => [o.id, o.label, o.off]), p.job, this.said, days.toFixed(1), bar, people.generation, env.beds]);
    if (key === this.shown) return;
    this.shown = key;
    const focus = document.activeElement?.dataset?.key;

    $('familyTitle').textContent = `Generation ${roman(people.generation)}, ${ERAS[game.crafting.era].name}`;
    $('familyHead').textContent = `${people.members.length} ${people.members.length === 1 ? 'person' : 'people'}, ${env.beds} beds, food at home for ${days < 10 ? days.toFixed(1) : Math.floor(days)} days`;
    $('familyNew').textContent = bar ? `Newcomers: ${bar}.` : 'You have beds and food to spare. Someone will come soon.';
    $('familyList').replaceChildren(...everyone.map((q) => {
      const b = el('button', { className: 'kin' }, this.face(q), el('span', {}, el('b', { textContent: q.character.name }), el('small', { textContent: q.cries ? 'Crying' : q.starving ? 'Starving' : this.under(q) })));
      b.classList.toggle('needs', !!(q.cries || q.starving));
      b.setAttribute('aria-pressed', q === p);
      b.dataset.key = `kin-${q.id}`;
      b.addEventListener('click', () => this.choose(q.id));
      return b;
    }));

    const info = [
      el('div', { className: 'kinTop' }, this.face(p), el('div', {}, el('h3', { textContent: p.character.name }), el('small', { textContent: facts.about }))),
      el('div', { className: 'kinBars' }, ...facts.bars.map(([name, v, cls]) => {
        const bar1 = el('i', { className: `bar ${cls}` });
        bar1.style.setProperty('--v', `${v}%`);
        const row = el('span', {}, el('small', { textContent: name }), bar1);
        row.setAttribute('aria-label', `${name} ${v} of 100`);
        return row;
      })),
      this.skills(p),
      el('p', { textContent: this.said ? `“${this.said}”` : facts.note }),
    ];
    if (!mine && p.member && isAdult(p)) {
      const { era } = game.crafting;
      const jobs = [[null, { name: 'At home', icon: p.sex === 'female' ? 'role_female' : 'role_male', text: 'Looks after babies' }],
        ...Object.keys(JOBS).filter((id) => fitsJob(p, id, era)).map((id) => [id, { name: jobName(id, era), icon: jobIcon(id, era), text: JOBS[id].text }])];
      info.push(el('h4', { textContent: 'Role' }), el('div', { className: 'kinJobs' }, ...jobs.map(([id, j]) => {
        const b = el('button', { className: 'wood', title: j.text }, game.hud.icon(j.icon), el('span', { textContent: j.name }));
        b.setAttribute('aria-pressed', p.job === id);
        b.dataset.key = `job-${id}`;
        b.addEventListener('click', () => {
          people.assign(p, null, env.stock); // a builder puts back what was begun
          p.job = id;
          if (id) game.quests.note(`role:${id}`);
          p.cycle = 0;
          this.refresh();
        });
        return b;
      })));
    }
    if (!mine && p.member && p.job === 'builder') {
      info.push(el('h4', { textContent: 'Build next' }), el('p', { className: 'fine', textContent: 'Needs the materials in baskets and chests at home. The finished building goes into the stores.' }), el('div', { className: 'kinOrders' }, ...this.orders(env).map(({ r, short }) => {
        const needs = Object.entries(r.needs).map(([item, n]) => `${n} ${ITEMS[item].name.toLowerCase()}`).join(', ');
        const b = el('button', { className: `wood${short ? ' short' : ''}`, title: `${recipeName(r)}: ${needs}` }, game.hud.icon(r.makes), el('span', { textContent: recipeName(r) }));
        b.setAttribute('aria-pressed', p.order === r.id);
        b.setAttribute('aria-label', `${recipeName(r)}: ${needs}`);
        b.dataset.key = `order-${r.id}`;
        b.addEventListener('click', () => {
          people.assign(p, r.id, game.villagers.env.stock);
          this.said = '';
          if (p.order) game.hud.toast(`${recipeName(r)} needs ${needs}`, 3);
          this.refresh();
        });
        return b;
      })));
    }
    info.push(el('div', { className: 'kinActs' }, ...options.map((o) => {
        const b = el('button', { className: 'wood option-row', disabled: !!o.off }, game.hud.icon(o.icon), el('span', {}, el('b', { textContent: o.label }), el('small', { textContent: o.off || o.note })));
        b.dataset.key = `act-${o.id}`;
        b.addEventListener('click', () => {
          const again = this.options(p, game.villagers.env).find((q) => q.id === o.id);
          if (again && !again.off) again.run();
          this.refresh();
        });
        return b;
      })));
    $('familyInfo').replaceChildren(...info);
    if (focus) $('familyPanel').querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  }

  /** What a builder can be asked for, what the stores have enough for first: [{r, short}]. */
  orders({ stock }) {
    const { all } = stock;
    return RECIPES.filter((r) => ITEMS[r.makes]?.places && !r.at && r.era <= this.game.crafting.era)
      .map((r) => ({ r, short: Object.entries(r.needs).some(([item, n]) => (all[item] ?? 0) < n) }))
      .sort((a, b) => a.short - b.short || b.r.era - a.r.era);
  }

  /** The best things someone can do, as small labels with a bar. */
  skills(p) {
    const list = bestOf(p).filter(([job]) => JOBS[job]).slice(0, 4);
    return el('div', { className: 'kinSkills' }, ...list.map(([job, n]) => {
      const bar = el('i');
      bar.style.setProperty('--v', `${Math.round(n)}%`);
      const chip = el('span', { title: `${jobName(job, this.game.crafting.era)}, ${Math.round(n)} of 100${p.gift === job ? '. Runs in the family, learns it faster' : ''}` }, this.game.hud.icon(jobIcon(job, this.game.crafting.era)), el('b', { textContent: levelName(n) }), el('small', { textContent: JOBS[job].name }), bar);
      chip.classList.toggle('gift', p.gift === job);
      return chip;
    }));
  }

  /** The line under a name in the list. */
  under(p) {
    const stage = stageOf(p);
    if (p.id === this.people.leadId) return `You, ${Math.floor(p.age)}`;
    if (!p.member) return 'Stranger';
    if (stage === 'baby' || stage === 'child') return `${STAGES[stage]}, ${Math.floor(p.age)}`;
    const site = this.game.buildings?.siteOf(p.id);
    if (site) return `Builds: ${ITEMS[typeOf(site)].name.toLowerCase()}`;
    return p.job ? `${jobName(p.job, this.game.crafting.era)}, ${levelName(skillOf(p, p.job)).toLowerCase()}` : 'At home';
  }

  facts(p, env) {
    const { people } = this;
    const { player } = this.game;
    const stage = stageOf(p);
    const mine = p.id === people.leadId;
    const traits = traitsOf(p.character).map((t) => TRAITS[t].name).join(', ');
    const partner = people.byId(p.partner);
    const about = [`${mine ? 'You' : people.relation(p)}, ${STAGES[stage].toLowerCase()}, ${Math.floor(p.age)} years`, `Generation ${roman(p.gen ?? (p.parents.length ? 2 : 1))}`, traits && `Trait: ${traits}`].filter(Boolean).join('. ');
    const v = (n) => Math.round(n);
    const bars = mine ? [['Health', v(player.health), 'red'], ['Food', v(player.hunger), 'gold']]
      : stage === 'baby' ? [['Food', v(p.food), 'gold'], ['Care', v(p.care), 'red'], ['Warmth', v(p.warm), 'blue']]
        : [['Health', v(p.health), 'red'], ['Food', v(p.food), 'gold'], ['Energy', v(p.stamina ?? 100), 'blue'], ['Bond', v(p.bond), 'green']];
    const notes = [];
    if (p.due !== null) notes.push(`A baby comes in ${Math.max(1, Math.ceil(p.due * 24))} hours.`);
    if (partner) notes.push(`Married to ${mine || partner.id !== people.leadId ? partner.character.name : 'you'}.`);
    const kids = people.childrenOf(p).map((c) => c.character.name);
    if (kids.length) notes.push(`Children: ${kids.join(', ')}.`);
    if (stage === 'baby') notes.push('Needs food, care and warmth. An adult at home looks after babies, and a fire keeps them warm. A neglected baby does not grow.');
    else if (stage === 'child') notes.push(`Gathers twigs and berries by day${people.trade(p) ? `, and learns from the family to be a ${jobName(people.trade(p), this.game.crafting.era).toLowerCase()}` : ''}.`);
    else if (!mine && p.member && p.job) notes.push(`${people.workBar(p, env) || JOBS[p.job].text}.`);
    const home = p.member && this.game.homes?.homeOf(p);
    if (home) notes.push(`Lives in the ${ITEMS[home.type].name.toLowerCase()}.`);
    else if (p.member && !mine && env.beds) notes.push('Has no bed of their own, and wakes up tired.');
    if (p.starving) notes.push('Has nothing to eat. Put food in a basket at home, or lay it down by the shelter.');
    if (mine && people.members.length === 1) notes.push(people.strangers.length ? 'You are alone. Look for smoke: strangers camp nearby. Newcomers also find you once you have a shelter and food at home.' : 'You are alone. Newcomers find you once you have a shelter and food at home.');
    if (mine && p.age > LIFE.elder) notes.push('You are getting old. A child of 12 or older can take over one day.');
    return { about, bars, note: notes.join(' ') };
  }

  /** A picture of a character that is not in this game, such as one from another slot. */
  likeness(character) {
    return portrait(composeSurvivor(cleanLook(character.look), { ...EMPTY_OUTFIT, ...character.outfit }).front[0]);
  }

  face(p) {
    const { game } = this;
    const { sign, face } = game.villagers.mood(p);
    if (stageOf(p) === 'baby') return portrait(game.renderer.art[`cradle_${p.character.look.skin}`][0], sign);
    const art = p.id === this.people.leadId ? game.player.art : game.villagers.artOf(p);
    return portrait((art[`front~${face}`] ?? art.front)[0], sign);
  }
}

/** What an heir will be good at, with what the old leader hands down. */
function skilled(p, old) {
  const heir = { skills: { ...p.skills } };
  handDown(old, heir);
  const best = bestOf(heir).filter(([job]) => JOBS[job]).slice(0, 2);
  return best.length ? `Skills: ${best.map(([job, n]) => `${levelName(n).toLowerCase()} ${JOBS[job].name.toLowerCase()}`).join(', ')}` : '';
}

/** Shown when the leader dies and someone can take over. */
export class HeirPanel {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    $('heirGo').addEventListener('click', () => this.finish());
  }

  open(cause) {
    const { people } = this.game.villagers;
    this.game.closePanels();
    this.isOpen = true;
    this.heirs = people.heirs();
    this.chosen = this.heirs[0].person.id;
    const { character, age } = people.lead;
    $('heirTitle').textContent = `${character.name} has died`;
    $('heirText').textContent = `${character.name} lived to the age of ${Math.floor(age)} and died of ${cause}. Choose who leads the settlement now. They keep everything in the bag and the stores, and the traits handed down to them.`;
    $('heir').hidden = false;
    this.draw();
    $('heirList').querySelector('button')?.focus();
  }

  draw() {
    const { game } = this;
    const { people } = game.villagers;
    const mine = traitsOf(people.lead.character);
    $('heirList').replaceChildren(...this.heirs.map(({ person: p, relation, ok, why }) => {
      const own = traitsOf(p.character);
      const all = [...new Set([...own, ...mine])].map((t) => TRAITS[t].name).join(', ');
      const b = el('button', { className: 'kin heir', disabled: !ok }, game.familyPanel.face(p), el('span', {},
        el('b', { textContent: `${p.character.name}, ${Math.floor(p.age)}` }), el('small', { textContent: relation }),
        el('small', { textContent: ok ? skilled(p, people.lead) : '' }),
        el('small', { textContent: ok ? `Traits: ${all}` : why }), ...(ok && why ? [el('small', { textContent: why })] : [])));
      b.setAttribute('aria-pressed', p.id === this.chosen);
      b.addEventListener('click', () => {
        this.chosen = p.id;
        this.draw();
        $('heirList').querySelector('[aria-pressed=true]')?.focus();
      });
      return b;
    }));
    $('heirGo').textContent = `Continue as ${people.byId(this.chosen).character.name}`;
  }

  finish() {
    this.isOpen = false;
    $('heir').hidden = true;
    this.game.succeed(this.chosen);
  }
}
