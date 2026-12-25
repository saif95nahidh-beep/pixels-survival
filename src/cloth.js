// What survivor.js and gear.js paint with: ramps of cloth, hide and metal, from dark to light.
import { hash2 } from './noise.js';

export const hex = (s) => s.split(' ').map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));

export const CLOTH = {
  wrap: hex('2e2015 4a3520 6b4d2a 8a673a a37f4c'),
  rope: hex('6b5638 94795a b79c78 cdb592'),
  fiber: hex('2c2c15 474922 666a33 838845 a5a761'),
  fur: hex('351f12 573420 784b2e 99653f b07c50'),
  trim: hex('84694a b2946b d6bc90 eddab4'),
  hide: hex('2e1c12 4a2d1c 67412a 835638 9c6d49'),
  bark: hex('1f130c 38220f 573719 7a5128'),
  wolf: hex('26282c 40444a 5e636b 81878f a6abb1'),
  iron: hex('2a2d35 4c525d 767e8a a3abb5 d3d9de'),
  wool: hex('43211c 6f3528 97503a b87256 d39a7a'),
  linen: hex('7a6d58 a89a7e cfc3a5 e9e0c6 faf5e4'),
  scarlet: hex('3f1216 6e1f22 9c2f2c c04a3b d9705a'),
  denim: hex('1b2740 2c4166 41608f 5f83b3 88a9cf'),
  suit: hex('5b6672 8b98a5 b8c4cd dbe3e7 f6fafa'),
  straw: hex('6b4a1e a27a34 cda651 ebcf83 f8e6ac'),
  leather: hex('2a1810 4b2d1b 6f4629 94643b b98652'),
  jerkin: hex('33261a 57422b 7d6240 a28457 c4a878'),
  robe: hex('2f241a 4c3b29 6d573d 8f7656 b29874'),
  apron: hex('24160f 3f281b 5c3c28 795238 966b4a'),
  soot: hex('23262d 3a3f49 565d69 757e8b 98a1ad'),
  bronze: hex('4a2a10 7d4c1c b27a2e dcae52 f6dc92'),
  bear: hex('22130c 3c2317 583522 734a30 8d6242'),
  wicker: hex('4a3015 7a5426 a8793b cda05a e8c688'),
  steel: hex('303643 57606f 8691a0 b7c1cb e8edf0'),
  boot: hex('1c100b 3a2116 5a3523 7a4b31'),
  muzzle: hex('6d7178 959aa1 bcc0c4 d9dbdc'),
};
export const LINE = [38, 24, 20];

/** Colour at t in 0..1 along a ramp, blending between stops. */
export function shade(ramp, t) {
  const v = Math.max(0, Math.min(1, t)) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(v));
  return ramp[i].map((c, k) => Math.round(c + (ramp[i + 1][k] - c) * (v - i)));
}

export const noise = (x, y, seed = 7) => hash2(seed, x, y) - 0.5;
export const inEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
