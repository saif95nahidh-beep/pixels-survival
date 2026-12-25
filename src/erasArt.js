// Stand-ins for everything of assets/eras.png and assets/landmarks.png, should a sheet not load: the game stays playable
// with older and plainer pictures.
import { ERAS_ATLAS } from './erasAtlas.js';
import { LANDMARKS_ATLAS } from './landmarksAtlas.js';

const LIKE = {
  keep: 'castle', tradingpost_slate: 'tradingpost', bakery: 'bakeoven', longhouse: 'house3', sentrytower: 'watchtower', anvil: 'forge', grindstone: 'millstone', hidemat: 'pelt',
  steelaxe: 'ironaxe', steelpickaxe: 'ironpickaxe', steelshovel: 'ironshovel', bronzesickle: 'sickle', bronzeknife: 'dagger', spikedclub: 'club', broadsword: 'shortsword', warhammer: 'mace',
  heavycrossbow: 'crossbow', heatershield: 'kiteshield', leatherarmor: 'chainmail', hauberk: 'chainmail', platehelm: 'ironhelmet',
  claypots: 'amphora', claypot: 'stew', grainsack: 'wheat', castmold: 'brick', blueprint: 'paper', chains: 'nails', waxseal: 'coin', recordbook: 'paper', royalfeast: 'stew', rations: 'smokedmeat',
};

/** Fills in whatever the sheet did not bring. */
export function addErasArt(art) {
  for (const name of Object.keys(ERAS_ATLAS)) {
    if (art[name]) continue;
    const base = name.replace(/_ground$/, '');
    const like = base.startsWith('role_') ? 'ui_people' : LIKE[base];
    art[name] = art[like + (name.endsWith('_ground') ? '_ground' : '')] ?? art[like] ?? art.ui_people;
  }
  for (const name of Object.keys(LANDMARKS_ATLAS)) {
    const like = name.startsWith('plaza_flame') ? 'campfire' : name.startsWith('plaza') ? 'campfire_ring' : 'tradingpost';
    art[name.replace(/_ground$/, '')] ??= art[like] ?? art.ui_people;
    if (!/_/.test(name)) art[`${name}_ground`] ??= art[name];
  }
}
