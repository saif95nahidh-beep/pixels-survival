// Which pictures an animal shows: its clips, and the frame for what it is doing now. No DOM, no canvas.
//
// A row is {left, foot, stride, looks, clips}. looks: each is one animal of its kind, wearing its own clips.
//   left    its pictures face left            stride  px it covers from one frame to the next
//   sleep   curled up      fly   its run goes through the air
//   go      a picture of its own for walking, else the standing one walks
//   stand   at rest   walk, run   on the move   eat   head down   sit   now and then   strike   as it bites
// What has no picture of its own is made from the standing one by animalRig.js.

const one = (...names) => ({ stand: names });

export const ANIMAL_ART = {
  // Wildlife
  rabbit: { stride: 15, looks: [{ stand: ['rabbit_0'], walk: ['rabbit_1', 'rabbit_2'], run: ['rabbit_2', 'rabbit_3'], eat: ['rabbit_4'], sleep: ['rabbit_4'] }] },
  hare: { left: true, looks: [one('hare_0')] },
  deer: {
    stride: 24, looks: [
      { stand: ['deer_0'], walk: ['deer_0', 'deer_1'], run: ['deer_1', 'deer_2', 'deer_3', 'deer_2'], eat: ['deer_4'] },
    ],
  },
  boar: { stride: 16, looks: [{ stand: ['boar_0'], walk: ['boar_0', 'boar_1'], run: ['boar_1', 'boar_2'], eat: ['boar_3'] }] },
  fox: { stride: 14, looks: [{ stand: ['fox_0'], eat: ['fox_1'], strike: ['fox_1'] }] },
  pheasant: { stride: 9, looks: [{ stand: ['pheasant_0'], run: ['pheasant_1'], fly: ['pheasant_1'] }] },
  // Predators
  wolf: { stride: 24, looks: [{ stand: ['wolf_0'], walk: ['wolf_0', 'wolf_4'], run: ['wolf_1', 'wolf_2', 'wolf_3', 'wolf_4'], strike: ['wolf_5'] }] },
  alpha: { stride: 24, looks: [{ stand: ['alpha_0'], walk: ['alpha_0', 'wolf_4'], run: ['wolf_1', 'wolf_2', 'wolf_3', 'wolf_4'], sit: ['alpha_1'], strike: ['wolf_5'] }] },
  lynx: { stride: 22, looks: [{ stand: ['lynx_0'], run: ['lynx_1', 'lynx_2'], strike: ['lynx_2'] }] },
  bear: { stride: 26, looks: [{ stand: ['bear_0'], walk: ['bear_0', 'bear_1'], sit: ['bear_3'], sleep: ['bear_3'], strike: ['bear_2'] }] },
  viper: { looks: [one('viper_0')] },
  // Livestock and friends
  dog: { stride: 15, looks: [{ stand: ['dog_0'], sit: ['dogsit'], strike: ['dog_2'] }] },
  cat: { stride: 11, looks: [{ stand: ['cat_sit'], go: ['cat_walk'], run: ['cat_walk'], strike: ['cat_walk'] }] },
  owl: { stride: 20, looks: [{ stand: ['owl_sit'], go: ['owl_fly'], run: ['owl_fly'], fly: ['owl_fly'] }] },
  sheep: { looks: [one('ram'), { stand: ['sheep_0'], eat: ['ewe'] }, { stand: ['sheep_1'], eat: ['ewe'] }] },
  sheep_young: { looks: [one('lamb2')] },
  goat: { stride: 14, looks: [{ stand: ['goat2'] }, { stand: ['goat_0'], walk: ['goat_0', 'goat_1'] }] },
  goat_young: { looks: [one('kid2')] },
  fowl: { looks: [one('hen2'), one('hen_0'), one('rooster2')] },
  fowl_young: { looks: [one('chick')] },
  cow: { looks: [one('cow3'), { stand: ['cow_1'], eat: ['cow_0'] }] },
  cow_young: { looks: [one('calf2')] },
  pig: { looks: [one('sow'), { stand: ['pig_0'], sit: ['pig_1'], sleep: ['pig_1'] }] },
  pig_young: { looks: [one('piglet')] },
  horse: { left: true, looks: [one('horse_0'), one('horse_1')] },
  mule: { looks: [one('mule')] },
  // Deserts and snow
  camel: { left: true, looks: [one('camel_0')] },
  scorpion: { looks: [one('scorpion_0')] },
  vulture: { left: true, looks: [{ stand: ['vulture_0'], run: ['vulture_1'], fly: ['vulture_1'] }] },
  fennec: { stride: 14, looks: [{ stand: ['fennec_0'], walk: ['fennec_1'], run: ['fennec_1'] }] },
  jerboa: { left: true, looks: [one('jerboa')] },
  lizard: { left: true, looks: [one('lizard')] },
  polarwolf: { left: true, looks: [one('polarwolf')] },
  quail: { looks: [one('quail')] },
  prairiedog: { left: true, looks: [one('prairiedog')] },
  mouse: { left: true, looks: [one('mouse')] },
};

