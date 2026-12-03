// bonus.js — Anagram Sprint: the between-level bonus round. A scrambled
// themed word is shown as clickable letter tiles with a hint. Click tiles
// in order to spell the word before the timer ends to earn coins.

import { scrambleWord } from './words.js';

export const BONUS_SECONDS = 30;
export const BONUS_REWARD = 25;

export function createBonusRound(anagram, seed) {
  const tiles = scrambleWord(anagram.word, seed).map((letter, i) => ({ id: i, letter, used: false }));
  return {
    word: anagram.word,
    hint: anagram.hint,
    theme: anagram.theme,
    tiles,
    placed: [],        // tile ids, in click order
    secondsLeft: BONUS_SECONDS,
    done: false,
    won: false,
  };
}

export function clickBonusTile(round, tileId) {
  if (round.done) return 'ignored';
  const tile = round.tiles.find((t) => t.id === tileId);
  if (!tile || tile.used) return 'ignored';
  tile.used = true;
  round.placed.push(tileId);
  const spelled = round.placed.map((id) => round.tiles.find((t) => t.id === id).letter).join('');
  if (!round.word.startsWith(spelled)) {
    // Wrong pick: hand the tile back so the round stays fair and readable.
    tile.used = false;
    round.placed.pop();
    return 'wrong';
  }
  if (spelled === round.word) { round.done = true; round.won = true; return 'won'; }
  return 'placed';
}

export function undoBonusTile(round) {
  const id = round.placed.pop();
  if (id === undefined) return;
  const tile = round.tiles.find((t) => t.id === id);
  if (tile) tile.used = false;
}

export function tickBonus(round, dtSeconds) {
  if (round.done) return;
  round.secondsLeft = Math.max(0, round.secondsLeft - dtSeconds);
  if (round.secondsLeft <= 0) round.done = true;
}

export function placedWord(round) {
  return round.placed.map((id) => round.tiles.find((t) => t.id === id).letter).join('');
}
