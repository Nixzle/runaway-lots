import * as E from './engine.js';
import { RANKS, GUIDE, LOOKUP, BACK, CAST } from './cards.js';
import { yesNo, suit, icon } from './art.js';
import { PICS } from './pics.js';

const GAME = 'runaway-lots:game2', LAST = 'runaway-lots:last2', PREFS = 'runaway-lots:prefs2';
const $app = document.getElementById('app');
const $sheet = document.getElementById('sheet');
const $live = document.getElementById('live');
const { MIN, MAX } = E;
const oneFile = 'oneFile' in document.documentElement.dataset; // the single-file copy, opened in a viewer app

// ---- saving: everything is written after every tap ----
let saveFailed = false;
function save(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    saveFailed = false;
  } catch { saveFailed = true; }
}
function load(key) {
  let raw = null;
  try {
    raw = localStorage.getItem(key);
    return raw && JSON.parse(raw);
  } catch {
    if (raw) save(`${key}:unreadable`, raw); // keep it rather than overwrite it
    return null;
  }
}
const copy = (x) => JSON.parse(JSON.stringify(x));
const stored = load(PREFS);
const prefs = {
  players: stored?.players?.length >= MIN ? stored.players.slice(0, MAX).map(String) : ['', '', '', ''],
  stakes: stored?.stakes === 'money' ? 'money' : 'drinks',
  mode: ['draft', 'auction'].includes(stored?.mode) ? stored.mode : 'shout',
  letters: stored?.letters === 'plain' ? 'plain' : 'pixel',
  sound: stored?.sound !== false,
  rules: E.completeRules(stored?.rules),
};
const loadGame = (key) => {
  const g = load(key);
  return g?.v === 2 && g.state && Array.isArray(g.past) ? { ...g, rules: E.completeRules(g.rules) } : null;
};
let game = loadGame(GAME);
let last = loadGame(LAST);
let setupError = null;

// ---- words ----
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cash = (n) => `${n < 0 ? '−' : ''}$${Math.abs(n)}`;
const gain = (n) => `${n > 0 ? '+' : ''}${cash(n)}`;
const ORD = ['', '1st', '2nd', '3rd', '4th'];
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const nameOf = (stack) => (E.isRacer(stack) ? game.rules.names[stack] : stack === 'Y' ? 'Yes' : 'No');
const drinking = () => game.state.stakes === 'drinks';
const fingers = (n) => plural(n, 'finger');
const size = (side) => (drinking() ? (side === 'safe' ? '1 finger' : '2 fingers') : side === 'safe' ? 'Safe' : 'Risky');
const worth = (v) => (!drinking() ? cash(v) : v > 0 ? `Give ${v}` : v < 0 ? `Drink ${-v}` : '0');
const player = (p) => game.state.players[p].name;
const GLYPH = { '♦': 'D', '♥': 'H', '♣': 'C', '♠': 'S' };
const pips = (x) => esc(x).replace(/([♦♥♣♠])\uFE0E?/g, (_, g) => suit(GLYPH[g]));
const question = (s) => game.rules.bets[s.bets[s.race - 1]].replace(/[♦♥♣♠]\uFE0E?/g, (g) => game.rules.names[GLYPH[g[0]]]);
const seat = (tier) => (game.state.mode === 'shout' ? `${ORD[tier + 1]} in` : `${E.TIERS[tier].toLowerCase()} ticket`);
const ticketName = (t) => `${nameOf(t.stack)}, ${seat(t.tier)}`;
const bet = (t) => `${ticketName(t)}, ${size(t.side).toLowerCase()}`;
const attr = (a) => `data-do="${esc(JSON.stringify(a))}"`;

// ---- sound: a few square-wave notes, made on the phone. The ring switch mutes it, and so does the button ----
const TUNES = { // [pitch, length in seconds]; 0 is a rest
  tap: [[520, 0.03]], off: [[330, 0.05], [220, 0.07]], bet: [[523, 0.05], [784, 0.07]], sell: [[180, 0.05], [0, 0.04], [140, 0.12]], drink: [[392, 0.05], [330, 0.05], [262, 0.08]],
  home: [[523, 0.09], [659, 0.09], [784, 0.09], [1047, 0.22]], out: [[294, 0.12], [262, 0.12], [233, 0.12], [175, 0.28]], sweep: [[150, 0.06], [0, 0.05], [130, 0.06], [0, 0.05], [110, 0.12]],
  go: [[392, 0.1], [392, 0.1], [392, 0.1], [523, 0.3]], win: [[523, 0.1], [523, 0.1], [523, 0.1], [659, 0.2], [523, 0.1], [659, 0.1], [784, 0.4]],
};
const HEARD = { bet: 'bet', sell: 'sell', sweep: 'sweep', give: 'drink', start: 'go', undo: 'off' };
let audio = null;
function play(name) {
  if (!prefs.sound || !TUNES[name]) return;
  try {
    audio ??= new (window.AudioContext ?? window.webkitAudioContext)();
    audio.resume?.();
    let at = audio.currentTime + 0.01;
    for (const [pitch, long] of TUNES[name]) {
      if (pitch) {
        const note = audio.createOscillator(), loud = audio.createGain();
        note.type = 'square'; note.frequency.value = pitch;
        loud.gain.setValueAtTime(0.05, at); loud.gain.linearRampToValueAtTime(0.0001, at + long);
        note.connect(loud).connect(audio.destination); note.start(at); note.stop(at + long);
      }
      at += long;
    }
  } catch { /* no sound on this phone: the game doesn't need it */ }
}

// ---- pieces ----
const px = (key, cls = '') => { const p = PICS[key]; return `<img class="px ${cls}" src="${p.src}" width="${p.w * 2}" height="${p.h * 2}" alt="" draggable="false">`; };
/** A pint with n of the most anyone drinks in it. Never looks empty when there's something to drink. */
const glass = (n, full) => px(`pint${n ? Math.max(1, Math.round(4 * Math.min(1, n / full))) : 0}`, 'glass');
/** A character on its feet. Both steps of the run are there, and .run swaps between them. */
const runner = (id, cls = '') => `<span class="runner ${cls}">${px(`${id}0`, 'step0')}${px(`${id}1`, 'step1')}</span>`;
const face = (stack) => (E.isRacer(stack) ? px(`${stack}face`) : yesNo(stack));
const tint = (stack) => `--c:var(--${stack});--c2:var(--${stack}2)`;
const go = (label, a, ready = true) => `<button class="go" ${attr(a)} ${ready ? '' : 'disabled'}>${label}</button>`;
const pressed = (on) => `aria-pressed="${!!on}"`;
const parade = (cls = '') => `<div class="gallery ${cls}" aria-hidden="true"><div class="convoy">${['porter', 'C', 'S', 'H', 'D'].map((id) => runner(id, 'run')).join('')}</div></div>`;

// People are always cream name tags. Racers are always their own colour with their suit. Nothing else uses either.
const mark = (stack) => (E.isRacer(stack) ? suit(stack) : stack === 'Y' ? icon.yes : icon.no);
const racer = (stack) => `<span class="racer ${E.isRacer(stack) ? '' : 'yn'}" style="${tint(stack)}">${mark(stack)}<b>${esc(nameOf(stack))}</b></span>`;
const tags = (names) => `<span class="tags">${names.map((x) => `<span class="nametag">${esc(x)}</span>`).join('')}</span>`;
const betsOf = (s, p) => s.tickets.filter((t) => t.p === p);
const amount = (side) => (drinking() ? (side === 'safe' ? '1' : '2') : size(side));
/** The two bets each person gets, as little coloured tickets. An empty box is a bet still to place. */
const slots = (s, p) => `<span class="slots">${Array.from({ length: E.PER_PLAYER }, (_, i) => betsOf(s, p)[i]).map((t) => (t
  ? `<span class="chip ${E.isRacer(t.stack) ? '' : 'yn'}" style="${tint(t.stack)}">${mark(t.stack)}${amount(t.side)}</span>` : '<span class="chip empty"></span>')).join('')}</span>`;
