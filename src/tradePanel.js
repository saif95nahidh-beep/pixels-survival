// The Trade menu: their goods on one side, what is in the bag on the other, and between them how
// the deal stands. The rules are in trade.js; this shows them and carries a deal out.
import { SPECIES } from './animals.js';
import { ITEMS, stampOf } from './items.js';
import { ERAS, RECIPES } from './recipes.js';
import { recipeName } from './crafting.js';
import { LOYAL, PETS } from './pets.js';
import { balanceOf, changeOf, fairOffer, isCoin, moneyOf, offerFor, payFrom, priceText, purse, valueOf, worth } from './trade.js';

const $ = (id) => document.getElementById(id);
const REACH = 130; // px one may walk away before the menu closes
const ANIMAL_ICON = { fowl: 'hen2', goat: 'goat2', sheep: 'ewe', pig: 'sow', cow: 'cow3', cat: 'cat_sit', owl: 'owl_sit', dog: 'dogsit' };
/** How many of a thing one tap offers. */
const stepOf = (item) => { const v = worth(item); return v < 1 ? 5 : v < 3 ? 2 : 1; };

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

export class TradePanel {
  constructor(game) {
    this.game = game;
    this.trader = null;
    $('tradeClose').addEventListener('click', () => this.close());
    $('tradeNo').addEventListener('click', () => (this.empty ? this.close() : this.clear()));
    $('tradeGo').addEventListener('click', () => this.deal());
    $('tradeFair').addEventListener('click', () => this.fair());
  }

  get isOpen() { return !!this.trader; }

  get empty() { return !Object.keys(this.give).length && !Object.keys(this.get).length; }

  get era() { return this.trader.era; }

  get terms() { return { liked: this.trader.liked, gain: (this.game.progress.has('coinage') ? 1.25 : 1) * (this.trader === this.game.trader && this.trader.post ? 1.1 : 1) }; }

  /** trader: the one who walked in, or the stall of a market. */
  open(trader) {
    this.game.closePanels(this);
    this.trader = trader;
    this.give = {};
    this.get = {};
    this.shown = '';
    this.mood = null;
    $('tradePanel').hidden = false;
    this.game.audio.play('click');
    this.update();
  }

  close() {
    this.trader = null;
    $('tradePanel').hidden = true;
  }

  clear() {
    this.give = {};
    this.get = {};
    this.draw();
  }

  update() {
    const { trader, game } = this;
    if (!trader) return;
    const { player, inventory } = game;
    if (player.dead || !trader.here || (trader.object && !game.world.placed.includes(trader.object)) || Math.hypot(trader.x - player.x, trader.y - player.y) > REACH) {
      this.close();
      return;
    }
    const key = `${stampOf(inventory.slots, 0)}|${trader.entries.map((e) => e.id + e.left).join()}`;
    if (key !== this.shown) this.draw();
  }

  /** The deal as it stands, with what else could be in the way. */
  get stand() {
    const { inventory, herd } = this.game;
    const entries = this.trader.entries;
    const now = balanceOf({ give: this.give, get: this.get, entries, era: this.era, have: moneyOf(this.era) === 'barter' ? 0 : purse(inventory), terms: this.terms });
    const beast = entries.find((e) => e.kind === 'animal' && this.get[e.id]);
    if (now.ok && beast) {
      const why = PETS[beast.item] ? herd.pets.list.length >= LOYAL.most && 'You have as many pets as you can look after' : !herd.penWithRoom(beast.item) && `The ${SPECIES[beast.item].name} needs a pen with room`;
      if (why) return { ...now, ok: false, text: why };
    }
    return now;
  }

