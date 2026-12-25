// What can be done at a building: craft, rest, store, pick, take down.
import { SPECIES, isThreat } from './animals.js';
import { CROPS, bestIn, growth, harvest, isWet, ripe, seedFor, sow } from './farm.js';
import { isHome } from './herd.js';
import { paddockOf } from './paddock.js';
import { isWorkedOn, keepsOf, restOf, typeOf } from './buildings.js';
import { plazaOptions } from './plaza.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { PLACES, batchTime, batchesAt, haltOf, layIn, readyAt, takeOut, verbOf } from './production.js';
import { RECIPES, STATIONS } from './recipes.js';
import { shared, storeText } from './storage.js';
import { recipeName } from './crafting.js';
import { VOYAGE } from './vehicles.js';

export const REST_HOURS = 4;

/** The options for the panel, in the same shape as Survival.fireOptions(). */
export function structureOptions(game, o) {
  const { player, survival, world, bag, craftPanel, inventory, hud } = game;
  const def = OBJECTS[o.type];
  const out = [];
  const add = (id, icon, label, note, off, run) => out.push({ id, icon, label, note, off: off || '', run });
  if (def.building) { // not finished yet
    add('down', typeOf(o), 'Take the site down', 'Back into your bag', '', () => {
      if (inventory.add(typeOf(o), 1)) return void hud.toast('Your bag is full');
      world.remove(o);
    });
    return out;
  }
  OWN[o.type]?.(game, o, add);
  if (STATIONS[def.station] && RECIPES.some((r) => r.at === def.station || def.also?.includes(r.at))) add('craft', 'ui_craft', 'Craft here', 'Shows what this is for', '', () => craftPanel.toggle(true, [def.station, ...(def.also ?? [])]));
  if (def.station) batches(game, o, add);
  if (def.store) {
    const used = o.slots.filter(Boolean).length;
    add('store', o.type, 'Open it', `${used} of ${o.slots.length} places used${storeText(o.type, keepsOf(world, o)) ? `, ${storeText(o.type, keepsOf(world, o))}` : ''}`, '', () => bag.toggle(true, o));
    if (o.type !== 'feedtrough') add('share', 'ui_people', shared(o) ? 'Everyone may use it' : 'Locked for others', shared(o) ? 'Tap to keep the settlement out' : 'Tap to let the settlement put in and take out', '', () => { o.shared = !shared(o); });
  }
  if (def.rest) {
    const wolf = survival.animals.list.find((a) => isThreat(a) && Math.hypot(a.x - player.x, a.y - player.y) < 420);
    add('rest', 'ui_night', `Rest ${REST_HOURS} hours`, 'You recover, but get hungry', wolf ? `Not with a ${SPECIES[wolf.kind].name} nearby` : player.hunger < 15 ? 'Too hungry to sleep' : '', () => rest(game, { rest: restOf(o) }));
  }
  if (def.grows) {
    const left = Math.ceil(o.wait);
    add('pick', def.grows.item, `Pick ${ITEMS[def.grows.item].name.toLowerCase()}`, `${def.grows.n} are ripe`, left > 0 ? `Ripe in ${left}s` : '', () => {
      if (inventory.add(def.grows.item, def.grows.n * (game.progress?.has('hydroponics') ? 2 : 1))) hud.toast('Not all of them fit in your bag');
      o.wait = def.grows.seconds;
    });
  }
  if (def.fixed) return out;
  if (isWorkedOn(o)) {
    add('stop', 'ui_craft', 'Stop the upgrade', 'You get the materials back', '', () => game.buildings.cancelUpgrade(o));
    return out;
  }
  add('down', o.type, 'Take down', o.level > 1 && o.level > (game.buildings ? game.buildings.firstLevel(o.type) : 1) ? 'Back into your bag, but its upgrades are lost' : 'Back into your bag', o.slots?.some(Boolean) || o.jobs || o.held ? 'Empty it first' : o.away > 0 ? 'The ship is at sea' : '', () => {
    if (inventory.add(o.type, 1)) {
      hud.toast('Your bag is full');
      return;
    }
    if (isHome(o)) game.herd.release(o);
    world.remove(o);
  });
  return out;
}

