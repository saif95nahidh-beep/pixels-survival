// Every colour the world is drawn with. Shadows lean cool (blue, teal, violet) and
// lights lean warm (yellow, orange), and nothing is pure black.
//
//   PALETTE  the named base colours, as CSS strings
//   TONES    three-step shading for props: [shadow, mid, highlight]
//   RAMP     longer runs, dark to light, for the ground, cliffs and small plants
//
// TONES and RAMP hold [r, g, b] arrays, ready to write into pixel data.
export const PALETTE = {
  outline: '#1e1815', // dark charcoal brown in place of #000000
  grassDark: '#2f4528',
  grassMid: '#466335',
  grassLight: '#6b8c42',
  grassHighlight: '#96b057',

  dirtDark: '#4a3525',
  dirtMid: '#6e4e35',
  dirtLight: '#8c6646',

  woodDark: '#362318',
  woodMid: '#5c3c24',
  woodLight: '#855937',

  stoneDark: '#3a3f4a', // rock shadow leans cold blue
  stoneMid: '#636b78',
  stoneLight: '#8d96a6',

  fireCore: '#fff3a1', // warm yellow-white heart of the fire
  fireMid: '#ff9e2c',
  fireEdge: '#d94e1f',

  shadow: 'rgba(22, 18, 28, 0.35)', // cold violet shadow
};

const P = PALETTE;

/** '#466335' -> [70, 99, 53] */
export const rgb = (css) => [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16));
const list = (...colors) => colors.map(rgb);

export const OUTLINE = rgb(P.outline);

export const TONES = {
  leaf: list('#26403a', P.grassMid, '#8aa650'),
  leafDark: list('#213a38', '#3c5a34', '#78964a'),
  pine: list('#1d3436', '#32543f', '#6f8f4a'),
  bush: list('#29443a', '#4e6f38', P.grassHighlight),
  wood: list(P.woodDark, P.woodMid, P.woodLight),
  twig: list(P.woodMid, P.woodLight, '#b98a58'),
  stone: list(P.stoneDark, P.stoneMid, P.stoneLight),
  berry: list('#5c1836', '#b0283f', '#f08a6a'),
  cap: list('#6b2f2a', '#a8532f', '#dd9350'),
  stem: list('#8f7f78', '#d3bd97', '#f6e6bf'),
  fire: list(P.fireEdge, P.fireMid, P.fireCore),
};

export const RAMP = {
  // ground
  forest: list('#263c2b', P.grassDark, '#3a5430', P.grassMid, '#577839', P.grassLight),
  meadow: list('#3a5631', '#4b6a36', '#5b7b3c', P.grassLight, '#809e4c', P.grassHighlight),
  highlands: list('#3f4a38', '#4f5a3c', '#626b43', '#767c4b', '#8c8f57', '#a6a36a'),
  dirt: list(P.dirtDark, '#5c412d', P.dirtMid, '#7d5a3d', P.dirtLight, '#a67f55'),
  bank: list('#241814', '#38241a', '#4d3323', '#63422b', '#7b5636', '#966d45'),
  sand: list('#66503c', '#7b6245', '#917850', '#a68c5c', '#bba06a', '#d0b67c'),
  water: list('#16333f', '#1b404f', '#225062', '#2b6175', '#3a7587', '#5a95a3'), // deep slate-teal
  midwater: list('#22586a', '#29697a', '#327b8a', '#3f8f9a', '#58a7ac', '#83c4c2'), // turquoise
  shallow: list('#3a7681', '#478a90', '#589d9d', '#72b2ab', '#97ccbf', '#cdeade'),
  // the land of the other biomes; shadows lean to violet in the sand and to blue in the snow
  dune: list('#7d5138', '#a87043', '#c99452', '#deb067', '#eec881', '#f8e2a6'),
  clayland: list('#5a3329', '#7f4a35', '#a16444', '#b97c52', '#cd9767', '#e0b485'),
  savanna: list('#5b5230', '#756a37', '#908345', '#a99a52', '#c1b062', '#d8c97e'),
  snow: list('#7f9cc0', '#a5bfda', '#c6d9eb', '#dde9f4', '#eef5fb', '#ffffff'),
  tundra: list('#3f5350', '#55695d', '#6d806c', '#8a997f', '#a9b498', '#c9d1b8'),
  ice: list('#4a7fa8', '#6ba4c6', '#8cc0da', '#abd7e7', '#cbeaf3', '#f0fbff'),
  valley: list('#465231', '#5f673a', '#7a7d44', '#94924f', '#aea45e', '#c9bc78'),
  canyon: list('#3a2320', '#5c3529', '#7e4a35', '#a06142', '#bd7b50', '#d79a68', '#eec48e'),
  cliff: list('#33272a', '#553f37', '#745a48', '#927559', '#ac8e6c', '#c6aa85', '#e0caa5'),
  frozen: list('#2c3448', '#434f68', '#5d6d88', '#7a8ca6', '#9cb0c6', '#c2d3e2', '#f2f8fd'),
  // rock and small plants
  rock: list('#2b2e39', P.stoneDark, '#4f5562', P.stoneMid, '#78818f', P.stoneLight, '#c2b7a2'),
  bush: list('#21382f', '#29443a', '#385634', P.grassMid, '#5a7a3b', P.grassLight, P.grassHighlight),
  bark: list('#2a1c1c', P.woodDark, '#493021', P.woodMid, '#704a2d', P.woodLight),
  dry: list('#5a4430', '#7d6236', '#a08243', '#bf9c52', '#dcbd6c'),
  reed: list('#253b30', '#3a5430', '#547236', '#738f45', '#9ab15a'),
};

/** Makes an offscreen canvas for sharp pixel art, and draws on it with drawFn(ctx, w, h). */
export function createPixelCanvas(width, height, drawFn = () => {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, width, height);
  return c;
}