  deal() {
    const { game, trader } = this;
    const now = this.stand;
    if (!now.ok) return;
    const { inventory, herd, crafting, survival, progress, player } = game;
    const change = now.pay ? payFrom(inventory, now.pay) : 0;
    if (change === null) return;
    const bought = Object.entries(this.get).map(([id, lots]) => [trader.entries.find((e) => e.id === id), lots]);
    for (const [item, n] of Object.entries(this.give)) inventory.take(item, n);
    for (const [item, n] of changeOf(now.back + change, this.era)) game.give(item, n);
    const got = [];
    for (const [e, lots] of bought) {
      if (e.kind === 'plan') {
        crafting.plans.add(e.plan);
        got.push(`the plan for a ${recipeName(RECIPES.find((r) => r.id === e.plan)).toLowerCase()}`);
      } else if (e.kind === 'animal') {
        const pen = PETS[e.item] ? null : herd.penWithRoom(e.item);
        herd.add(e.item, pen, { x: trader.x + 30, y: trader.y + 22 });
        got.push(`a ${SPECIES[e.item].name.replace('wild ', '')}`);
      } else {
        game.give(e.item, e.n * lots);
        got.push(`${e.n * lots} ${ITEMS[e.item].name.toLowerCase()}`);
        survival.above(`+${e.n * lots}`, { item: e.item });
        game.feel?.toBag(e.item, trader.x, trader.y - 30);
      }
      trader.sell(e.id, lots);
    }
    progress.deed('traded');
    if (!trader.object) progress.deed('bartered');
    game.quests.note('trade');
    game.audio.play(moneyOf(this.era) === 'barter' ? 'craft' : 'coins');
    trader.joy = 3;
    player.cheer?.();
    this.mood = got.length ? `Done: ${got.join(', ')}` : `Sold for ${priceText(now.back, this.era)}`;
    this.give = {};
    this.get = {};
    const frame = $('tradePanel');
    frame.classList.remove('done');
    void frame.offsetWidth; // restarts the animation
    frame.classList.add('done');
    this.draw();
  }

  fair() {
    const { inventory } = this.game;
    this.give = fairOffer({ give: this.give, get: this.get, entries: this.trader.entries, era: this.era, have: moneyOf(this.era) === 'barter' ? 0 : purse(inventory), terms: this.terms, slots: inventory.slots });
    this.mood = null;
    this.draw();
  }

  // --- Drawing ----------------------------------------------------------------------------

  nameOf(e) {
    return e.kind === 'plan' ? `Plan: ${recipeName(RECIPES.find((r) => r.id === e.plan)).toLowerCase()}` : e.kind === 'animal' ? SPECIES[e.item].name.replace('wild ', '').replace(/^./, (c) => c.toUpperCase()) : ITEMS[e.item].name;
  }

  iconOf(e) { return e.kind === 'animal' ? ANIMAL_ICON[e.item] : e.item; }

  cell(icon, n, price, { name, on, off, liked, plan, run }) {
    const b = el('button', { type: 'button', className: `slot${plan ? ' plan' : ''}${liked ? ' liked' : ''}`, disabled: !!off, title: name }, this.game.hud.icon(icon), el('span', { textContent: n }), el('em', { textContent: price }));
    if (on) b.append(el('u', { textContent: on }));
    b.setAttribute('aria-pressed', !!on);
    b.setAttribute('aria-label', `${name}, ${price}${on ? `, ${on} chosen` : ''}${liked ? ', wanted today' : ''}`);
    b.addEventListener('click', () => { run(); this.mood = null; this.game.audio.play('pick'); this.draw(); });
    return b;
  }