const RUNS = 95; // px a second
export const STATES = ['idle', 'graze', 'walk', 'sprint', 'alert', 'stalk', 'attack', 'hurt', 'sleep'];
export const LUNGE = 0.36; // seconds an attack takes
const HOPS = new Set(['rabbit', 'hare', 'jerboa']);

/** What an animal is doing, from {vx, vy, hurt, lunge, bite, warn, alert, stalking, eating, asleep}. */
export function animalState(a) {
  const speed = Math.hypot(a.vx ?? 0, a.vy ?? 0);
  if (a.hurt > 0) return 'hurt';
  if (a.lunge > 0 || a.bite > 1.05) return 'attack';
  if (speed > RUNS) return a.stalking && speed < RUNS * 1.2 ? 'stalk' : 'sprint';
  if (speed > 8) return a.stalking ? 'stalk' : 'walk';
  if (a.warn > 0 || a.alert > 0) return 'alert';
  if (a.asleep) return 'sleep';
  return a.eating > 0 ? 'graze' : 'idle';
}

const SHEETS = {}; // `${kind}@${state}` -> a clip of sliceSheet()

/**
 * Puts frames cut from a sprite sheet in place of the drawn ones. clip: what sliceSheet() in animator.js gives.
 * left: the sheet looks to the left. States without a sheet keep the pictures above.
 */
export function useAnimalSheet(art, kind, state, clip, left = false) {
  if (!STATES.includes(state)) throw new Error(`No such state: ${state}`);
  const name = `${kind}@${state}`;
  SHEETS[name] = clip ? { ...clip, left } : null;
  if (clip) art[name] = clip.frames;
}

/** px an animal is off the ground at a point of its stride (0..1). */
const leap = (share, high) => Math.round(Math.sin(share * Math.PI) * high);

/**
 * What to draw for an animal {kind, dir, vx, vy, walked, wait, bite, look, age, ...}:
 * {sprite, frame, pose, k, turned, flip, lift, dx, state}. posed() in animalRig.js makes the picture.
 * dx is how far it lunges or is thrown back. time drives what it does at rest.
 */
