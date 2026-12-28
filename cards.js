// What the cards do: the words for the app and the printed guide.

export const RACERS = ['D', 'H', 'C', 'S']; // lanes 1 to 4, left to right facing the finish
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'X'];
export const BACK = ['1 to 3', '4 to 6', '7 to 10']; // the part of the track each reshuffle takes away

export const CAST = [['D', 'the chandelier'], ['H', 'the gramophone'], ['C', 'the wardrobe'], ['S', 'the clock']];

/** The guide everyone reads: [card, what it does]. The app, the printed guide and the referee in tests/race.js must agree. */
export const GUIDE = {
  own: [
    ['2', 'Get up, then forward 2'],
    ['3', 'Forward 3'],
    ['4', 'Forward 2'],
    ['5', 'Back 2'],
    ['6', 'Get up, then forward 1'],
    ['7', 'Forward 1, then drift'],
    ['8', 'Forward 2, then drift'],
    ['9', 'Forward 3, then drift'],
    ['10', 'Run to the next star'],
    ['J', 'Fall over'],
    ['Q', 'Turn around'],
  ],
  all: [
    ['K♣ A♣', 'All forward 1'],
    ['K♦ A♦', 'All forward 2'],
    ['K♥ A♥', 'All forward 3'],
    ['K♠', 'All back 2'],
    ['A♠', 'Cheers! Nobody moves, everyone raises a glass'],
    ['Joker 1', 'All get up, then forward 2'],
    ['Joker 2', 'All get up, then forward 3'],
  ],
  words: [
    ['Get up', 'Stand it up, facing the finish.'],
    ['Down', 'Lay it flat, still facing the same way. It only crawls 1 space, whatever the number, but it still turns and drifts. If it falls again before it gets up, it’s out.'],
    ['Turned around', 'Turn it to face the start. Forward now goes that way, until it turns again or gets up.'],
    ['Drift', 'After moving, go one lane sideways: red to its own right, black to its own left.'],
    ['Star', 'The face-up cards on the track: 1, 8 and 13. With none ahead, a 10 runs over the finish line. Turned around, it runs to the star behind. If that has gone, it stays put.'],
    ['Jokers', 'Write 1 and 2 on them before you start. No jokers? Play without them.'],
  ],
  bumps: [
    'Move into or through a racer and it falls over. If it’s already down, it’s out.',
    'Off the side or off the back is out.',
    'A card for a racer that’s already out or finished does nothing. Pass the deck to the left.',
    'Cards that move everyone never bump anyone, and stop at 13. Only a racer’s own card takes it over the line.',
    'When the race deck runs out, take away the back of the track: cards 1 to 3, then 4 to 6, then 7 to 10. Any racer there is out. Shuffle all 18 race cards, put 3 aside unseen, and carry on.',
    'Spotted a mistake? Fix it before the next card. After that, it stands.',
  ],
  places: [
    'A racer that crosses the line takes the best place left. Ignore any drift.',
    'A racer that goes out takes the worst place left. Two out at once both get the lower one.',
    'It’s over when three are placed. The last one takes the place that’s left, even 1st.',
  ],
};

const own = Object.fromEntries(GUIDE.own);
const crawls = 'Already down? It only crawls 1.', drifts = 'Red to its right, black to its left. Down? Crawl 1 first.';
/** Tap a card in the app and it says this: [the main line, the bit people forget]. */
export const LOOKUP = {
  A: ['Everyone forward: ♣ 1, ♦ 2, ♥ 3', '♠ is cheers! Raise a glass.'],
  2: [own[2], 'It ends up facing the finish.'], 3: [own[3], crawls], 4: [own[4], crawls], 5: [own[5], 'Off the back is out.'], 6: [own[6], 'It ends up facing the finish.'],
  7: [own[7], drifts], 8: [own[8], drifts], 9: [own[9], drifts],
  10: [own[10], 'No star ahead? It runs over the finish line.'], J: [own.J, 'Already down? It’s out.'], Q: [own.Q, 'Forward now goes the other way.'],
  K: ['Everyone forward: ♣ 1, ♦ 2, ♥ 3', '♠ is everyone back 2.'],
  X: ['Everyone gets up, then forward', 'Joker 1 goes 2. Joker 2 goes 3.'],
};