/** Work left here to get done by itself: what is ready, what goes on, and what could be laid in. */
function batches(game, o, add) {
  const { crafting, survival, world, inventory, hud, progress } = game;
  const [ready] = readyAt(o);
  if (ready) {
    const recipe = batchesAt(o, 99).find((r) => r.id === ready.id);
    const n = readyAt(o).length;
    if (recipe) add('fetch', recipe.makes, `Take ${recipe.amount} ${recipeName(recipe).toLowerCase()}`, n > 1 ? `${n} batches are ready` : 'It is ready', '', () => {
      if (inventory.add(recipe.makes, recipe.amount + (progress?.has('metallurgy') && ['smelter', 'blastfurnace'].includes(recipe.at) ? 1 : 0))) hud.toast('Not all of it fitted in your bag');
      takeOut(o);
      progress?.crafted(recipe);
      game.practise?.(recipe.cat === 'resources' ? 'blacksmith' : 'forager', 2);
    });
  }
  const going = (o.jobs ?? []).filter((j) => j.left > 0);
  const halt = going.length ? haltOf(world, o, survival.rainOn(o)) : '';
  going.forEach((j, i) => {
    const recipe = batchesAt(o, 99).find((r) => r.id === j.id);
    if (recipe) add(`going-${i}`, recipe.makes, `${verbOf(o)}: ${recipeName(recipe).toLowerCase()}`, '', i ? 'Comes next' : halt || `${Math.ceil(j.left)}s left. You need not stay`, () => {});
  });
  if ((o.jobs?.length ?? 0) >= PLACES) return;
  const shelves = crafting.shelves();
  for (const r of batchesAt(o, crafting.era)) {
    const parts = Object.entries(r.needs);
    if (!parts.every(([item, n]) => crafting.have(item, shelves) >= n)) continue;
    add(`leave-${r.id}`, r.makes, `Leave work: ${recipeName(r).toLowerCase()}`, `Uses ${parts.map(([item, n]) => `${n} ${ITEMS[item].name.toLowerCase()}`).join(', ')}. Ready in ${batchTime(r)}s`, '', () => {
      if (layIn(o, r)) crafting.spend(r.needs, shelves);
    });
  }
}

/** Water and compost for a farm plot, from what is in the bag. */
function care({ inventory }, o, add) {
  const can = inventory.slots.find((s) => s?.water >= 3);
  if (!isWet(o) && inventory.slots.some((s) => ITEMS[s?.item]?.holds)) add('water', can?.item ?? 'gourd', 'Water it', 'Uses water for 3 tiles', can ? '' : 'Your vessel is empty', () => {
    can.water -= 3;
    o.wet = 1;
  });
  const dung = ['manure', 'compost'].find((i) => inventory.count(i));
  if (!(o.fed > 0) && dung) add('feed', dung, `Spread ${ITEMS[dung].name.toLowerCase()}`, 'Grows a third faster and gives two more', '', () => {
    if (inventory.take(dung, 1)) o.fed = 1;
  });
}

/** A gate: what lives in the paddock behind it. */
function paddockOptions(game, o, add) {
  const { herd, world } = game;
  const gate = herd.gateOf(o);
  if (paddockOf(world, gate) || isHome(gate)) herd.options(gate, add);
  else add('open', 'fence', 'No paddock yet', '', 'Close a ring of fences round some grass, with this gate in it, and animals can live inside', () => {});
}

