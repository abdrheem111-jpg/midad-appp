// Khalfoun 5.13 «خلفون حي»: the props cupboard. Each prop is a short list of simple shapes
// ({t: box|cyl|ball|cone|torus|cap|lathe|poly|round, s: sizes, p: place, r: turn, c: colour}),
// drawn by renderer/alive/things.js. All of them are ours, made here; nothing is downloaded.
const WOOD = '#B5793F'; const DARK = '#7A4A28'; const STEEL = '#C9D1D6'; const GOLD = '#E3B341'; const CREAM = '#FFF6E2'; const RED = '#D9583F'; const PALM = '#C8B26A'; const TEAL = '#2F8F8A';

export const PROPS = {
  /** An open crate with a number on it. */
  crate: ({ w = 96, h = 78, c = WOOD } = {}) => [{ t: 'round', s: [w, h, 6, 46], c }, { t: 'box', s: [w + 6, 9, 50], p: [0, h / 2 - 6, 0], c: DARK }, { t: 'box', s: [w + 6, 9, 50], p: [0, -h / 2 + 6, 0], c: DARK }],
  /** A flat tile or block: units, tens, algebra tiles. */
  block: ({ w = 44, h = 44, d = 26, c = '#F2A65A', r = 6 } = {}) => [{ t: 'round', s: [w, h, r, d], c }],
  plank: ({ w = 300, h = 12, c = WOOD } = {}) => [{ t: 'round', s: [w, h, 4, 40], c }],
  /** The souq scale's beam is a plank; this is its post. */
  post: ({ h = 120, c = DARK } = {}) => [{ t: 'cyl', s: [5, 6, h], p: [0, h / 2, 0], c }, { t: 'cyl', s: [30, 34, 10], p: [0, 5, 0], c }],
  tray: ({ w = 130, c = STEEL } = {}) => [{ t: 'lathe', s: [[0, -3], [w / 2 - 8, -3], [w / 2, 5], [w / 2 - 3, 6], [w / 2 - 9, 0], [0, 0]], c, two: true }],
  stamp: ({ c = RED } = {}) => [{ t: 'cyl', s: [30, 32, 14], p: [0, 7, 0], c }, { t: 'cyl', s: [8, 14, 34], p: [0, 31, 0], c: WOOD }, { t: 'ball', s: [15], p: [0, 54, 0], c: WOOD }],
  hammer: () => [{ t: 'cyl', s: [4.5, 5, 88], p: [0, 32, 0], c: WOOD }, { t: 'round', s: [54, 28, 5, 28], p: [0, 80, 0], c: STEEL }],
  saw: () => [{ t: 'poly', s: [[-10, -14], [-10, 16], [112, 6], [112, -8], [104, -14], [96, -8], [88, -14], [80, -8], [72, -14], [64, -8], [56, -14], [48, -8], [40, -14], [32, -8], [24, -14], [16, -8], [8, -14]], d: 3, c: STEEL }, { t: 'round', s: [30, 38, 10, 10], p: [-24, 2, 1], c: WOOD }],
  broom: () => [{ t: 'cyl', s: [3.4, 3.4, 150], p: [0, 90, 0], c: WOOD }, { t: 'lathe', s: [[26, -8], [22, 10], [8, 26], [0, 28]], c: PALM, two: true }],
  ladder: ({ h = 230, w = 58 } = {}) => [...[-1, 1].map((s) => ({ t: 'box', s: [7, h, 7], p: [(s * w) / 2, h / 2, 0], c: WOOD })), ...Array.from({ length: Math.floor(h / 38) }, (_, i) => ({ t: 'cyl', s: [3, 3, w], p: [0, 24 + i * 38, 0], r: [0, 0, Math.PI / 2], c: DARK }))],
  /** The Omani coffee pot: its spout points to the screen's left. */
  dallah: () => [{ t: 'lathe', s: [[0, 0], [24, 0], [27, 8], [22, 24], [13, 40], [15, 48], [11, 54], [4, 64], [0, 70]], c: GOLD }, { t: 'torus', s: [18, 3.4, Math.PI * 1.15], p: [18, 34, 0], r: [0, 0, -Math.PI / 2 - 0.1], c: GOLD }, { t: 'poly', s: [[-14, 40], [-46, 56], [-40, 40], [-15, 26]], d: 7, p: [0, 0, -3], c: GOLD }],
  cup: ({ c = CREAM } = {}) => [{ t: 'lathe', s: [[0, 0], [10, 0], [15, 18], [16, 24], [14, 24], [12, 6], [0, 4]], c, two: true }, { t: 'torus', s: [14.6, 1.4], p: [0, 18, 0], r: [Math.PI / 2, 0, 0], c: '#2D4A7A', line: 0 }],
  basket: ({ w = 96, h = 54 } = {}) => [{ t: 'lathe', s: [[0, 0], [w * 0.36, 0], [w * 0.5, h], [w * 0.46, h], [w * 0.33, 5], [0, 5]], c: PALM, two: true }, { t: 'torus', s: [w * 0.45, 2.6], p: [0, h * 0.55, 0], r: [Math.PI / 2, 0, 0], c: '#8C4A3A', line: 0 }, { t: 'torus', s: [w * 0.49, 3], p: [0, h, 0], r: [Math.PI / 2, 0, 0], c: DARK, line: 0 }],
  chest: ({ open = false } = {}) => [{ t: 'round', s: [150, 78, 6, 80], p: [0, 39, 0], c: '#8A4B2A' }, ...[-52, 0, 52].map((x) => ({ t: 'box', s: [9, 80, 83], p: [x, 39, 0], c: GOLD, line: 0.8 })), ...(open ? [] : [{ t: 'round', s: [156, 24, 8, 84], p: [0, 88, 0], c: '#9C5833' }, { t: 'round', s: [20, 24, 4, 8], p: [0, 74, 43], c: GOLD }])],
  flag: ({ c = RED, h = 120 } = {}) => [{ t: 'cyl', s: [3, 3, h], p: [0, h / 2, 0], c: DARK }, { t: 'poly', s: [[2, 0], [58, -17], [2, -36]], d: 3, p: [0, h - 2, 0], c }],
  magnifier: () => [{ t: 'torus', s: [46, 6], c: GOLD }, { t: 'cyl', s: [6, 7, 56], p: [0, -78, 0], c: WOOD }, { t: 'cyl', s: [44, 44, 1], r: [Math.PI / 2, 0, 0], c: '#CDEFF5', flat: true, a: 0.16, line: 0 }],
  hoop: ({ r = 60, c = GOLD } = {}) => [{ t: 'torus', s: [r, 4.4], c }],
  bell: () => [{ t: 'lathe', s: [[22, 0], [18, 8], [15, 26], [9, 36], [0, 38]], c: GOLD, two: true }, { t: 'ball', s: [5], p: [0, -2, 0], c: DARK }, { t: 'cyl', s: [4, 4, 22], p: [0, 48, 0], c: DARK }],
  hook: () => [{ t: 'torus', s: [12, 3.4, Math.PI * 1.35], r: [0, 0, Math.PI * 0.8], c: STEEL }, { t: 'cyl', s: [3.4, 3.4, 16], p: [0, 18, 0], c: STEEL }],
  peg: () => [{ t: 'round', s: [9, 26, 3, 8], c: WOOD }, { t: 'box', s: [11, 3, 9], p: [0, 4, 0], c: STEEL, line: 0.6 }],
  sack: ({ c = '#CDB07C' } = {}) => [{ t: 'lathe', s: [[0, 0], [30, 2], [36, 22], [30, 48], [12, 60], [16, 70], [0, 68]], c }, { t: 'torus', s: [12.5, 2.6], p: [0, 60, 0], r: [Math.PI / 2, 0, 0], c: DARK }],
  date: () => [{ t: 'ball', s: [8], k: [0.8, 1.15, 0.8], c: '#7A3B1E', line: 1 }],
  coin: ({ c = GOLD } = {}) => [{ t: 'cyl', s: [15, 15, 5], r: [Math.PI / 2, 0, 0], c }],
  umbrella: ({ c = RED } = {}) => [{ t: 'lathe', s: [[62, 0], [50, 20], [28, 34], [0, 40]], c, two: true }, { t: 'cyl', s: [2.6, 2.6, 96], p: [0, -8, 0], c: DARK }],
  cart: () => [{ t: 'round', s: [150, 14, 4, 60], p: [0, 34, 0], c: WOOD }, ...[-46, 46].map((x) => ({ t: 'torus', s: [17, 5], p: [x, 19, 31], c: DARK })), { t: 'cyl', s: [3, 3, 58], p: [88, 54, 0], r: [0, 0, -0.7], c: DARK }],
  door: ({ w = 120, h = 210, c = '#8A4B2A' } = {}) => [{ t: 'round', s: [w, h, 6, 10], p: [w / 2, h / 2, 0], c }, ...[0.3, 0.7].flatMap((y) => [0.3, 0.7].map((x) => ({ t: 'round', s: [w * 0.3, h * 0.26, 4, 14], p: [w * x, h * y, 0], c: '#A5623A', line: 0.8 }))), { t: 'ball', s: [6], p: [w * 0.9, h * 0.48, 9], c: GOLD }],
  frame: ({ w = 200, h = 120, c = GOLD } = {}) => [{ t: 'round', s: [w, 11, 4, 12], p: [0, h / 2, 0], c }, { t: 'round', s: [w, 11, 4, 12], p: [0, -h / 2, 0], c }, { t: 'round', s: [11, h, 4, 12], p: [-w / 2, 0, 0], c }, { t: 'round', s: [11, h, 4, 12], p: [w / 2, 0, 0], c }],
  bin: ({ c = TEAL } = {}) => [{ t: 'lathe', s: [[0, 0], [30, 0], [38, 70], [35, 70], [28, 4], [0, 4]], c, two: true }, { t: 'torus', s: [37, 3], p: [0, 70, 0], r: [Math.PI / 2, 0, 0], c }],
};
export const PROP_NAMES = Object.freeze(Object.keys(PROPS));