const spoken = (s, p) => `${player(p)}, ${betsOf(s, p).map((t) => `${nameOf(t.stack)} ${size(t.side)}`).join(', ') || 'no bets yet'}`;
const person = (s, p, corner = '') => `<span class="top"><b>${esc(player(p))}</b>${corner}</span>${slots(s, p)}`;

const payTable = (stack) => game.rules[game.state.stakes][E.isRacer(stack) ? 'racer' : 'side'];
function stacks(s, open) {
  return `<div class="stacks">${E.STACKS.map((stack) => {
    const tier = E.sold(s, stack), left = tier < E.TIERS.length;
    const pays = left && payTable(stack)[tier];
    return `<button class="stack" style="${tint(stack)}" ${attr({ t: 'lot', stack })} ${left && open ? '' : 'disabled'}>
      <span class="lot">${face(stack)}</span>
      <span><span class="name">${esc(nameOf(stack))} ${suit(stack)}</span>
      ${left ? `<span class="pays">${E.TIERS[tier]}<br>${['safe', 'risky'].map((x) => `${drinking() ? '' : `${size(x)} `}<b>${worth(pays[x][0])}</b>`).join(drinking() ? ' or ' : '<br>')}</span>` : '<span class="pays">Sold out</span>'}</span>
      ${tier ? tags(E.backers(s, stack)) : ''}</button>`;
  }).join('')}</div>`;
}

function paddle(s, p, button) {
  const inside = person(s, p, `<span>${cash(s.players[p].cash)}</span>`);
  return `<li>${button
    ? `<button class="person" ${attr({ t: 'buyer', p })} ${pressed(s.lot.buyer === p)} ${E.canBuy(s, p, s.lot.price) ? '' : 'disabled'} aria-label="${esc(spoken(s, p))}, ${cash(s.players[p].cash)}">${inside}</button>`
    : `<div class="person">${inside}</div>`}</li>`;
}
const paddles = (s, buttons) => `<ul class="people">${s.players.map((_, p) => paddle(s, p, buttons)).join('')}</ul>`;

