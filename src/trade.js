// The market: what things are worth, and what the traders of each day buy and sell. No DOM.
import { ITEMS } from './items.js';
import { hash2 } from './noise.js';
import { RECIPES } from './recipes.js';

const RAW = {
  twig: 0.3, stone: 0.4, drygrass: 0.3, fiber: 0.4, clay: 0.6, flint: 0.8, bark: 0.6, firewood: 0.8, pyrite: 1.5, pelt: 2.5, bone: 1, copperore: 1.6, tinore: 2, ironore: 2, coal: 1,
  saltpeter: 2.5, redberry: 0.5, blueberry: 0.6, mushroom: 0.8, herb: 1.2, rawmeat: 1.6, wheat: 1, carrot: 1, cabbage: 1.4, pumpkin: 2.4, flax: 1, egg: 1.2, apple: 0.8, pear: 0.8, cherry: 0.7, hazelnut: 0.8, acorn: 0.3, honeycomb: 2.4, pinecone: 0.3, resin: 0.8, sandstone: 0.5, salt: 2.4, quartz: 3.5, cactusfruit: 0.7, dates: 1, cranberry: 0.6, feather: 0.6, antler: 1.8, tusk: 2.2, claw: 2.5, tallow: 1.2, fish: 1.4, milk: 1.6, wool: 2, silk: 14, spice: 9, seeds: 0.4,
};
const SELLS = 5; // offers a day
const BUYS = 7;
const values = {};

/** What one of an item is worth, in coins. */
export function worth(item) {
  if (item in values) return values[item];
  values[item] = 1; // in case something is made of itself
  const r = RECIPES.find((q) => q.makes === item);
  return (values[item] = RAW[item] ?? (r ? (Object.entries(r.needs).reduce((s, [i, n]) => s + worth(i) * n, 0) * 1.15 + r.time * 0.15) / r.amount : 1));
}

const goods = (era) => Object.keys(ITEMS).filter((id) => {
  if (id === 'coin' || ITEMS[id].places || id === 'torch' || id === 'burntmeat') return false;
  if (['silk', 'spice'].includes(id)) return true;
  const r = RECIPES.find((q) => q.makes === id);
  return !r || r.era <= era + 1;
});

const roll = (list, n, seed, day, salt) => list
  .map((id, i) => [hash2(seed + salt, day, i * 7 + 3), id]).sort((a, b) => a[0] - b[0]).slice(0, n).map(([, id]) => id);

/** What the traders of a day bring: [{item, n, price}] */
export function forSale(seed, day, era) {
  const list = roll(goods(era), SELLS - 1, seed, day, 900);
  list.unshift(day % 2 ? 'silk' : 'spice');
  return [...new Set(list)].map((item) => {
    const v = worth(item);
    const n = v < 1 ? 12 : v < 3 ? 6 : v < 10 ? 2 : 1;
    return { item, n, price: Math.max(1, Math.ceil(v * n * 1.35)) };
  });
}

/** What they pay for today, always with food and raw goods among it: [{item, n, price}] */
export function wanted(seed, day, era) {
  const all = goods(era);
  const plain = all.filter((id) => id in RAW && worth(id) < 5 && !['silk', 'spice', 'saltpeter'].includes(id));
  const made = all.filter((id) => !(id in RAW));
  return [...roll(plain, 4, seed, day, 901), ...roll(made, BUYS - 4, seed, day, 902)].map((item) => {
    const v = worth(item);
    const n = v < 1 ? 15 : v < 3 ? 8 : v < 10 ? 3 : 1;
    return { item, n, price: Math.max(1, Math.floor(v * n * 0.75)) };
  });
}

// --- Money ---------------------------------------------------------------------------------

/** What each coin is worth, the greatest first. */
export const COINS = { goldcoin: 100, silvercoin: 10, coin: 1, bronzecoin: 1 };
export const isCoin = (item) => Object.prototype.hasOwnProperty.call(COINS, item);

/** How people pay in an age: 'barter' without coins, 'both' with bronze tokens, 'coins' with copper, silver and gold. */
export const moneyOf = (era) => (era < 2 ? 'barter' : era === 2 ? 'both' : 'coins');

/** All the money in the bag, in copper coins. */
export const purse = (inventory) => Object.entries(COINS).reduce((sum, [item, v]) => sum + inventory.count(item) * v, 0);

/** An amount in as few coins as there can be: [[item, n], ...]. In the Bronze Age there is only bronze. */
export function changeOf(amount, era) {
  if (moneyOf(era) !== 'coins') return amount > 0 ? [['bronzecoin', amount]] : [];
  const out = [];
  for (const item of ['goldcoin', 'silvercoin', 'coin']) {
    const n = Math.floor(amount / COINS[item]);
    if (n) out.push([item, n]);
    amount -= n * COINS[item];
  }
  return out;
}