export function animalFrame(a, time = 0) {
  const young = a.age < 1 && ANIMAL_ART[`${a.kind}_young`];
  const row = young || ANIMAL_ART[a.kind];
  const state = animalState(a);
  const base = { frame: 0, pose: null, k: 0, turned: false, flip: a.dir < 0, lift: 0, dx: 0, state };
  if (!row) return { ...base, sprite: a.kind };
  const own = a.look ?? 0;
  const at = a.walked ?? 0;
  const beat = time + own * 3.7; // each has its own rhythm
  const sheet = SHEETS[`${a.kind}@${state}`];
  if (sheet) {
    const n = sheet.frames.length;
    const i = Math.floor(state === 'walk' || state === 'sprint' || state === 'stalk' ? at / ((row.stride ?? 9) * 0.6) : beat * (sheet.fps ?? 8));
    return { ...base, sprite: `${a.kind}@${state}`, frame: ((i % n) + n) % n, flip: (a.dir < 0) !== sheet.left };
  }
  const clips = row.looks[own % row.looks.length];
  const [stand] = clips.stand;
  const out = { ...base, sprite: stand, flip: base.flip !== !!row.left, turned: Math.abs(a.vy ?? 0) > Math.abs(a.vx ?? 0) * 1.9 };
  const stride = (row.stride ?? 9) * 1.7;
  const phase = (at / stride) % 1;
  const k = Math.floor(phase * 4);
  if (state === 'sprint') {
    if (HOPS.has(a.kind)) return { ...out, sprite: (clips.run ?? clips.stand).at(phase < 0.5 ? 0 : -1), pose: 'gallop', k, lift: leap(phase, 7) };
    const step = clips.run && Math.floor(at / (row.stride ?? 9)) % clips.run.length;
    if (clips.run) return { ...out, sprite: clips.run[step], pose: 'gallop', k: clips.run.length > 1 ? (step * 2) % 4 : k, lift: clips.run.length > 1 ? step % 2 * 2 : leap(phase, clips.fly ? 16 : 3) + (clips.fly && clips.go ? 26 : 0) };
    return { ...out, pose: 'gallop', k, lift: leap(phase, 3) };
  }
  if (state === 'walk' || state === 'stalk') {
    if (HOPS.has(a.kind)) return { ...out, sprite: clips.walk?.[phase < 0.5 ? 1 : 0] ?? stand, pose: 'walk', k, lift: leap(phase, 4) };
    if (clips.fly && clips.go) return { ...out, sprite: clips.go[0], pose: 'gallop', k, lift: 26 + leap(phase, 5) };
    return { ...out, sprite: clips.go?.[0] ?? stand, pose: state, k };
  }
  if (state === 'hurt') return { ...out, pose: 'hurt', dx: -a.dir * 3 };
  if (state === 'attack') { // back on its heels, then forward
    const strikes = !(a.lunge > LUNGE * 0.62);
    const far = a.lunge > 0 && strikes ? leap(a.lunge / (LUNGE * 0.62), 13) : 0;
    return { ...out, sprite: (clips.strike ?? clips.stand)[0], pose: 'attack', k: strikes ? 1 : 0, dx: strikes ? a.dir * far : -a.dir * 3 };
  }
  if (state === 'alert') return a.warn > 0 && clips.strike ? { ...out, sprite: clips.strike[0], pose: 'idle', k: Math.floor(beat * 3) % 2 } : { ...out, pose: 'alert', k: Math.floor(beat * 2.5) % 5 === 0 ? 1 : 0 };
  if (state === 'sleep') return { ...out, sprite: (clips.sleep ?? clips.stand)[0], pose: 'sleep', k: Math.floor(beat * 0.8) % 2 };
  const round = Math.floor(beat / 5) % 3;
  if (state === 'graze' || (a.pen && round === 1)) {
    if (clips.eat) return { ...out, sprite: clips.eat[0], pose: 'idle', k: Math.floor(beat * 1.6) % 2 };
    return { ...out, pose: 'graze', k: Math.floor(beat * 1.6) % 2 };
  }
  // At rest: breathing, and now and then an ear, the tail, or a while sitting down.
  if (clips.sit && Math.floor(beat / 4) % 4 >= 2 && !a.angry) return { ...out, sprite: clips.sit[0], pose: 'idle', k: Math.floor(beat * 0.9) % 2 };
  const t = beat % 3.4;
  return { ...out, pose: 'idle', k: t < 0.16 || (t > 0.3 && t < 0.42) ? 2 : t > 2.2 && t < 2.45 ? 3 : t % 1.7 > 0.85 ? 1 : 0 };
}

/** Which foot is down, as a number that changes each time one lands. */
export const footOf = (a) => Math.floor((a.walked ?? 0) / ((ANIMAL_ART[a.kind]?.stride ?? 9) * 0.85));