/** What only one kind of building offers. */
const OWN = {
  farmplot(game, o, add) {
    const { inventory, world, survival, progress, player } = game;
    if (ripe(o)) {
      add('harvest', o.crop, `Harvest the ${CROPS[o.crop].name}`, 'It is ripe', '', () => {
        const more = (progress?.has('selection') ? 2 : 0) + (['bronzesickle', 'sickle'].some((i) => inventory.count(i)) || inventory.count('scythe') ? 2 : 0) + (player.effects?.forage ?? 0);
        for (const [item, n] of harvest(o, more)) game.give(item, n);
        game.practise?.('farmer', 5);
        progress?.deed('harvest');
      });
      return;
    }
    if (o.crop) {
      const left = ((1 - o.grown) * CROPS[o.crop].seconds) / growth(world, o, { rain: survival.weather?.rain ?? 0, season: survival.seasons?.index ?? undefined, known: (id) => progress?.has(id) });
      add('grow', o.crop, `The ${CROPS[o.crop].name} ${/s$/.test(CROPS[o.crop].name) ? 'are' : 'is'} growing`, '', `Ripe in ${Math.ceil(left)}s. ${isWet(o) ? 'The soil is moist' : 'Water helps'}`, () => {});
      care(game, o, add);
      return;
    }
    for (const [id, c] of Object.entries(CROPS)) {
      const seed = seedFor(id, (i) => inventory.count(i));
      add(`sow-${id}`, c.gives[0][0], `Sow ${c.name}`, `Best in ${bestIn(id)}. You have ${seed ? inventory.count(seed) : 0} seeds`, seed ? '' : `Needs ${ITEMS[c.seeds[0]].name.toLowerCase()}`, () => {
        if (inventory.take(seed, 1)) sow(o, id);
      });
    }
    care(game, o, add);
  },
  pen: (game, o, add) => game.herd.options(o, add),
  henhouse: (game, o, add) => game.herd.options(o, add),
  fencegate: paddockOptions,
  palisadegate: paddockOptions,
  watertrough(game, o, add) {
    const { inventory } = game;
    const can = inventory.slots.find((s) => s?.water > 0);
    add('fill', can?.item ?? 'gourd', 'Fill it with water', `${Math.round((o.level ?? 0) * 100)}% full. Animals within reach drink from it`, (o.level ?? 0) > 0.95 ? 'It is full' : can ? '' : 'Needs water in a gourd or a bucket. Rain fills it too', () => {
      const n = Math.min(can.water, Math.ceil((1 - (o.level ?? 0)) * 10));
      can.water -= n;
      o.level = Math.min(1, (o.level ?? 0) + n / 10);
      game.audio?.play('step_water', o);
    });
  },
  grindstone(game, o, add) {
    const { inventory, hud } = game;
    const worn = inventory.slots.filter((s) => s?.used > 0 && ITEMS[s.item].uses).sort((a, b) => b.used / ITEMS[b.item].uses - a.used / ITEMS[a.item].uses).slice(0, 5);
    if (!worn.length) add('sharp', 'grindstone', 'Everything is sharp', '', 'Bring a worn tool or weapon in your bag', () => {});
    worn.forEach((s, i) => {
      const { name, uses } = ITEMS[s.item];
      const left = Math.max(1, Math.round((1 - s.used / uses) * 100));
      add(`sharpen-${i}`, s.item, `Sharpen the ${name.toLowerCase()}`, `${left}% left. Uses 1 river stone`, inventory.count('stone') ? '' : 'Needs a river stone', () => {
        if (!inventory.slots.includes(s) || !inventory.take('stone', 1)) return;
        delete s.used;
        game.audio?.play('clink', o);
        hud.toast(`The ${name.toLowerCase()} is as good as new`);
      });
    });
  },
  snare: (game, o, add) => game.traps.options(o, add),
  deadfall: (game, o, add) => game.traps.options(o, add),
  ruinstone: (game, o, add) => game.places.options(o, add),
  market: (game, o, add) => add('trade', 'ui_trade', 'Trade', 'What the stall buys and sells today', '', () => game.tradePanel.open(game.trader.stall(o))),
  plaza: (game, o, add) => plazaOptions(game, o, add),
  caravanstop: (game, o, add) => OWN.tradingpost(game, o, add, false),
  tradingpost(game, o, add, guild = true) {
    const { trader } = game;
    if (trader.here) add('trade', 'ui_trade', `Trade with the ${trader.look.name.toLowerCase()}`, 'They wait right here', '', () => game.tradePanel.open(trader));
    if (guild && game.crafting.era >= 3) add('counter', 'scales', 'Trade at the counter', 'The guild keeps goods here, new ones every day', '', () => game.tradePanel.open(trader.stall(o)));
    if (!trader.here) add('wait', 'ui_trade', 'No traveller is here', '', trader.news, () => {});
  },
  caravel(game, o, add) {
    const { vehicles, villagers, hud } = game;
    const { stock } = villagers.env;
    if (o.load) {
      add('unload', 'coin', 'Unload the ship', o.load.map(([item, n]) => `${n} ${ITEMS[item].name.toLowerCase()}`).join(', '), '', () => {
        for (const [item, n] of o.load) game.give(item, n);
        delete o.load;
      });
    }
    add('sail', 'caravel', 'Go aboard and sail', 'Steer with the same keys as walking', o.away > 0 ? 'The ship is at sea' : '', () => vehicles.board(o));
    add('voyage', 'silk', 'Send it on a voyage', `Takes ${VOYAGE.days} day and food worth ${VOYAGE.food} from the stores`, o.load ? 'Unload it first' : vehicles.voyageBar(o, stock), () => {
      vehicles.depart(o, stock);
      hud.toast('The ship sets sail for far shores');
    });
  },
  locomotive: (game, o, add) => add('ride', 'locomotive', 'Climb in and drive', 'Steer with the same keys as walking', '', () => game.vehicles.board(o)),
  laboratory(game, o, add) {
    const { inventory, progress } = game;
    for (const [item, points] of [['silk', 3], ['spice', 2], ['circuit', 4], ['saltpeter', 1], ['pyrite', 1]]) {
      if (inventory.count(item)) add(`study-${item}`, item, `Study ${ITEMS[item].name.toLowerCase()}`, `Uses one, gives ${points} research points`, '', () => {
        inventory.take(item, 1);
        progress.earn(points);
      });
    }
    add('research', 'ui_research', 'Research tree', `${progress.points} points to spend`, '', () => game.agesPanel.toggle(true, 'research'));
  },
};

/** Hours pass at once: the clock, fires, growing things and the body all move on. */
export function rest(game, def) {
  const { player, clock, survival, hud } = game;
  clock.skip(REST_HOURS);
  survival.passHours(REST_HOURS);
  player.hunger = Math.max(0, player.hunger - 14);
  player.health = Math.min(100, player.health + def.rest.health);
  player.warmth = Math.min(100, Math.max(player.warmth, def.rest.warmth));
  player.stamina = 100;
  player.sick = 0;
  player.animator?.act('sleep');
  hud.toast(`You slept until ${clock.time}`);
}