/** Pays from the bag, small coins first. Returns the change, or null when there is not enough. */
export function payFrom(inventory, amount) {
  if (purse(inventory) < amount) return null;
  let left = amount;
  for (const [item, v] of Object.entries(COINS).reverse()) {
    const n = Math.min(inventory.count(item), Math.ceil(left / v));
    if (n > 0) inventory.take(item, n);
    left -= n * v;
    if (left <= 0) break;
  }
  return -left;
}

/** "2 gold, 3 silver", for a price. */
export const priceText = (amount, era) => changeOf(amount, era).map(([item, n]) => `${n} ${{ goldcoin: 'gold', silvercoin: 'silver', coin: 'copper', bronzecoin: 'bronze' }[item]}`).join(', ') || '0';

// --- What a travelling trader brings -------------------------------------------------------

const BARTER = ['seeds', 'flint', 'flintknife', 'bonecharm', 'salt', 'herb', 'meattreat', 'featherlure', 'boneneedle', 'woodshovel', 'gourd', 'rope', 'pelt', 'axe', 'woodspear'];
/** What each age has to offer. rare: at most two of these at a time. */
const WARES = [
  { goods: BARTER, rare: ['pyrite', 'bonecharm', 'silk'] },
  { goods: [...BARTER, 'carrotseed', 'cabbageseed', 'pumpkinseed', 'flaxseed', 'stoneshovel', 'clay', 'wool'], rare: ['copperore', 'collar', 'petwhistle'] },
  { goods: ['tinore', 'copperore', 'salt', 'carrotseed', 'pumpkinseed', 'flaxseed', 'meattreat', 'leather', 'bronzehoe', 'bronzesickle', 'claypots', 'bucket', 'compost', 'collar', 'bronzeshovel', 'cloth'], rare: ['bronze', 'silk', 'spice', 'petwhistle', 'blueprint'] },
  { goods: ['ironore', 'coal', 'salt', 'bronze', 'compost', 'collar', 'nails', 'cloth', 'claypots', 'grainsack', 'bucket', 'scythe', 'ironhoe', 'pumpkinseed', 'watertrough'], rare: ['saltpeter', 'spikedcollar', 'silk', 'spice', 'quartz', 'ironshovel', 'blueprint'] },
  { goods: ['ironingot', 'coal', 'saltpeter', 'quartz', 'nails', 'cloth', 'spikedcollar', 'scythe', 'ironshovel', 'compost', 'leather', 'livestockshed', 'parchment', 'medkit'], rare: ['silk', 'spice', 'blueprint', 'recordbook', 'compass', 'spyglass'] },
];
/** Animals and what one costs, by the age they are first led along. */
const BEASTS = [['fowl', 14, 1], ['goat', 26, 1], ['cat', 22, 2], ['sheep', 30, 2], ['pig', 34, 3], ['cow', 48, 3], ['owl', 40, 4], ['dog', 60, 4]];
const MARGIN = 1.35; // what they add to their own goods
const CUT = 0.75; // of its worth, what they pay for yours
export const LIKED = 1.5; // times as much for what they came for

/** An amount that suits a price. */
const lot = (v) => (v < 1 ? 6 : v < 3 ? 4 : v < 10 ? 2 : 1);
const cost = (v) => Math.max(1, Math.round(v * MARGIN));

/**
 * The goods of one visit: [{id, kind: 'item' | 'plan' | 'animal', item, n, price, left}]. price is for n of them.
 * plans: recipes that could be taught. more: extra goods, at a trading post.
 */
export function stockFor(seed, visit, era, { plans = [], more = 0 } = {}) {
  const { goods: all, rare } = WARES[Math.min(WARES.length - 1, era)];
  const there = (list) => [...new Set(list)].filter((id) => ITEMS[id]);
  const items = [...new Set([...roll(there(all), 6 + more, seed, visit, 910), ...roll(there(rare), 2, seed, visit, 911)])];
  const out = items.map((item) => {
    const n = lot(worth(item));
    return { id: `i-${item}`, kind: 'item', item, n, price: cost(worth(item) * n), left: 1 + Math.floor(hash2(seed + 912, visit, item.length) * 3) };
  });
  const [beast] = era ? roll(BEASTS.filter(([, , from]) => from <= era).map(([kind]) => kind), 1, seed, visit, 913) : [];
  if (beast) out.push({ id: `a-${beast}`, kind: 'animal', item: beast, n: 1, price: BEASTS.find(([kind]) => kind === beast)[1], left: 1 });
  for (const id of roll(plans.map((r) => r.id), 1 + (more ? 1 : 0), seed, visit, 914)) {
    const r = plans.find((q) => q.id === id);
    out.push({ id: `p-${id}`, kind: 'plan', item: r.makes, plan: id, n: 1, price: 14 + r.era * 16, left: 1 });
  }
  return out;
}

