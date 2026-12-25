// Stand-ins for the pictures of the menus, for when assets/icons.png does not load: names that
// have an older picture borrow it, the few new things are drawn here from small pixel maps.
import { createPixelCanvas } from './palette.js';

const BORROW = {
  ui_table: 'workbench', ui_anvil: 'forge', ui_blueprint: 'map', ui_ingots: 'bronze', ui_campfire: 'campfire_big', ui_berries: 'redberry',
};
const INK = { '#': '#1e1815', b: '#5a3a22', w: '#8a5c34', l: '#b98a55', g: '#8a5a1c', y: '#d9983c', h: '#f6cf7c', o: '#d9c9a4', p: '#f3ead0' };
const MAPS = {
  club: ['.........###', '.......##lw#', '......#lwww#', '.....#lwwwb#', '....#lwwwb#.', '...#lwwbb#..', '..#lwwb##...', '..#lwb#.....', '.#lwb#......', '#lwb#.......', '#wb#........', '###.........'],
  bonedagger: ['.........###', '........#pp#', '.......#ppo#', '......#ppo#.', '.....#ppo#..', '....#ppo#...', '..###po#....', '..#bb##.....', '..#lbb#.....', '.#ob###.....', '#poo#.......', '.###........'],
  bronzesword: ['..........##', '.........#h#', '........#hy#', '.......#hy#.', '......#hy#..', '.....#hy#...', '.##.#hy#....', '.#y#hy#.....', '..#yy#......', '.#wb#y#.....', '#wb#.##.....', '###.........'],
  quiver: ['.....#p#p##.', '....#poopo#.', '....#lwwwb#.', '...#llwwb##.', '...#lwwwb#b#', '..#lwwwb#.b#', '..#lwwwb#b#.', '.#lwwwb##b#.', '.#lwwwb#b#..', '#lwwwb##....', '#lwwb#......', '.####.......'],
};

/** Fills the gaps in `art`. */
export function addMenuArt(art) {
  for (const [name, from] of Object.entries(BORROW)) if (!art[name] && art[from]) art[name] = art[from];
  for (const [name, rows] of Object.entries(MAPS)) {
    if (art[name]) continue;
    const [k, w, h] = [2, rows[0].length, rows.length];
    const img = createPixelCanvas(w * k, h * k, (c) => rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (!INK[ch]) return;
      c.fillStyle = INK[ch];
      c.fillRect(x * k, y * k, k, k);
    })));
    art[name] = art[`${name}_ground`] = [{ img, sx: 0, sy: 0, w: w * k, h: h * k, foot: 3 }];
  }
}