/** What a ticket pays. Rows where nothing happens are left out. */
function odds(stack, tier) {
  const pays = payTable(stack)[tier], racing = E.isRacer(stack);
  const names = racing ? (drinking() ? ['Wins', '2nd', '3rd', 'Last'] : ORD.slice(1)) : ['Right', 'Wrong'];
  const rows = names.map((_, i) => i).filter((i) => !drinking() || pays.safe[i] || pays.risky[i]);
  return `<table class="odds"><thead><tr><th><span class="unseen">Result</span></th>${['safe', 'risky'].map((x) => `<th scope="col" class="${x}">${size(x)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((i) => `<tr><th scope="row">${names[i]}</th>${['safe', 'risky'].map((x) => `<td>${worth(pays[x][i])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
/** The lot on the block: the racer under a spotlight, beside what a bet on it pays. */
const form = (s, stack) => ((s.form ?? []).length && E.isRacer(stack) ? `<p class="form">Tonight: ${s.form.map((x) => ORD[x[stack]]).join(', ')}</p>` : '');
const block = (s, stack, line, extra = '') => `<section class="block" style="${tint(stack)}"><div class="spot">${E.isRacer(stack) ? runner(stack, 'idle') : yesNo(stack)}</div>
    <div class="slip"><p class="line"><span>${line}</span>${extra}</p>${E.isRacer(stack) ? '' : `<p>${esc(question(s))}</p>`}${E.sold(s, stack) < E.TIERS.length ? odds(stack, E.sold(s, stack)) : ''}${form(s, stack)}</div></section>`;
const tag = (s) => block(s, s.lot.stack, `${esc(nameOf(s.lot.stack))} ${suit(s.lot.stack)}, ${E.TIERS[E.sold(s, s.lot.stack)].toLowerCase()}`, `<button class="put" ${attr({ t: 'putBack' })}>Put back</button>`);

/** What a bet does, in a sentence. Payouts somebody has changed get the full table instead. */
function terms(s, stack, tier) {
  const kind = E.isRacer(stack) ? 'racer' : 'side';
  if (drinking() && JSON.stringify(payTable(stack)) === JSON.stringify(E.DEFAULTS.drinks[kind])) {
    return `<p class="hint">${E.isRacer(stack) ? `If ${esc(nameOf(stack))} wins, give out what you bet. 1st in gives 1 extra. If it comes last, drink what you bet.` : `If the answer’s ${nameOf(stack)}, give out what you bet. If not, drink it.`}</p>`;
  }
  return tier < E.TIERS.length ? `<div class="slip"><p>${ORD[tier + 1]} in gets</p>${odds(stack, tier)}</div>` : '';
}

/** Hands up: call a racer, then tap the name of whoever wants in. Each tap is a finger. */
function shout(s) {
  const stack = s.call, at = E.STACKS.indexOf(stack), taken = E.sold(s, stack), full = taken >= E.TIERS.length, done = E.bookFull(s);
  const next = [...E.STACKS.slice(at + 1), ...E.STACKS.slice(0, at)].find((k) => E.sold(s, k) < E.TIERS.length);
  const short = s.players.filter((_, p) => E.count(s, p) < E.PER_PLAYER).map((x) => x.name);
  const tile = (x, p) => {
    const t = s.tickets[E.betOn(s, stack, p)], can = t || (!full && E.count(s, p) < E.PER_PLAYER);
    return `<li><button class="person" data-k="who ${p}" ${attr({ t: 'bet', stack, p, side: t?.side === 'safe' ? 'risky' : 'safe' })} ${pressed(t)} ${can ? '' : 'disabled'} aria-label="${esc(spoken(s, p))}">${person(s, p, t ? `<span>${ORD[t.tier + 1]} in</span>` : '')}</button></li>`;
  };
  const seat = (t) => `<li><span class="big">${ORD[t.tier + 1]}</span><span class="nametag">${esc(player(t.p))}</span><span>${size(t.side)}</span>
      <button ${attr({ t: 'bet', stack, p: t.p, side: t.side })} aria-label="Take ${esc(player(t.p))} off ${esc(nameOf(stack))}">${icon.close}</button></li>`;
  const racing = E.isRacer(stack);
  return {
    head: racing ? `<span>Who wants <span class="keep">${suit(stack)} ${esc(nameOf(stack))}?</span></span>` : `<span><small>${esc(question(s))}</small>Who says ${nameOf(stack)}?</span>`,
    body: `<div class="calls" role="group" aria-label="Call a different one">${E.STACKS.map((k) => {
      const left = E.TIERS.length - E.sold(s, k);
      return `<button style="${tint(k)}" ${attr({ t: 'call', stack: k })} ${pressed(k === stack)} aria-label="${esc(nameOf(k))}, ${left ? `${left} left` : 'full'}">${face(k)}<span class="what">${E.isRacer(k) ? suit(k) : nameOf(k)}</span><span class="seats">${'<i></i>'.repeat(3 - left)}${'<i class="free"></i>'.repeat(left)}</span></button>`;
    }).join('')}</div>
      <p class="how">${done ? 'Everyone has two bets.' : full ? `${esc(nameOf(stack))} is full. Go to the next one.` : `<b>Tap who’s in.</b> ${drinking() ? 'Twice for 2 fingers.' : 'Twice for risky.'}`}</p>
      <ul class="people">${s.players.map(tile).join('')}</ul>
      <section class="on" style="${tint(stack)}"><h2>Bets on ${racing ? suit(stack) : ''} ${esc(nameOf(stack))}<span>${taken} of ${E.TIERS.length}</span></h2>
        ${taken ? `<ol>${s.tickets.filter((t) => t.stack === stack).sort((a, b) => a.tier - b.tier).map(seat).join('')}</ol>` : '<p>Nobody yet. The first three hands up are in.</p>'}
        ${terms(s, stack, taken)}${form(s, stack)}</section>
      ${s.tickets.length && !done ? `<button class="plain" ${attr({ t: 'closeBook' })}>Stop taking bets<small>Still to bet: ${esc(list(short))}</small></button>` : ''}
      <p class="hint">Too close to call? Fewest bets goes first, then lowest score. Whoever holds the phone goes last.</p>`,
    main: done ? go('Close the betting', { t: 'closeBook' }) : next ? go(`Next: ${E.isRacer(next) ? suit(next) : ''} ${esc(nameOf(next))}`, { t: 'call', stack: next }) : '',
  };
}

const lastSale = (s) => {
  const t = s.tickets.at(-1);
  return t ? `<p class="last"><span class="stamp ${fresh === 'sell' ? 'slam' : ''}">Sold</span><span>${racer(t.stack)} ${size(t.side).toLowerCase()} to <span class="nametag">${esc(player(t.p))}</span>${t.price ? ` for <b>$${t.price}</b>` : ''}</span></p>` : '';
};
const hammer = (ready) => `<div class="row hammer">
  <button class="safe" ${attr({ t: 'sell', side: 'safe' })} ${ready ? '' : 'disabled'}>Sold, ${size('safe').toLowerCase()}</button>
  <button class="risky" ${attr({ t: 'sell', side: 'risky' })} ${ready ? '' : 'disabled'}>Sold, ${size('risky').toLowerCase()}</button></div>`;

const ranks = (s) => `<ol class="ranks">${E.standings(s).map((x) => `<li class="${s.stage === 'final' && x.rank === 1 ? 'won' : ''}"><span class="big">${s.stage === 'final' && x.rank === 1 ? icon.crown : x.rank}</span><span><span class="nametag">${esc(x.name)}</span>${s.stakes === 'drinks' ? `<small>Drank ${fingers(x.drunk)}</small>` : ''}</span><span class="big">${s.stakes === 'drinks' ? score(x.cash) : cash(x.cash)}</span></li>`).join('')}</ol>`;
const score = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const leaders = (s) => { const top = E.standings(s).filter((x) => x.rank === 1); return top.length > 2 ? 'It’s level at the top' : `${list(top.map((x) => x.name))} ${top.length > 1 ? 'lead' : 'leads'}`; };
/** End-of-night prizes. Left out when nobody earned one, or half the room did. */
const prizes = (s) => [
  ['hits', 'Sharpest eye', (n) => `${plural(n, 'bet')} paid off`], ...(s.stakes === 'drinks' ? [['gave', 'Most generous', (n) => `gave out ${fingers(n)}`], ['drunk', 'Thirstiest', (n) => `${fingers(n)}. Get them a water`]] : []),
].map(([what, title, says]) => [title, says, E.most(s, what)]).filter(([, , x]) => x && x.names.length < 3)
  .map(([title, says, x]) => `<li><b>${title}: ${esc(list(x.names))}</b><span>${says(x.n)}</span></li>`).join('');
const lineup = () => `<div class="lineup">${E.RACERS.map((r) => `<label style="${tint(r)}"><span class="pic">${face(r)}</span><span class="tab">${suit(r)}</span><input data-name="${r}" value="${esc(prefs.rules.names[r])}" maxlength="10" autocomplete="off" spellcheck="false" aria-label="Name of the ${SUIT_WORD[r]} racer" aria-describedby="names-error"></label>`).join('')}</div>
    <p class="warn" id="names-error" role="alert" hidden>Another racer has that name. Each one needs its own.</p>`;

// ---- one screen per stage: each returns a title, a body and the main button ----
let pick = null; // the card being looked up during a race
const SCREENS = {
  intro(s) {
    const n = s.players.length, first = E.turnOrder(s)[0], cast = `<span class="lineup">${E.RACERS.map((r) => `<span style="${tint(r)}"><span class="pic">${face(r)}</span><span class="tab">${suit(r)}</span><b>${esc(nameOf(r))}</b></span>`).join('')}</span>`;
    const step = (big, text) => `<li><b class="big">${big}</b><span>${text}</span></li>`;
    const newcomers = s.race > 1 ? s.players.filter((x) => x.since === s.race).map((x) => x.name) : [];
    return {
      title: 'Set the table',
      body: `${newcomers.length ? `<p class="ask">New this race: ${esc(list(newcomers))}. Give them 2 cards from the spare pile first.</p>` : ''}<ol class="steps">
        ${s.race === 1
    ? step(4, 'twos go face up on the table. They’re in every race')
      + step(3, 'cards to each player, kept secret')
      + step(E.faceUpCards(n), 'more cards go face up with the twos. Sort them by suit')
      + step(13, 'spare cards go in a line, face down. That’s the track. Turn up 1, 8 and 13: the stars')
      + step(4, 'more go side by side across the far end. They’re the finish, and mark the four lanes')
      + step(4, `racers stand next to card 3, one in each lane, facing the finish. Mark each with its suit, in this order:${cast}`)
    : step(13, 'cards back in the track, with 1, 8 and 13 face up')
      + step(4, `racers back next to card 3, standing up and facing the finish:${cast}`)
      + step(4, 'twos come out of the race deck. Shuffle the rest')
      + step(1, 'card from it to each player, so everyone holds 3')
      + step(E.faceUpCards(n), 'cards are left. Lay them face up with the twos, by suit')}</ol>
        <section class="ask"><h2>This race’s side bet</h2><p class="q">${esc(question(s))}</p></section>
        ${s.race === 1 ? '<p class="hint">Race anything that stands up, falls over and has a front, like toys or corks with faces. No jokers? Play without them.</p>' : ''}
        ${drinking() && s.race > 1 ? '<p class="hint">Water round: a glass each before this race.</p>' : ''}
        ${s.mode === 'shout' ? '' : `<p class="hint">${esc(player(first))} is first in turn order.</p>`}
        <button class="plain" data-ui="roster">Someone joining, leaving or misspelt?</button>`,
      main: go({ shout: 'Take the bets', draft: 'Start picking', auction: 'Open the bidding' }[s.mode], { t: 'openBook' }),
    };
  },
  bets(s) {
    if (s.mode === 'shout') return shout(s);
    if (E.bookFull(s)) return { title: 'Everyone has two bets', body: lastSale(s) + holders(s), main: go('Close the betting', { t: 'closeBook' }) };
    if (s.queue) {
      const [now, ...later] = s.queue;
      if (s.lot) return { title: `${player(now)}: ${size('safe').toLowerCase()} or ${size('risky').toLowerCase()}?`, body: tag(s), main: hammer(true).replaceAll('Sold, ', 'Take it ') };
      return {
        title: `${player(now)} picks a bet`,
        body: `${lastSale(s)}<p class="hint">${later.length ? `Next: ${esc(later.slice(0, 4).map(player).join(', '))}${later.length > 4 ? '…' : ''}` : 'Last pick of the race.'}</p>${stacks(s, true)}${paddles(s, false)}`,
      };
    }
    if (s.lot) {
      const { price, buyer } = s.lot, top = E.topBid(s);
      const step = (label, value, name) => `<button ${attr({ t: 'price', value })} aria-label="${name}" ${value < 1 || price >= top && value > price ? 'disabled' : ''}>${label}</button>`;
      return {
        title: 'What am I bid?',
        body: `${tag(s)}<div class="bid">${step('−1', price - 1, 'Down $1')}<output class="money">${cash(price)}</output>${step('+1', price + 1, 'Up $1')}${step('+5', price + 5, 'Up $5')}</div>${paddles(s, true)}`,
        main: `<p class="hint">${buyer == null ? 'Tap the winning bidder.' : `${esc(player(buyer))} wins at ${cash(price)}. Safe or risky?`}</p>${hammer(buyer != null)}`,
      };
    }
    const funded = E.topBid(s) >= 1;
    return {
      title: funded ? 'Pick a ticket to sell' : 'Nobody left can bid',
      body: `${lastSale(s)}${stacks(s, funded)}${paddles(s, false)}`,
      main: `<button class="${funded ? '' : 'go'}" ${attr({ t: 'quiet' })}>${funded ? 'Room’s gone quiet: give out the rest' : 'Give out the rest for free'}</button>`,
    };
  },
  double(s) {
    const left = E.undoubled(s).length;
    return {
      title: 'Double one bet each',
      body: `<p class="hint">Last race. The doubled bet wins twice as much, and loses twice as much.</p>${s.players.map((x, p) => (!E.count(s, p) ? '' : `<section class="holder"><h2 class="nametag">${esc(x.name)}</h2><div class="pickone">${s.tickets.map((t, i) => (t.p !== p ? '' : `<button ${attr({ t: 'double', i })} ${pressed(t.double)}>${racer(t.stack)}<span>${size(t.side)}${t.double ? ', doubled' : ''}</span></button>`)).join('')}</div></section>`)).join('')}`,
      main: go(left ? `${plural(left, 'player')} still to choose` : 'Lock in the doubles', { t: 'doublesDone' }, !left),
    };
  },
  secret: (s) => ({
    title: 'One secret card each',
    body: `${parade()}<ol class="steps">
      <li><b class="big">1</b><span>card from each hand goes into the race deck, face down</span></li>
      <li><b class="big">18</b><span>cards should now be in the deck. Fewer? Someone still holds three. <b>${esc(player(E.turnOrder(s)[0]))}</b> shuffles, and flips first</span></li>
      <li><b class="big">3</b><span>cards go aside, unseen. Then flip the rest one at a time</span></li></ol>`,
    main: go('Start the race', { t: 'start' }),
  }),
  race(s) {
    const place = E.places(s.results), over = E.raceOver(s), tie = E.canTie(s), lastOut = s.results.at(-1)?.r;
    const known = E.settled(s, game.rules.bets[s.bets[s.race - 1]]);
    const answer = (k, v) => `<button ${attr({ t: 'answer', v })} ${pressed(s.answer === v)}><span class="top">${mark(k)}${nameOf(k)}</span>${tags(E.backers(s, k))}</button>`;
    const sideBet = `<section class="ask"><p class="q">${esc(question(s))}</p><div class="choice side">${answer('Y', true)}${answer('N', false)}</div>${over && s.answer === null ? `<p class="hint">${known === null ? 'If it never happened, it’s a No.' : `That’s a ${known ? 'Yes' : 'No'}.`}</p>` : ''}</section>`;
    const same = tie.length ? `<div class="same"><span class="hint">Out at the same moment as ${esc(nameOf(lastOut))}?</span>${tie.map((r) => `<button ${attr({ t: 'result', r, how: 'out', tied: true })}>${suit(r)} ${esc(nameOf(r))} too</button>`).join('')}</div>` : '';
    if (over) {
      const order = [...E.RACERS].sort((a, b) => place[a] - place[b]);
      const winner = order[0], right = E.backers(s, winner), sorry = [...new Set(order.filter((r) => place[r] === 4).flatMap((r) => E.backers(s, r)))].filter((x) => !right.includes(x));
      return {
        title: `${nameOf(winner)} wins!`,
        body: `<div class="podium ${fresh === 'result' ? 'rise' : ''}">${order.map((r, i) => `<div class="at${place[r]}" style="${tint(r)};order:${[2, 1, 3, 4][i]}">${runner(r, place[r] === 1 ? 'run' : 'idle')}<span class="step"><b class="big">${ORD[place[r]]}</b>${esc(nameOf(r))}</span></div>`).join('')}</div>
        <div class="called">${right.length ? `<span>Backed the winner</span>${tags(right)}` : `<span>Nobody backed ${esc(nameOf(winner))}</span>`}${sorry.length ? `<span>Backed last place</span>${tags(sorry)}` : ''}</div>${same}${sideBet}`,
        main: go(s.answer === null ? 'Answer the side bet' : drinking() ? 'Settle the bets' : 'Pay out', { t: 'pay' }, s.answer !== null),
      };
    }
    const row = (r) => {
      const how = s.results.find((x) => x.r === r)?.how, on = E.backers(s, r);
      const right = place[r]
        ? `<div class="place"><b class="big ${fresh === 'result' && r === lastOut ? 'slam' : ''}">${ORD[place[r]]}</b><span>${how === 'out' ? 'Out' : 'Finished'}</span></div>`
        : `<div class="choice"><button ${attr({ t: 'result', r, how: 'home' })} aria-label="${esc(nameOf(r))} finished">Finished</button><button ${attr({ t: 'result', r, how: 'out' })} aria-label="${esc(nameOf(r))} is out">Out</button></div>`;
      return `<div class="lane ${place[r] ? 'done' : ''}" style="${tint(r)}"><div class="pic">${face(r)}<span class="what">${suit(r)}</span></div><b class="big">${esc(nameOf(r))}</b>${right}${on.length ? tags(on) : '<span class="sub">No bets</span>'}</div>`;
    };
    const [does, also] = pick ? LOOKUP[pick] : [], swept = game.last === 'sweep' && BACK[s.sweeps - 1];
    return {
      title: '',
      says: pick ? `<span class="card">${pick === 'X' ? icon.joker : pick}</span><span>${pips(does)}<small>${pips(also)}</small></span>`
        : game.last === 'sweep' ? `<span>${swept ? `Dregs sweeps up ${swept}<small>Racers there are out. Take those track cards away. Reshuffle the 18 race cards, and put 3 aside.</small>` : 'No more track to take<small>Reshuffle the 18 race cards, and put 3 aside.</small>'}</span>`
          : `<span>${s.results.length ? `${plural(3 - s.results.length, 'racer')} to go` : 'And they’re off!'}<small>${s.results.length ? 'Card for a racer that’s gone? Pass the deck to the left.' : 'Tap a card below to see what it does.'}</small></span>`,
      body: `${E.RACERS.map(row).join('')}${same}${sideBet}<button class="plain" ${attr({ t: 'sweep' })}>The race deck’s run out</button>`,
      main: `<div class="pad" role="group" aria-label="What does this card do?">${RANKS.map((r) => `<button data-ui="rank" data-v="${r}" ${pressed(pick === r)} aria-label="${{ A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King', X: 'Joker' }[r] ?? r}">${r === 'X' ? icon.joker : r}</button>`).join('')}</div>`,
    };
  },
  give(s) {
    const { p, left } = s.gives[0], can = E.canTake(s, game.rules);
    return {
      title: `${player(p)} gives out ${left}`,
      body: `<p class="hint">${betsOf(s, p).filter((t) => E.value(t, s, game.rules) > 0).map((t) => racer(t.stack)).join(' ')} paid off, so ${esc(player(p))} picks who drinks. Each tap is one finger, up to ${game.rules.cap} each.</p>
        <ul class="glasses">${s.players.map((x, i) => (i === p ? '' : `<li><button ${attr({ t: 'give', p: i })} ${can.includes(i) ? '' : 'disabled'}>${glass(s.load[i], game.rules.cap)}<span class="who"><b class="nametag">${esc(x.name)}</b><span>${can.includes(i) ? (x.drunk ? `Had ${x.drunk} tonight` : 'Nothing yet tonight') : 'That’s the limit'}</span></span><b class="big">${s.load[i]}</b></button></li>`)).join('')}</ul>`,
      main: `<button ${attr({ t: 'mercy' })}>Let them off the ${left > 1 ? `last ${left}` : 'last one'}</button>`,
    };
  },
  payout(s) {
    const place = E.places(s.results);
    const why = (t) => (E.isRacer(t.stack) ? ['', 'won', 'came 2nd', 'came 3rd', 'came last'][place[t.stack]] : (t.stack === 'Y') === s.answer ? 'was right' : 'was wrong');
    const lines = (p) => s.tickets.filter((t) => t.p === p).map((t) => { const v = E.value(t, s, game.rules); return `<div class="line"><span>${racer(t.stack)} ${why(t)}${t.double ? ', doubled' : ''}</span><span class="money ${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${drinking() ? (v ? worth(v) : 'Nothing') : gain(v)}</span></div>`; }).join('') || '<p class="sub">Sat this one out</p>';
    const main = go(s.race === E.RACES ? 'Show the winner' : `Go to race ${s.race + 1}`, { t: 'next' });
    if (drinking()) {
      const handed = (p) => s.load[p] - Math.min(game.rules.cap, Math.max(0, -s.paid[p].won)); // the rest of the glass came from winners
      return {
        title: `Drink up! ${leaders(s)}`,
        body: s.players.map((x, p) => ({ ...x, p })).sort((a, b) => s.load[b.p] - s.load[a.p]).map(({ p, name, cash: now }) => `<section class="holder pour">${glass(s.load[p], game.rules.cap)}<div><div class="line"><h2 class="nametag">${esc(name)}</h2><b class="big ${s.load[p] ? 'must' : 'sub'}">${s.load[p] ? `Drinks ${s.load[p]}` : 'Safe'}</b></div>
          ${lines(p)}${handed(p) ? `<div class="line"><span>Given by the others</span><span class="down">Drink ${handed(p)}</span></div>` : ''}<div class="line sub"><span>Score tonight</span><span>${score(now)}</span></div></div></section>`).join(''),
        main,
      };
    }
    return {
      title: `Pay up! ${leaders(s)}`,
      body: E.standings(s).map(({ p, name }) => {
        const { before, won, after } = s.paid[p];
        return `<section class="holder"><div class="line"><h2 class="nametag">${esc(name)}</h2><span class="money"><span class="sub">${cash(before)} ${won < 0 ? '−' : '+'} ${cash(Math.abs(won))} =</span> ${cash(after)}</span></div>
          ${lines(p)}${before + won < 0 ? '<p class="sub">Couldn’t cover the loss, so they stop at $0.</p>' : ''}</section>`;
      }).join(''),
      main,
    };
  },
  final(s) {
    const won = E.standings(s).filter((x) => x.rank === 1), extra = prizes(s);
    return {
      title: won.length > 1 ? `${list(won.map((x) => x.name))} tie!` : `${won[0].name} wins the night!`,
      body: `${parade()}${ranks(s)}${extra ? `<ul class="prizes">${extra}</ul>` : ''}
        <section class="ask"><p>${won.length > 1 ? 'Settle it with one card each. Highest wins, ace is top, and the winner renames a racer for next time.' : `${esc(won[0].name)} renames a racer for next time.`} Last place deals.</p>${lineup()}</section>`,
      main: '<button class="go" data-ui="again">New game</button>',
    };
  },
};

const holders = (s) => s.players.map((x, p) => `<section class="holder"><div class="line"><h2 class="nametag">${esc(x.name)}</h2><span class="sub">${drinking() ? (x.drunk ? `Drank ${x.drunk} so far` : '') : cash(x.cash)}</span></div>
  ${betsOf(s, p).map((t) => `<div class="line"><span>${racer(t.stack)} ${size(t.side)}${t.double ? ', doubled' : ''}</span><span class="sub">${t.price ? `Paid $${t.price}` : s.mode === 'shout' ? seat(t.tier) : ''}</span></div>`).join('')}${E.count(s, p) < E.PER_PLAYER && s.stage === 'bets' ? `<p class="sub">${plural(E.PER_PLAYER - E.count(s, p), 'bet')} left</p>` : E.count(s, p) ? '' : '<p class="sub">No bets</p>'}</section>`).join('');

// ---- set-up ----
let offline = 'Saving a copy for offline use…', showRules = false;
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const SUIT_WORD = { D: 'diamonds', H: 'hearts', C: 'clubs', S: 'spades' };
const choices = (id, title, options, hint) => `<h2 id="${id}">${title}</h2>
    <div class="choice" role="group" aria-labelledby="${id}">${options.map(([v, label]) => `<button data-ui="${id}" data-v="${v}" ${pressed(prefs[id] === v)}>${label}</button>`).join('')}</div>
    ${hint ? `<p class="hint">${hint}</p>` : ''}`;
const MODES = { shout: 'Hands up', draft: 'In turn', auction: 'Auction' };
const setup = () => `<main class="first">
    <header class="title">${parade('drift')}<h1 class="logo" tabindex="-1">Runaway <span>Lots</span></h1></header>
    ${last ? '<button class="plain" data-ui="resume">Go back to the last game</button>' : ''}
    <h2>Who’s playing? Go round the table</h2>
    <ul class="names two">${prefs.players.map((name, i) => `<li><input id="p${i}" data-player="${i}" value="${esc(name)}" maxlength="14" placeholder="Player ${i + 1}" aria-label="Player ${i + 1}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="next" ${setupError?.at === i ? 'aria-invalid="true" aria-describedby="setup-error"' : ''}>
      ${prefs.players.length > MIN ? `<button data-ui="drop" data-v="${i}" aria-label="Remove player ${i + 1}">${icon.close}</button>` : ''}</li>`).join('')}${prefs.players.length < MAX ? '<li><button class="plain" data-ui="add">Add a player</button></li>' : ''}</ul>
    ${setupError ? `<p class="warn" id="setup-error">${esc(setupError.text)}</p>` : ''}
    ${prefs.players.length < MAX ? '' : '<p class="hint">More than eight? Pair people up to share a name and two bets.</p>'}
    <h2>The racers</h2><p class="hint">Rename them after your toys. Each keeps its suit all night.</p>${lineup()}
    <button class="tonight" data-ui="rules" aria-expanded="${showRules}"><span><b>${prefs.stakes === 'drinks' ? 'Playing for drinks' : 'Playing for pretend money'}</b><small>${MODES[prefs.mode]}, three races</small></span><span>${showRules ? 'Done' : 'Change'}</span></button>
    ${showRules ? `<section class="ask">${choices('stakes', 'Playing for', [['drinks', 'Drinks'], ['money', 'Pretend money']], prefs.stakes === 'drinks'
    ? `Bets are 1 or 2 fingers. A finger is a finger’s width of beer, cider or a soft drink. With wine or spirits, make it a sip. Nobody drinks more than ${prefs.rules.cap} a race.`
    : `Everyone starts with $${prefs.rules.cash[prefs.mode === 'auction' ? 'auction' : 'free']}. Bets are safe or risky.`)}
    ${choices('mode', 'Taking bets', Object.entries(MODES).filter(([k]) => k !== 'auction' || prefs.stakes === 'money'), {
    shout: 'You call a racer, and the first three hands up are in. First in gets the best odds.',
    draft: 'Players pick one bet each in turn order, then one more in reverse.',
    auction: 'Players bid for each ticket.' }[prefs.mode])}
    <button class="plain" data-ui="settings">All the payouts and side bets</button></section>` : ''}
    <div class="row"><button class="plain" data-ui="how">How to play</button><button class="plain" data-ui="cards">The cards</button></div>
    ${iPhone && !installed && !oneFile ? '<section class="ask"><h2>Add it to your Home Screen first</h2><p>Tap Share, then Add to Home Screen, and open it from there while you still have internet. Names and settings you enter in Safari may not carry over.</p></section>' : ''}
    <p class="foot" id="offline">${offline}</p>
  </main>
  <footer class="dock">${warning()}<div class="row start"><button class="go" data-ui="start">Start game</button>${soundButton()}</div></footer>`;
const soundButton = () => `<button class="sound" data-ui="sound" ${pressed(prefs.sound)} aria-label="Sound">${prefs.sound ? icon.sound : icon.mute}</button>`;
const warning = () => (saveFailed ? `<p class="warn">This phone isn’t saving the game. ${oneFile ? 'Don’t close this app until the game is over.' : 'Turn off Private Browsing or free up space, and keep the app open.'}</p>` : '');

// ---- the screen stays on during a game: the phone is in your hand while you shout, but nobody is touching it ----
let awake = null;
async function stayAwake() {
  if (!game) { awake?.release(); return; }
  if (awake || document.hidden) return;
  try {
    awake = await navigator.wakeLock.request('screen');
    awake.addEventListener('release', () => { awake = null; });
  } catch { /* no such feature, or low battery: the phone sleeps as usual and nothing is lost */ }
}
document.addEventListener('visibilitychange', stayAwake);

// ---- drawing ----
let fresh = '', shown = '';
let tapped = null; // the last button used, so focus (and VoiceOver) can return to it after a redraw
let settled = 0; // when a new screen has been up long enough to take taps
/** Names a button in a way that survives a redraw: "+1" is the same button at any price. */
const keyOf = (b) => (b.dataset.k ? b.dataset.k : b.dataset.ui ? `${b.dataset.ui} ${b.dataset.v ?? ''}`
  : b.dataset.do.includes('"price"') ? b.getAttribute('aria-label') : b.dataset.do);
function draw(event = '') {
  fresh = event;
  const s = game?.state;
  const view = s ? [s.race, s.stage, !!s.lot, s.queue?.length, s.call, s.gives?.length, E.raceOver(s)].join() : 'setup';
  if (event !== 'pick') pick = null;
  const key = tapped;
  tapped = null;
  const scroll = $app.querySelector('main')?.scrollTop ?? 0;
  if (!s) $app.innerHTML = setup();
  else {
    const { title, head, says, body, main = '' } = SCREENS[s.stage](s);
    $app.innerHTML = `<header class="host"><div class="caller">${px(event === 'sell' || event === 'closeBook' ? 'talk' : 'auctioneerface')}<p aria-label="Race ${s.race} of ${E.RACES}">${icon.flag}${s.race}/${E.RACES}</p></div>
        <h1 class="bubble ${says ? 'says' : ''}" tabindex="-1">${says ?? head ?? esc(title)}</h1></header>
      <main>${body}</main>
      <footer class="dock">${warning()}${main}<div class="tools">
        <button data-ui="undo">${icon.undo}Undo</button><button data-ui="book">${icon.book}Bets</button><button data-ui="cards">${icon.cards}Cards</button>${soundButton()}</div></footer>`;
  }
  if (view === shown) $app.querySelector('main').scrollTop = scroll;
  else settled = performance.now() + 400; // a double tap must not press whatever replaced the button
  if (shown && (key || view !== shown)) {
    const back = view === shown && [...$app.querySelectorAll('[data-do], [data-ui]')].find((b) => !b.disabled && keyOf(b) === key);
    (back || $app.querySelector('h1')).focus({ preventScroll: true });
  }
  shown = view;
  stayAwake();
}

function say(a) { // what a screen reader hears after a tap
  const s = game.state;
  const words = {
    players: () => `Players: ${list(s.players.map((x) => x.name))}`,
    price: () => `Bid $${s.lot.price}`,
    buyer: () => (s.lot.buyer == null ? 'No winner chosen' : `${player(s.lot.buyer)} wins at $${s.lot.price}`),
    sell: () => `${ticketName(s.tickets.at(-1))} sold to ${player(s.tickets.at(-1).p)}`,
    bet: () => { const t = s.tickets[E.betOn(s, a.stack, a.p)]; return t ? `${player(a.p)}, ${bet(t)}` : `${player(a.p)}’s bet is off`; },
    sweep: () => 'The deck has run out. Shuffle again',
    give: () => `${player(a.p)} has ${fingers(s.load[a.p])}`,
    double: () => `${player(s.tickets[a.i].p)} doubles ${nameOf(s.tickets[a.i].stack)}`,
    result: () => `${nameOf(a.r)}, ${ORD[E.places(s.results)[a.r]]}`,
    answer: () => `Side bet: ${a.v ? 'yes' : 'no'}`,
  };
  $live.textContent = words[a.t]?.() ?? '';
}
function dispatch(a) {
  const next = E.play(game, a);
  if (next === game) return;
  game = next;
  save(GAME, game);
  draw(a.t);
  play(a.t === 'result' ? (E.raceOver(next.state) ? 'win' : a.how) : next.state.stage === 'final' ? 'win' : HEARD[a.t] ?? 'tap');
  say(a);
}

// ---- sheets: the book, the cards, the settings ----
let ending = false, roster = [];
const SHEETS = {
  book: () => {
    const s = game.state;
    return ['Who bet what', `${s.stage === 'final' ? '' : `<section class="ask"><h2>Side bet</h2><p class="q">${esc(question(s))}</p></section>`}${s.race > 1 && s.stage !== 'final' ? `<h3>Scores so far</h3>${ranks(s)}` : ''}<h3>Bets this race</h3>${holders(s)}
      ${ending ? '<p class="warn">End this game? You can go back to it until you start another.</p><div class="row"><button data-ui="keep">Keep playing</button><button class="go" data-ui="end">End game</button></div>' : '<button class="plain" data-ui="ask-end">End this game</button>'}`];
  },
  cards: () => {
    const rows = (a) => `<dl class="effects">${a.map(([c, does]) => `<div><dt>${pips(c)}</dt><dd>${does}</dd></div>`).join('')}</dl>`;
    const { cap, names } = game?.rules ?? prefs.rules;
    return ['Cards and rules', `
    <h3>These move the racer of their own suit</h3>${rows(GUIDE.own)}
    <h3>These move everyone</h3>${rows(GUIDE.all)}
    <h3>Words on the cards</h3>
    <ul>${GUIDE.words.map(([word, means]) => `<li><b>${word}:</b> ${means}</li>`).join('')}</ul>
    <h3>Bumps and exits</h3>
    <ul>${GUIDE.bumps.map((x) => `<li>${x}</li>`).join('')}</ul>
    <h3>Places</h3>
    <ul>${GUIDE.places.map((x) => `<li>${x}</li>`).join('')}</ul>
    <h3>Side bets</h3>
    <ul>
      <li>Watch for it during the race and tap Yes the moment it happens. If it never does, it’s a No.</li>
    </ul>
    <h3>Who is who</h3>
    <ul>${CAST.map(([r, what]) => `<li>${suit(r)} <b>${esc(names[r])}</b>, ${what}</li>`).join('')}</ul>
    <h3>Drinks</h3>
    <ul>
      <li>Your racer wins: give out what you bet, plus one if you were first in. Last: drink what you bet. 2nd and 3rd: nothing.</li>
      <li>Side bet right: give out what you bet. Wrong: drink it.</li>
      <li>Your two bets cancel out first. You only drink, or give out, the difference.</li>
      <li>Nobody drinks more than ${cap} a race. Any drink counts, soft ones too, and anyone can sit a race out.</li>
    </ul>
    <h3>The track and racers</h3>
    <ul>
      <li>The track is 13 spare cards in a line. Racers run alongside it in four lanes, left to right: ${E.RACERS.map((r) => suit(r)).join(' ')}.</li>
      <li>Four more spare cards across the far end are the finish. Each one marks a lane.</li>
      <li>Race anything that stands up, falls over and has a front, like toys or corks with faces. One for each suit.</li>
    </ul>`];
  },
  how: () => {
    const { cap } = prefs.rules, drink = prefs.stakes === 'drinks';
    return ['How to play', `<p class="hint">You need a normal deck of cards and four things to race, like toys or corks with faces. Read this out:</p>
    <ol class="steps">${[
    'Four antiques are making a run for it, one for each suit. Cards make them run, trip and turn around.',
    'You get three cards. Keep them secret.',
    { shout: `I shout a racer’s name. If you think it’ll win, get your hand up${drink ? ' and say one finger or two' : ' and say safe or risky'}. Only the first three are in, and the first gets the best odds. Too close to call? Fewest bets goes first, then lowest score, and whoever holds the phone goes last.`,
      draft: `Take turns to pick a bet on a racer, ${drink ? 'for one finger or two' : 'safe or risky'}. The first to pick each one gets the best odds.`,
      auction: 'I sell bets on each racer to the highest bidder, safe or risky. The first one sold has the best odds.' }[prefs.mode],
    'You get two bets. You can use one on the yes or no question.',
    'Then slip one of your cards into the race deck. Help your racer, or wreck someone else’s.',
    'We flip the deck one card at a time and do what it says. If that racer is already out or finished, nothing happens, so pass the deck to the left.',
    drink ? `If your racer wins, you hand out drinks. If it comes last, you drink. Never more than ${cap} fingers a race, and soft drinks count.` : 'The better your racer does, the more you’re paid. It’s all pretend money.',
    `Three races. In the last one, one of your bets counts double. ${drink ? 'Your score is fingers won minus fingers lost, and the best score' : 'Most money'} wins.`,
  ].map((x, i) => `<li><b class="big">${i + 1}</b><span>${x}</span></li>`).join('')}</ol>${SHEETS.cards()[1]}`];
  },
  roster: () => ['Players', `<p class="hint">Changes start with this race. Anyone leaving puts their cards on the spare pile.</p>
    <ul class="names">${roster.map((x, i) => `<li><input data-seat="${i}" value="${esc(x.name)}" maxlength="14" placeholder="New player" aria-label="Player ${i + 1}" autocomplete="off" autocapitalize="words" spellcheck="false">
      ${roster.length > MIN ? `<button data-ui="unseat" data-v="${i}" aria-label="Remove ${esc(x.name || 'new player')}">${icon.close}</button>` : ''}</li>`).join('')}</ul>
    ${roster.length < MAX ? '<button class="plain" data-ui="seat">Add a player</button>' : ''}
    <p class="warn" id="roster-error" role="alert" hidden></p>
    <button class="go" data-ui="seated">Save players</button>`],
  settings: () => {
    const r = prefs.rules;
    const num = (path, value, label) => `<input inputmode="numeric" pattern="[0-9]*" maxlength="3" data-num="${path}" value="${Math.abs(value)}" aria-label="${label}">`;
    const drinks = prefs.stakes === 'drinks';
    const table = (kind, heads) => E.TIERS.map((tier, i) => `<div class="pay" style="--n:${heads.length}"><b>${tier}</b>${heads.map((x) => `<span class="sub" style="text-align:center">${x}</span>`).join('')}
      ${['safe', 'risky'].map((side) => `<span>${drinks ? (side === 'safe' ? '1 finger' : '2 fingers') : side === 'safe' ? 'Safe' : 'Risky'}</span>${heads.map((x, j) => num(`${prefs.stakes}.${kind}.${i}.${side}.${j}`, r[prefs.stakes][kind][i][side][j], `${tier} ticket, ${side}, ${x}`)).join('')}`).join('')}</div>`).join('');
    return ['Settings', `<p class="hint">Changes are saved as you make them and apply to the next game.</p>
      ${choices('letters', 'Lettering', [['pixel', 'Pixel'], ['plain', 'Plain']], 'Plain is easier to read in the dark, or after a few.')}
      ${drinks ? `<h3>The limit</h3><label>Most fingers anyone drinks in a race ${num('cap', r.cap, 'Most fingers in a race')}</label>`
    : `<h3>Starting cash</h3>
      <div class="two"><label>With an auction ${num('cash.auction', r.cash.auction, 'Starting cash with an auction')}</label><label>Without one ${num('cash.free', r.cash.free, 'Starting cash without an auction')}</label></div>`}
      <h3>Racer bets${drinks ? ', in fingers' : ''}</h3>${drinks ? '<p class="hint">1st and 2nd give out. 3rd and 4th drink. Top is first in.</p>' : ''}${table('racer', ORD.slice(1))}
      <h3>Side bets${drinks ? ', in fingers' : ''}</h3>${table('side', drinks ? ['Right gives', 'Wrong drinks'] : ['Right wins', 'Wrong loses'])}
      <h3><label for="bets">Side bet questions</label></h3><p class="hint">One yes or no question per line, at least three. ${E.RACERS.map((r) => suit(r)).join(' ')} turn into the racers’ names.</p>
      <textarea id="bets" data-lines="bets" rows="12" aria-describedby="bets-error">${esc(r.bets.join('\n'))}</textarea><p class="warn" id="bets-error" role="alert" hidden>Keep at least three side bets, one for each race.</p>
      ${ending ? '<p class="warn">Put everything back to standard? Your own payouts, names and side bets will be gone.</p><div class="row"><button data-ui="keep">Keep mine</button><button class="go" data-ui="reset">Reset all</button></div>' : '<button class="plain" data-ui="ask-reset">Put every setting back to standard</button>'}`];
  },
};
function openSheet(kind) {
  const [title, body] = SHEETS[kind]();
  $sheet.innerHTML = `<div class="sheet-top"><h2 id="sheet-title">${title}</h2><button data-ui="close">${icon.close}Close</button></div><div class="sheet">${body}</div>`;
  if (!$sheet.open) { $sheet.showModal(); $sheet.scrollTop = 0; }
}
$sheet.addEventListener('close', () => { ending = false; settled = performance.now() + 400; if (!game) draw(); });

const savePrefs = () => save(PREFS, prefs);
/** Puts the game away. It can be brought back from set-up until another one starts. */
function shelve() {
  last = game;
  save(LAST, last);
  game = null;
  save(GAME, null);
}
const UI = {
  add() { prefs.players.push(''); savePrefs(); draw(); document.getElementById(`p${prefs.players.length - 1}`).focus(); },
  drop(v) { prefs.players.splice(Number(v), 1); setupError = null; savePrefs(); draw(); },
  stakes(v) { prefs.stakes = v; if (v === 'drinks' && prefs.mode === 'auction') prefs.mode = 'shout'; savePrefs(); draw(); },
  mode(v) { prefs.mode = v; savePrefs(); draw(); },
  rules() { showRules = !showRules; draw(); },
  letters(v) { prefs.letters = v; savePrefs(); dress(); openSheet('settings'); },
  sound() { prefs.sound = !prefs.sound; savePrefs(); draw('pick'); play('bet'); },
  rank(v) { pick = pick === v ? null : v; draw('pick'); },
  start() {
    const names = prefs.players.map((x, i) => x.trim() || `Player ${i + 1}`);
    const twin = names.findIndex((x, i) => names.findIndex((y) => y.toLowerCase() === x.toLowerCase()) !== i);
    if (twin >= 0) {
      setupError = { at: twin, text: `Two players are called ${names[twin]}. Change one so the bank can tell them apart.` };
      draw();
      document.getElementById(`p${twin}`).focus();
      return;
    }
    setupError = null;
    const rules = copy(prefs.rules);
    game = E.open(E.newGame(names, prefs, rules), rules);
    save(GAME, game);
    last = null;
    save(LAST, null);
    draw();
    play('go');
  },
  undo() {
    const from = game.state.stage;
    if (game.past.length) game = E.undo(game); else game = null; // before the first step: back to set-up
    save(GAME, game);
    draw('undo');
    play('off');
    $live.textContent = game && from === game.state.stage ? 'Undone' : 'Undone, back a screen';
  },
  again() { shelve(); draw(); },
  resume() { game = last; last = null; save(GAME, game); save(LAST, null); draw(); },
  book() { ending = false; openSheet('book'); },
  cards: () => openSheet('cards'),
  settings() { ending = false; openSheet('settings'); },
  how: () => openSheet('how'),
  roster() { roster = game.state.players.map(({ name }, p) => ({ p, name })); openSheet('roster'); },
  seat() { roster.push({ p: null, name: '' }); openSheet('roster'); $sheet.querySelector(`[data-seat="${roster.length - 1}"]`).focus(); },
  unseat(v) { roster.splice(Number(v), 1); openSheet('roster'); },
  seated() {
    const called = roster.map((x) => x.name.trim()), twin = called.find((x, i) => called.findIndex((y) => y.toLowerCase() === x.toLowerCase()) !== i);
    const wrong = called.includes('') ? 'Give everyone a name, or remove the empty one.' : twin ? `Two players are called ${twin}. Change one.` : '';
    const line = document.getElementById('roster-error');
    line.textContent = wrong;
    line.hidden = !wrong;
    if (wrong) return;
    $sheet.close();
    dispatch({ t: 'players', list: roster });
    prefs.players = called;
    savePrefs();
  },
  close: () => $sheet.close(),
  'ask-end': () => ask('book'),
  'ask-reset': () => ask('settings'),
  keep: () => $sheet.close(),
  end() { shelve(); $sheet.close(); draw(); },
  reset() { ending = false; prefs.rules = E.completeRules(); savePrefs(); openSheet('settings'); $sheet.scrollTop = 0; },
};
function ask(kind) { // shows the confirm step at the bottom of a sheet
  ending = true;
  settled = performance.now() + 400;
  openSheet(kind);
  $sheet.querySelector('[data-ui="keep"]').focus();
  $sheet.scrollTop = $sheet.scrollHeight;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do], [data-ui]');
  if (!b || b.disabled) return;
  if (e.detail > 0 && performance.now() < settled) return; // keyboard presses have detail 0
  if ($app.contains(b)) tapped = keyOf(b);
  if (b.dataset.do) dispatch(JSON.parse(b.dataset.do));
  else UI[b.dataset.ui](b.dataset.v);
  tapped = null;
});
// Focus rings are for keyboards: hide them while a finger or mouse is in use.
document.addEventListener('pointerdown', () => document.documentElement.classList.add('touch'));
document.addEventListener('input', (e) => {
  const d = e.target.dataset;
  if (d.player) prefs.players[d.player] = e.target.value;
  else if (d.seat) roster[d.seat].name = e.target.value;
  else if (d.name) {
    const { names } = prefs.rules;
    const free = (x) => !E.RACERS.some((k) => k !== d.name && names[k].toLowerCase() === x.toLowerCase());
    const want = e.target.value.trim() || E.DEFAULTS.names[d.name];
    names[d.name] = [want, e.target.defaultValue, `${want} 2`].find(free);
    document.getElementById('names-error').hidden = names[d.name] === want;
  } else if (d.num) {
    const path = d.num.split('.'), last = path.pop();
    const at = path.reduce((x, k) => x[k], prefs.rules);
    const n = Number.parseInt(e.target.value.replace(/\D/g, ''), 10);
    if (Number.isNaN(n)) return; // left blank: keep the old number, put back on blur
    const loses = path[1] === 'side' ? last === '1' : path[0] === 'drinks' && last > 1; // boxes hold no minus sign
    at[last] = loses ? 0 - n : n;
  } else if (d.lines) {
    const lines = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean);
    const few = lines.length < E.RACES;
    document.getElementById('bets-error').hidden = !few;
    e.target.setAttribute('aria-invalid', few);
    if (few) return;
    prefs.rules.bets = lines;
  } else return;
  savePrefs();
});
document.addEventListener('change', (e) => { // show what was actually saved
  const d = e.target.dataset;
  if (d.num) e.target.value = Math.abs(d.num.split('.').reduce((x, k) => x[k], prefs.rules));
  if (d.name) e.target.value = prefs.rules.names[d.name];
});
document.addEventListener('keydown', (e) => {
  document.documentElement.classList.remove('touch');
  if (e.key !== 'Enter' || !e.target.dataset?.player) return;
  const next = document.getElementById(`p${Number(e.target.dataset.player) + 1}`);
  if (next) next.focus(); else e.target.blur();
});

/** The parts of the look that come from pictures or settings. */
function dress() {
  const root = document.documentElement;
  root.classList.toggle('plain-letters', prefs.letters === 'plain');
  for (const k of ['damask', 'gallery', 'oak']) root.style.setProperty(`--${k}`, `url(${PICS[k].src})`);
}
dress();

try { draw(); } catch { // a damaged save must never leave a blank screen: set it aside and start clean
  save(`${GAME}:unreadable`, game);
  game = null;
  save(GAME, null);
  draw();
}

// ---- offline copy ----
function offlineIs(text) {
  offline = text;
  const line = document.getElementById('offline');
  if (line) line.textContent = text;
}
if (oneFile) offlineIs('This copy is one file, so it never needs internet.');
else if ('serviceWorker' in navigator) {
  const failed = () => offlineIs('Couldn’t save an offline copy. Reload while you have internet.');
  navigator.serviceWorker.register('sw.js').then((reg) => {
    if (!reg.active) reg.installing?.addEventListener('statechange', (e) => { if (e.target.state === 'redundant') failed(); });
    return navigator.serviceWorker.ready;
  }).then(async () => { // look, don't assume: every file has to be there
    const files = ['./', 'app.js', 'engine.js', 'cards.js', 'art.js', 'pics.js', 'app.css', 'pixel.ttf'];
    if ((await Promise.all(files.map((f) => caches.match(f)))).every(Boolean)) offlineIs('Saved on this phone. It works without internet.'); else failed();
  }).catch(failed);
} else offlineIs('This browser can’t save an offline copy. Open the page in Safari over https.');
