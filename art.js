// The small pixel pictures: bidding paddles, card suits and toolbar icons. The characters are in pics.js.
// Each letter is one pixel of a colour from the list. A dot is see-through, and # takes the colour of the words around it.
const INK = { k: '#1b0f1f', W: '#fff6e2', w: '#d9c3a0', b: '#a9632f', B: '#7a4028', C: '#1f7a45', R: '#b32542' };

/** Rows of letters to one path per colour. Whole pixels only, so it stays sharp at any size. */
function paint(rows) {
  const by = {};
  rows.forEach((row, y) => { for (const m of row.matchAll(/([^. ])\1*/g)) (by[m[1]] ??= []).push(`M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`); });
  return Object.entries(by).map(([c, d]) => `<path fill="${c === '#' ? 'currentColor' : INK[c]}" d="${d.join('')}"/>`).join('');
}
const svg = (w, h, body, cls, label = '') => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} focusable="false">${body}</svg>`;
const mark = (rows, cls, label) => svg(Math.max(...rows.map((r) => r.length)), rows.length, paint(rows), cls, label);

// Yes and No: the two bidding paddles
const PADDLE = (inside) => [
  '......kkkkkkkkkkkk......', '....kkWWWWWWWWWWWWkk....', '...kWWWWWWWWWWWWWWWWk...', '..kWWWWWWWWWWWWWWWWWWk..', ...inside,
  '..kWWWWWWWWWWWWWWWWWWk..', '...kwWWWWWWWWWWWWWWwk...', '....kkwwwwwwwwwwwwkk....', '......kkkkkbbkkkkk......', '..........kbbk..........', '..........kbbk..........', '..........kbBk..........', '..........kbBk..........', '..........kkkk..........',
];
const YES = PADDLE(['..kWWWWWWWWWWWWWWCCWWk..', '..kWWWWWWWWWWWWWCCCWWk..', '..kWWWWWWWWWWWWCCCWWWk..', '..kWWCCWWWWWWWCCCWWWWk..', '..kWWCCCWWWWWCCCWWWWWk..', '..kWWWCCCWWWCCCWWWWWWk..', '..kWWWWCCCWCCCWWWWWWWk..', '..kWWWWWCCCCCWWWWWWWWk..', '..kWWWWWWCCCWWWWWWWWWk..', '..kWWWWWWWCWWWWWWWWWWk..']);
const NO = PADDLE(['..kWWWWWWWWWWWWWWWWWWk..', '..kWWWRRWWWWWWWWRRWWWk..', '..kWWWRRRWWWWWWRRRWWWk..', '..kWWWWRRRWWWWRRRWWWWk..', '..kWWWWWRRRWWRRRWWWWWk..', '..kWWWWWWRRRRRRWWWWWWk..', '..kWWWWWWWRRRRWWWWWWWk..', '..kWWWWWWRRRRRRWWWWWWk..', '..kWWWWWRRRWWRRRWWWWWk..', '..kWWWWRRRWWWWRRRWWWWk..', '..kWWWRRRWWWWWWRRRWWWk..']);
export const yesNo = (id) => mark(id === 'Y' ? YES : NO, 'art');

const SUIT = {
  D: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  H: ['.##...##.', '####.####', '#########', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  C: ['...###...', '..#####..', '..#####..', '.#.###.#.', '#########', '#########', '.##.#.##.', '....#....', '...###...'],
  S: ['....#....', '...###...', '..#####..', '.#######.', '#########', '#########', '.##.#.##.', '....#....', '...###...'],
};
const SUIT_NAME = { D: 'diamonds', H: 'hearts', C: 'clubs', S: 'spades' };
export const suit = (id) => (SUIT[id] ? mark(SUIT[id], 'suit', SUIT_NAME[id]) : '');

const ICON = {
  undo: ['...#.......', '..##.......', '.########..', '#########..', '.##....###.', '..##....##.', '...#....##.', '.......###.', '...#####...', '...####....'],
  book: ['.####.####.', '#...###...#', '#.#..#..#.#', '#....#....#', '#.#..#..#.#', '#....#....#', '#.#..#..#.#', '#....#....#', '.###.#.###.', '....###....'],
  cards: ['...#######.', '...#.....#.', '####..#..#.', '#..#.###.#.', '#..#..#..#.', '#..#.....#.', '#..#######.', '#.....#....', '#.....#....', '#######....'],
  close: ['##.....##', '###...###', '.###.###.', '..#####..', '...###...', '..#####..', '.###.###.', '###...###', '##.....##'],
  yes: ['.........', '.......##', '......###', '.....###.', '##..###..', '######...', '.####....', '..##.....', '.........'],
  no: ['.........', '.##...##.', '.###.###.', '..#####..', '...###...', '..#####..', '.###.###.', '.##...##.', '.........'],
  flag: ['##.......', '########.', '##.#.#.#.', '###.#.#..', '##.#.#.#.', '########.', '##.......', '##.......', '##.......'],
  joker: ['.....#.....', '....###....', '#....#....#', '##..###..##', '#.#.###.#.#', '#..#####..#', '###########', '###########', '...........', '###########'],
  crown: ['#....#....#', '##..###..##', '###.###.###', '###########', '###########', '.#########.', '...........', '.#########.'],
  sound: ['....#......', '...##...#..', '####..#..#.', '####...#.#.', '####...#.#.', '####...#.#.', '####..#..#.', '...##...#..', '....#......'],
  mute: ['....#......', '...##......', '####.#...#.', '####..#.#..', '####...#...', '####..#.#..', '####.#...#.', '...##......', '....#......'],
};
export const icon = Object.fromEntries(Object.entries(ICON).map(([k, rows]) => [k, mark(rows, 'icon')]));