/** What they are glad to get on this visit. */
export function likedOn(seed, visit, era) {
  const raw = Object.keys(RAW).filter((id) => ITEMS[id] && worth(id) >= 0.5 && worth(id) < 5 && (within(id) ?? 0) <= era);
  return roll(raw, 4, seed, visit, 915);
}
const within = (item) => RECIPES.find((q) => q.makes === item)?.era;

/** What a trader gives for one of a thing: 0 for what nobody wants. */
export function offerFor(item, { liked = [], gain = 1 } = {}) {
  if (isCoin(item) || !ITEMS[item] || ['torch', 'burntmeat', 'rot'].includes(item)) return 0;
  return worth(item) * CUT * gain * (liked.includes(item) ? LIKED : 1);
}

/**
 * How a deal stands. give: {item: n}, get: {id: lots}, entries: the goods, have: money in the bag.
 * Returns {ask, bid, pay, back, ok, text}: pay is money on top, back what one gets out in money.
 */
export function balanceOf({ give, get, entries, era, have, terms }) {
  const ask = Object.entries(get).reduce((sum, [id, n]) => sum + (entries.find((e) => e.id === id)?.price ?? 0) * n, 0);
  const bid = Object.entries(give).reduce((sum, [item, n]) => sum + offerFor(item, terms) * n, 0);
  const open = Object.keys(give).length + Object.keys(get).length > 0;
  const money = moneyOf(era) !== 'barter';
  const gap = ask - bid;
  if (!open) return { ask, bid, pay: 0, back: 0, ok: false, text: money ? 'Tap goods on either side' : 'Tap what you want, then what you give for it' };
  if (!money) {
    if (!Object.keys(get).length) return { ask, bid, pay: 0, back: 0, ok: false, text: 'Now choose what you want for it' };
    const ok = gap <= 0.05;
    return { ask, bid, pay: 0, back: 0, ok, text: ok ? (bid > ask * 1.25 ? 'You give more than it is worth' : 'A fair swap') : `Offer ${Math.round((1 - bid / ask) * 100)}% more` };
  }
  const pay = Math.max(0, Math.ceil(gap - 0.05));
  const back = Math.max(0, Math.floor(-gap + 0.05));
  const ok = pay <= have && (Object.keys(get).length > 0 || back > 0);
  return { ask, bid, pay, back, ok, text: pay > have ? `You are ${priceText(pay - have, era)} short` : pay ? `You pay ${priceText(pay, era)}` : back ? `You get ${priceText(back, era)}` : ok ? 'An even deal' : 'That is worth too little' };
}

/** How the two sides compare, in a few words: {text, tone: 'even' | 'under' | 'over' | ''}. */
export function valueOf({ ask, bid, pay = 0, back = 0 }) {
  if (!ask && !bid) return { text: 'Barter Value: -', tone: '' };
  if (!ask) return { text: back ? 'Sale' : 'Barter Value: 0%', tone: '' };
  const share = Math.round(((bid + pay - back) / ask) * 100);
  if (share >= 97 && share <= 112) return { text: 'Barter Value: EQUAL', tone: 'even' };
  return share < 97 ? { text: `Barter Value: ${share}%`, tone: 'under' } : { text: `Barter Value: ${share}%, more than fair`, tone: 'over' };
}

/** Fills up an offer from the bag until it covers what is asked: the cheapest and most plentiful things first. Returns the new give. */
export function fairOffer({ give, get, entries, era, have, terms, slots, keep = [] }) {
  const out = { ...give };
  const count = (item) => slots.reduce((sum, s) => sum + (s?.item === item ? s.n : 0), 0);
  const stand = () => balanceOf({ give: out, get, entries, era, have: Math.min(have, moneyOf(era) === 'barter' ? 0 : have), terms });
  const things = [...new Set(slots.filter(Boolean).map((s) => s.item))]
    .filter((i) => offerFor(i, terms) > 0 && !keep.includes(i) && !ITEMS[i].tool && !ITEMS[i].uses && !ITEMS[i].holds)
    .sort((a, b) => (terms.liked?.includes(b) ?? 0) - (terms.liked?.includes(a) ?? 0) || count(b) - count(a));
  if (moneyOf(era) !== 'barter' && stand().pay <= have) return out;
  for (const item of things) {
    const v = offerFor(item, terms);
    const { ask, bid } = stand();
    if (bid >= ask) break;
    const n = Math.min(count(item) - (out[item] ?? 0), Math.ceil((ask - bid) / v - 1e-6));
    if (n > 0) out[item] = (out[item] ?? 0) + n;
  }
  return out;
}
