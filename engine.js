// The bank: every rule about bets, money, drinks and places. No screen code, so it can be tested in Node.
import { RACERS } from './cards.js';

export { RACERS };
export const RACES = 3;
export const PER_PLAYER = 2;
export const MIN = 3, MAX = 8; // players
export const STACKS = [...RACERS, 'Y', 'N'];
export const TIERS = ['Top', 'Middle', 'Bottom'];
export const isRacer = (stack) => RACERS.includes(stack);

const SIDE_BETS = [
  'Will ♦ finish in the bottom two?', 'Will ♥ finish in the bottom two?', 'Will ♣ finish in the bottom two?', 'Will ♠ finish in the bottom two?',
  'Will two racers be down at once?', 'Will two racers be on 13 at once?', 'Will any racer go out?', 'Will anyone fall while already down?',
  'Will anyone go off the side or back, or get swept up?', 'Will two racers stop on the same space?', 'Will anyone crawl on 11, 12 or 13?', 'Will 11, 12 and 13 be empty when the winner finishes?',
];
const REWORDED = { // settings saved before these questions were reworded
  'Will two racers be on row 13 at once?': 'Will two racers be on 13 at once?',
  'Will anyone crawl in the last three rows?': 'Will anyone crawl on 11, 12 or 13?',
  'Will the last three rows be empty behind the winner?': 'Will 11, 12 and 13 be empty when the winner finishes?',
  'Will anyone be knocked out?': 'Will anyone fall while already down?',
  'Will anyone go off the side or back?': 'Will anyone go off the side or back, or get swept up?',
  'Will anyone go off the side or back, or out with a sheet?': 'Will anyone go off the side or back, or get swept up?',
};
const RENAMED = { Glint: 'Shandy', Brass: 'Rumba', Stout: 'Tallboy', Tock: 'Nightcap' }; // the racers' first names

export const DEFAULTS = {
  names: { D: 'Shandy', H: 'Rumba', C: 'Tallboy', S: 'Nightcap' },
  cash: { auction: 30, free: 10 },
  cap: 4, // the most fingers anyone drinks in one race
  money: {
    // [1st, 2nd, 3rd, 4th]
    racer: [
      { safe: [10, 7, 5, 0], risky: [15, 5, 2, 0] },
      { safe: [7, 5, 3, 0], risky: [11, 3, 1, 0] },
      { safe: [5, 3, 2, 0], risky: [8, 2, 0, 0] },
    ],
    // [right, wrong]
    side: [
      { safe: [10, 0], risky: [15, -5] },
      { safe: [7, 0], risky: [12, -5] },
      { safe: [5, 0], risky: [10, -5] },
    ],
  },
  // Above zero: fingers to give out. Below zero: fingers to drink. Safe is a 1-finger bet, risky is 2.
  // Win and you give out what you bet, plus one if you were first in. Come last and you drink it.
  drinks: {
    racer: [
      { safe: [2, 0, 0, -1], risky: [3, 0, 0, -2] },
      { safe: [1, 0, 0, -1], risky: [2, 0, 0, -2] },
      { safe: [1, 0, 0, -1], risky: [2, 0, 0, -2] },
    ],
    side: [
      { safe: [1, -1], risky: [2, -2] },
      { safe: [1, -1], risky: [2, -2] },
      { safe: [1, -1], risky: [2, -2] },
    ],
  },
  // ♦ ♥ ♣ ♠ are swapped for the racers' names on screen
  bets: SIDE_BETS,
};

/** Saved settings with anything missing or malformed filled in from the standard ones. */
export function completeRules(saved) {
  const fit = (std, got) => {
    if (typeof std[0] === 'string' && typeof std === 'object') return Array.isArray(got) && got.length && got.every((x) => typeof x === 'string') ? [...got] : [...std];
    if (typeof std === 'object') {
      const parts = Object.keys(std).map((k) => [k, typeof std[k] === 'object' ? fit(std[k], got?.[k]) : typeof got?.[k] === typeof std[k] ? got[k] : std[k]]);
      return Array.isArray(std) ? parts.map(([, v]) => v) : Object.fromEntries(parts);
    }
    return std;
  };
  const rules = fit(DEFAULTS, saved);
  rules.bets = rules.bets.length < RACES ? [...DEFAULTS.bets] : rules.bets.map((x) => REWORDED[x] ?? x);
  for (const r of RACERS) rules.names[r] = RENAMED[rules.names[r]] ?? rules.names[r];
  return rules;
}

export const faceUpCards = (players) => 14 - players; // plus the four 2s and one secret card each = 18