  draw() {
    const { game, trader } = this;
    if (!trader) return;
    const { inventory, hud } = game;
    const entries = trader.entries;
    this.shown = `${stampOf(inventory.slots, 0)}|${entries.map((e) => e.id + e.left).join()}`;
    // What was sold, eaten or thrown away meanwhile is no longer part of the deal.
    for (const [item, n] of Object.entries(this.give)) {
      const have = Math.min(n, inventory.count(item));
      if (have) this.give[item] = have;
      else delete this.give[item];
    }
    for (const [id, n] of Object.entries(this.get)) {
      const left = Math.min(n, entries.find((e) => e.id === id)?.left ?? 0);
      if (left) this.get[id] = left;
      else delete this.get[id];
    }
    const barter = moneyOf(this.era) === 'barter';
    const { terms, stand } = this;
    const price = (v) => `${Math.round(v * 10) / 10}`;
    const at = [$('tradeTheirs').scrollTop, $('tradeMine').scrollTop];

    $('tradeTitle').textContent = `Trade • ${trader.look.name}`;
    $('tradeTheirs').replaceChildren(...entries.map((e) => this.cell(this.iconOf(e), e.kind === 'plan' ? 'plan' : e.n > 1 ? e.n : '', price(e.price), {
      name: this.nameOf(e), on: this.get[e.id] && this.get[e.id] * e.n, off: (this.get[e.id] ?? 0) >= e.left, plan: e.kind === 'plan', run: () => { this.get[e.id] = (this.get[e.id] ?? 0) + 1; },
    })));
    const mine = [...new Set(inventory.slots.filter(Boolean).map((s) => s.item))].filter((i) => offerFor(i, terms) > 0)
      .sort((a, b) => terms.liked.includes(b) - terms.liked.includes(a));
    $('tradeMine').replaceChildren(...mine.map((item) => {
      const have = inventory.count(item);
      return this.cell(item, have, price(offerFor(item, terms)), {
        name: ITEMS[item].name, on: this.give[item], off: (this.give[item] ?? 0) >= have, liked: terms.liked.includes(item), run: () => { this.give[item] = Math.min(have, (this.give[item] ?? 0) + stepOf(item)); },
      });
    }));
    $('tradeTheirs').scrollTop = at[0];
    $('tradeMine').scrollTop = at[1];
    $('tradeNone').hidden = !!mine.length;

    const chip = (icon, n, name, less) => {
      const b = el('button', { type: 'button', className: 'bit', title: `One less: ${name}` }, hud.icon(icon), el('span', { textContent: `${n}` }));
      b.setAttribute('aria-label', `Take back ${name}`);
      b.addEventListener('click', () => { less(); this.draw(); });
      return b;
    };
    const less = (o, key, by) => () => { o[key] -= by; if (!(o[key] > 0)) delete o[key]; };
    $('tradeGet').replaceChildren(...Object.entries(this.get).map(([id, n]) => {
      const e = entries.find((q) => q.id === id);
      return chip(this.iconOf(e), e.n * n, this.nameOf(e), less(this.get, id, 1));
    }), ...(stand.back ? changeOf(stand.back, this.era).map(([c, n]) => el('span', { className: 'bit coin' }, hud.icon(c), el('span', { textContent: n }))) : []));
    $('tradeGive').replaceChildren(...Object.entries(this.give).map(([item, n]) => chip(item, n, ITEMS[item].name, less(this.give, item, stepOf(item)))),
      ...(stand.pay ? changeOf(stand.pay, this.era).map(([c, n]) => el('span', { className: 'bit coin' }, hud.icon(c), el('span', { textContent: n }))) : []));

    const share = stand.ask ? Math.min(1, (stand.bid + (stand.ok ? stand.pay : barter ? 0 : Math.min(stand.pay, purse(inventory)))) / stand.ask) : stand.bid ? 1 : 0;
    $('tradeScale').style.setProperty('--v', `${Math.round(share * 100)}%`);
    $('tradeScale').classList.toggle('even', stand.ok);
    const value = valueOf({ ...stand, pay: Math.min(stand.pay, barter ? 0 : purse(inventory)) });
    $('tradeValue').textContent = value.text;
    $('tradeValue').className = value.tone;
    $('tradeText').textContent = this.mood ?? stand.text;
    $('tradeText').className = this.mood || stand.ok ? 'good' : this.empty ? '' : 'bad';
    $('tradeGo').disabled = !stand.ok;
    $('tradeFair').disabled = !Object.keys(this.get).length || stand.ok;
    $('tradeNo').textContent = this.empty ? 'Close' : 'Cancel';
    $('tradePurse').hidden = barter;
    if (!barter) $('tradePurse').replaceChildren(...Object.keys(ITEMS).filter((i) => isCoin(i) && inventory.count(i)).map((i) => el('span', {}, hud.icon(i), `${inventory.count(i)}`)), ...(purse(inventory) ? [] : ['No coins']));
    $('tradeEra').textContent = `${ERAS[this.era].name}: ${{ barter: 'goods for goods', both: 'goods or bronze coins', coins: '1 gold is 10 silver, 1 silver is 10 copper' }[moneyOf(this.era)]}`;
  }
}