const clone = (x) => JSON.parse(JSON.stringify(x));

/** opts: mode 'shout' | 'draft' | 'auction', stakes 'drinks' | 'money' */
export function newGame(names, { mode, stakes }, rules, random = Math.random) {
  const deck = rules.bets.map((_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return {
    mode, stakes, race: 1, stage: 'intro', bets: deck.slice(0, RACES),
    form: [], // each finished race's places
    players: names.map((name) => newPlayer(name, { mode, stakes }, rules)),
    ...freshRace(),
  };
}
const startCash = (s, rules) => (s.stakes === 'drinks' ? 0 : rules.cash[s.mode === 'auction' ? 'auction' : 'free']); // drinks: a score, from 0
const newPlayer = (name, s, rules) => ({ name, cash: startCash(s, rules), drunk: 0, gave: 0, hits: 0 }); // hits: bets that paid
const freshRace = () => ({ tickets: [], lot: null, queue: null, call: null, sweeps: 0, results: [], answer: null, paid: null, load: null, gives: null });

// ---- reading the state ----
export const count = (s, p) => s.tickets.filter((t) => t.p === p).length;
export const sold = (s, stack) => s.tickets.filter((t) => t.stack === stack).length; // also the tier of the next ticket
export const turnOrder = (s) => s.players.map((_, i) => (i + s.race - 1) % s.players.length);
export const bookFull = (s) => s.players.every((_, p) => count(s, p) >= PER_PLAYER);
export const canClose = (s) => bookFull(s) || (s.mode === 'shout' && s.tickets.length > 0); // sitting out is allowed
export const betOn = (s, stack, p) => s.tickets.findIndex((t) => t.stack === stack && t.p === p);
export const undoubled = (s) => s.players.map((_, p) => p).filter((p) => count(s, p) && !s.tickets.some((t) => t.p === p && t.double));
export const canBuy = (s, p, price) => count(s, p) < PER_PLAYER && (!price || s.players[p].cash >= price); // free is free, even with a score below zero
export const topBid = (s) => s.lot?.buyer != null ? s.players[s.lot.buyer].cash
  : Math.max(0, ...s.players.filter((_, p) => count(s, p) < PER_PLAYER).map((x) => x.cash));

/** Places from the order things happened. Finishers fill from 1st down, racers that go out fill from
 *  4th up, and racers out at the same moment all take the lowest of their places. */
export function places(results) {
  const out = {};
  let hi = 1, lo = 4;
  for (let i = 0; i < results.length;) {
    if (results[i].how === 'home') { out[results[i++].r] = hi++; continue; }
    let k = i + 1;
    while (k < results.length && results[k].tied) k++;
    for (let j = i; j < k; j++) out[results[j].r] = lo;
    lo -= k - i;
    i = k;
  }
  if (results.length === 3) out[RACERS.find((r) => !(r in out))] = hi; // last one running
  return out;
}
export const raceOver = (s) => s.results.length >= 3;
export const unplaced = (s) => RACERS.filter((r) => !s.results.some((x) => x.r === r));
/** Racers that could have gone out at the same moment as the last one. */
export const canTie = (s) => (s.results.at(-1)?.how === 'out' ? unplaced(s) : []);

/** The side bets that the places alone settle: true, false, or null when somebody had to be watching. */
export function settled(s, text) {
  const suit = text.match(/^Will ([♦♥♣♠])\uFE0E? finish in the bottom two\?$/)?.[1];
  if (!raceOver(s)) return null;
  if (suit) return places(s.results)[{ '♦': 'D', '♥': 'H', '♣': 'C', '♠': 'S' }[suit]] >= 3;
  return text === 'Will any racer go out?' ? s.results.some((x) => x.how === 'out') : null;
}

/** Whoever can still be given a finger by the next giver. */
export const canTake = (s, rules) => s.players.map((_, p) => p).filter((p) => s.gives?.length && p !== s.gives[0].p && s.load[p] < rules.cap);

/** Dollars, or fingers: above zero to give out, below zero to drink. */
export function value(t, s, rules) {
  const table = rules[s.stakes];
  const row = isRacer(t.stack)
    ? table.racer[t.tier][t.side][places(s.results)[t.stack] - 1]
    : table.side[t.tier][t.side][(t.stack === 'Y') === s.answer ? 0 : 1];
  return row * (t.double ? 2 : 1);
}
export const standings = (s) => s.players
  .map((x, p) => ({ ...x, p }))
  .sort((a, b) => b.cash - a.cash || a.p - b.p)
  .map((x, _, all) => ({ ...x, rank: all.findIndex((y) => y.cash === x.cash) + 1 }));

/** End-of-night prizes: who had the most of something, or null when nobody had any. */
export const most = (s, what) => {
  const n = Math.max(...s.players.map((x) => x[what] ?? 0));
  return n > 0 ? { n, names: s.players.filter((x) => x[what] === n).map((x) => x.name) } : null;
};
export const backers = (s, stack) => s.tickets.filter((t) => t.stack === stack).map((t) => s.players[t.p].name);

// ---- changing the state ----
/** Returns the next state, or null when the action isn't allowed right now. Never edits `prev`. */
export function act(prev, a, rules) {
  const s = clone(prev);
  const in_ = (stage) => s.stage === stage;
  switch (a.t) {
    case 'players': { // before a race: people join, leave or fix a name. list: [{ p: their old number, or null if new, name }]
      const list = Array.isArray(a.list) ? a.list : [], old = list.map((x) => x.p).filter((p) => p != null);
      const called = list.map((x) => String(x.name ?? '').trim());
      if (!in_('intro') || list.length < MIN || list.length > MAX || called.includes('')) return null;
      if (new Set(called.map((x) => x.toLowerCase())).size < list.length) return null;
      if (new Set(old).size < old.length || !old.every((p) => s.players[p])) return null;
      const next = list.map((x, i) => (x.p == null ? { ...newPlayer(called[i], s, rules), since: s.race } : { ...s.players[x.p], name: called[i] }));
      if (JSON.stringify(next) === JSON.stringify(s.players)) return null;
      s.players = next;
      return s;
    }
    case 'openBook':
      if (!in_('intro')) return null;
      s.stage = 'bets';
      if (s.mode === 'draft') s.queue = [...turnOrder(s), ...turnOrder(s).reverse()];
      if (s.mode === 'shout') s.call = RACERS[s.race - 1];
      return s;
    case 'call':
      if (!in_('bets') || s.mode !== 'shout' || !STACKS.includes(a.stack) || s.call === a.stack) return null;
      s.call = a.stack;
      return s;
    case 'bet': { // shout: tap a new bet to place it, the other size to change it, the same one to take it off
      if (!in_('bets') || s.mode !== 'shout' || !STACKS.includes(a.stack) || !s.players[a.p] || !['safe', 'risky'].includes(a.side)) return null;
      const i = betOn(s, a.stack, a.p), had = s.tickets[i];
      if (!had) {
        if (sold(s, a.stack) >= TIERS.length || count(s, a.p) >= PER_PLAYER) return null;
        s.tickets.push({ p: a.p, stack: a.stack, tier: sold(s, a.stack), side: a.side, price: 0, double: false });
      } else if (had.side !== a.side) had.side = a.side;
      else {
        s.tickets.splice(i, 1);
        for (const t of s.tickets) if (t.stack === a.stack && t.tier > had.tier) t.tier--; // everyone behind moves up
      }
      return s;
    }
    case 'lot':
      if (!in_('bets') || s.mode === 'shout' || bookFull(s) || !STACKS.includes(a.stack) || sold(s, a.stack) >= TIERS.length) return null;
      if (s.queue) s.lot = { stack: a.stack, price: 0, buyer: s.queue[0] };
      else if (topBid({ ...s, lot: null }) < 1) return null;
      else s.lot = { stack: a.stack, price: 1, buyer: null };
      return s;
    case 'putBack':
      if (!s.lot) return null;
      s.lot = null;
      return s;
    case 'price': {
      if (!s.lot || s.queue) return null;
      const price = Math.min(topBid(s), Math.max(1, Math.trunc(a.value)));
      if (!Number.isFinite(price) || price === s.lot.price) return null;
      s.lot.price = price;
      return s;
    }
    case 'buyer':
      if (!s.lot || s.queue) return null;
      if (s.lot.buyer === a.p) s.lot.buyer = null;
      else if (s.players[a.p] && canBuy(s, a.p, s.lot.price)) s.lot.buyer = a.p;
      else return null;
      return s;
    case 'sell': {
      if (!s.lot || s.lot.buyer == null || !['safe', 'risky'].includes(a.side)) return null;
      const { stack, price, buyer } = s.lot;
      if (!canBuy(s, buyer, price)) return null;
      s.players[buyer].cash -= price;
      s.tickets.push({ p: buyer, stack, tier: sold(s, stack), side: a.side, price, double: false });
      s.lot = null;
      if (s.queue) s.queue.shift();
      return s;
    }
    case 'quiet': { // nobody is bidding: whoever is short picks free tickets, in turn order
      if (!in_('bets') || s.mode !== 'auction' || s.queue || bookFull(s)) return null;
      s.lot = null;
      s.queue = [];
      const need = s.players.map((_, p) => PER_PLAYER - count(s, p));
      while (need.some((n) => n > 0)) for (const p of turnOrder(s)) if (need[p]-- > 0) s.queue.push(p);
      return s;
    }
    case 'closeBook':
      if (!in_('bets') || !canClose(s)) return null;
      s.stage = s.race === RACES ? 'double' : 'secret';
      return s;
    case 'double': {
      const t = s.tickets[a.i];
      if (!in_('double') || !t || t.double) return null;
      for (const x of s.tickets) if (x.p === t.p) x.double = x === t;
      return s;
    }
    case 'doublesDone':
      if (!in_('double') || undoubled(s).length) return null;
      s.stage = 'secret';
      return s;
    case 'start':
      if (!in_('secret')) return null;
      s.stage = 'race';
      return s;
    case 'sweep': // the race deck has run out, so the porter takes the back of the board
      if (!in_('race') || raceOver(s)) return null;
      s.sweeps = (s.sweeps ?? 0) + 1;
      return s;
    case 'result':
      if (!in_('race') || !unplaced(s).includes(a.r) || !['home', 'out'].includes(a.how)) return null;
      if (a.tied ? a.how !== 'out' || !canTie(s).includes(a.r) : raceOver(s)) return null;
      s.results.push({ r: a.r, how: a.how, tied: !!a.tied });
      return s;
    case 'answer':
      if (!in_('race') || typeof a.v !== 'boolean' || s.answer === a.v) return null;
      s.answer = a.v;
      return s;
    case 'pay':
      if (!in_('race') || !raceOver(s) || s.answer === null) return null;
      s.paid = s.players.map((x, p) => {
        const won = s.tickets.filter((t) => t.p === p).reduce((sum, t) => sum + value(t, s, rules), 0), before = x.cash;
        x.hits = (x.hits ?? 0) + s.tickets.filter((t) => t.p === p && value(t, s, rules) > 0).length;
        x.cash = s.stakes === 'drinks' ? before + won : Math.max(0, before + won); // nobody goes below $0
        return { before, won, after: x.cash };
      });
      s.form = [...(s.form ?? []), places(s.results)];
      if (s.stakes === 'money') { s.stage = 'payout'; return s; }
      // Two bets make one total, so winnings cancel your own drinks before you give any out.
      s.load = s.paid.map((x) => Math.min(rules.cap, Math.max(0, -x.won)));
      s.gives = turnOrder(s).filter((p) => s.paid[p].won > 0).map((p) => ({ p, left: s.paid[p].won }));
      s.stage = 'give';
      return handOut(s, rules);
    case 'give': // the next winner hands one finger to a.p
      if (!in_('give') || !canTake(s, rules).includes(a.p)) return null;
      s.load[a.p]++;
      s.players[s.gives[0].p].gave = (s.players[s.gives[0].p].gave ?? 0) + 1;
      if (!--s.gives[0].left) s.gives.shift();
      return handOut(s, rules);
    case 'mercy': // the next winner lets everyone off the rest
      if (!in_('give')) return null;
      s.gives.shift();
      return handOut(s, rules);
    case 'next':
      if (!in_('payout')) return null;
      if (s.race === RACES) { s.stage = 'final'; return s; }
      return { ...s, ...freshRace(), race: s.race + 1, stage: 'intro' };
    default:
      return null;
  }
}

/** Skips winners with nobody left to give to. When all are done, the round is drunk and the race is settled. */
function handOut(s, rules) {
  while (s.gives.length && !canTake(s, rules).length) s.gives.shift();
  if (!s.gives.length) {
    s.players.forEach((x, p) => { x.drunk += s.load[p]; });
    s.stage = 'payout';
  }
  return s;
}

// ---- the running game: state plus everything needed to undo it ----
export const open = (state, rules) => ({ v: 2, rules, state, past: [], last: '' });

/** Applies an action. Price taps in a row count as one step, so Undo takes back the whole bid. */
export function play(game, a) {
  const next = act(game.state, a, game.rules);
  if (!next) return game;
  if (a.t === 'call') return { ...game, state: next }; // only turns the page, so there's nothing to undo
  const sameBid = a.t === 'price' && game.last === 'price';
  return { ...game, state: next, past: sameBid ? game.past : [...game.past, game.state], last: a.t };
}
export const undo = (game) => (game.past.length
  ? { ...game, state: game.past.at(-1), past: game.past.slice(0, -1), last: '' }
  : game);
