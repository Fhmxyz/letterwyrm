// main.js — LETTERWYRM game state machine, screens, HUD and staging.
// Screens: howto -> level intro -> play -> (bonus -> shop -> next level)
// -> level complete / game over / victory. Staging via ?stage= renders one
// frozen, seeded frame for screenshots and sets window.__shotReady.

import { THEMES, ANAGRAMS, seededShuffle } from './words.js';
import { COLS, ROWS, CELL, createWyrm, setDirection, spawnField, seedDecor, stepWyrm, drawWyrm, drawTiles, drawGroundDressing, TILE_GOLD, TILE_NEXT, TILE_THORN, TILE_DECOY } from './serpent.js';
import { SHOP_ITEMS, createInventory, buyItem, consumeShield } from './shop.js';
import { createBonusRound, clickBonusTile, undoBonusTile, tickBonus, placedWord, BONUS_REWARD } from './bonus.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);

let audioCtx = null;
function beep(freq, ms) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
    o.frequency.value = freq; o.type = 'square'; g.gain.value = 0.05;
    o.connect(g); g.connect(audioCtx.destination); o.start();
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + ms / 1000);
    o.stop(audioCtx.currentTime + ms / 1000);
  } catch { /* sound is optional */ }
}

function mulberry(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const state = {
  screen: 'howto',
  levelIndex: 0,
  wordOrder: [],
  wordIndex: 0,
  wordsDone: 0,
  score: 0,
  coins: 0,
  hearts: 3,
  combo: 1,
  comboTimer: 0,        // 0..1, drains
  inventory: createInventory(),
  wyrm: null,
  bonus: null,
  frozen: false,
  banner: '',
  popups: [],
  lastFeedback: '',
};

const theme = () => THEMES[state.levelIndex];
const currentWord = () => state.wordOrder[state.wordIndex] || theme().words[0];
const eatenCount = () => (state.wyrm ? state.wyrm.letters.length : 0);

function tickMs() {
  const base = 250 - theme().speed * 13;
  return state.inventory.slowActive ? Math.round(base * 1.45) : base;
}

function newWord() {
  state.wyrm.letters = [];
  state.wyrm.cells = state.wyrm.cells.slice(0, 3);
  spawnField(state.wyrm, currentWord(), 0, 0.35);
  setFeedback(`New word! Eat ${currentWord()[0]} first — follow the glow.`);
}

function startLevel(index, keepRun) {
  if (!keepRun) { state.score = 0; state.coins = 0; state.hearts = 3; state.inventory = createInventory(); }
  state.levelIndex = index;
  state.wordsDone = 0; state.wordIndex = 0; state.combo = 1; state.comboTimer = 0;
  const rng = mulberry(1000 + index * 77 + state.score);
  state.wordOrder = seededShuffle(theme().words, 500 + index * 31);
  state.wyrm = createWyrm(rng);
  state.wyrm.tickMs = tickMs();
  seedDecor(state.wyrm, theme(), 14);
  newWord();
  showOverlay('level');
  $('level-title').textContent = `LEVEL ${index + 1} — ${theme().name}`;
  $('level-desc').textContent = `Spell ${theme().quota} words to advance. Speed: ${theme().speed}/12.`;
  $('level-flavour').textContent = levelFlavour(index);
  updateHUD(); drawBoard();
}

function levelFlavour(i) {
  return [
    'The garden is ripe. Watch out for thorns among the fruit letters!',
    'Salt air and shell letters — the tide brings thorns too.',
    'Among the stars, every letter counts. Gold comets pay coins!',
    'The canopy is thick: thorns hide between the leaves.',
    'Quiet shelves, long words. Finish the library to win the game!',
  ][i];
}

function setFeedback(msg) { state.lastFeedback = msg; $('feedback-line').textContent = msg; }
function showBanner(msg) { state.banner = msg; const b = $('banner'); b.textContent = msg; b.style.display = msg ? 'block' : 'none'; }
function addPopup(x, y, text) {
  state.popups.push({ x, y, text, life: 1 });
  const el = document.createElement('div'); el.className = 'popup'; el.textContent = text;
  el.style.left = (x * CELL) + 'px'; el.style.top = (y * CELL - 8) + 'px';
  $('popup-layer').appendChild(el);
  setTimeout(() => el.remove(), state.frozen ? 100000 : 900);
}

function showOverlay(which) {
  for (const id of ['howto', 'level', 'bonus', 'shop', 'end']) $('overlay-' + id).classList.add('hidden');
  state.screen = which === null ? 'play' : which;
  if (which) $('overlay-' + which).classList.remove('hidden');
}

function updateHUD() {
  const t = theme(); const word = currentWord();
  $('hud-level').textContent = `${state.levelIndex + 1} — ${t.name}`;
  $('hud-words').textContent = `${state.wordsDone} / ${t.quota}`;
  $('hud-score').textContent = String(state.score);
  $('hud-coins').textContent = String(state.coins);
  $('hud-hearts').textContent = '❤️'.repeat(Math.max(0, state.hearts)) + '🖤'.repeat(Math.max(0, 3 - state.hearts));
  $('hud-combo').textContent = '×' + state.combo;
  $('combo-bar').style.width = Math.round(state.comboTimer * 100) + '%';
  const inv = state.inventory;
  const items = [];
  if (inv.shield) items.push(`🛡️×${inv.shield}`);
  if (inv.beaconActive) items.push('🧭');
  if (inv.slowActive) items.push('🐢');
  $('hud-items').textContent = items.length ? items.join(' ') : '—';
  const slots = $('word-slots'); slots.innerHTML = '';
  word.split('').forEach((ch, i) => {
    const d = document.createElement('div'); d.className = 'slot';
    if (i < eatenCount()) { d.classList.add('filled'); d.textContent = ch; }
    else if (i === eatenCount()) { d.classList.add('next'); d.textContent = ch; }
    else d.textContent = '·';
    slots.appendChild(d);
  });
  $('next-letter-line').textContent = eatenCount() < word.length ? `Eat: ${word[eatenCount()]}` : 'Word complete!';
}

function drawBoard() {
  const t = theme();
  ctx.fillStyle = t.bg; ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);
  ctx.fillStyle = t.ground;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if ((x + y) % 2 === 0) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
  drawGroundDressing(ctx, t);
  ctx.font = '17px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (state.wyrm) for (const d of state.wyrm.decor) ctx.fillText(d.glyph, d.x * CELL + CELL / 2, d.y * CELL + CELL / 2);
  if (state.wyrm) {
    const neededTile = state.wyrm.tiles.find((tt) => tt.kind === TILE_NEXT || tt.kind === TILE_GOLD);
    drawTiles(ctx, state.wyrm, t, state.inventory.beaconActive, neededTile);
    drawWyrm(ctx, state.wyrm, t);
  }
}

// ---- play logic -----------------------------------------------------------

function onEatEvent(ev) {
  const word = currentWord();
  if (ev.type === 'correct' || ev.type === 'gold') {
    state.comboTimer = 1;
    if (state.comboTimer > 0) state.combo = Math.min(5, state.combo + (state.wyrm.letters.length > 1 ? 1 : 0));
    const base = ev.type === 'gold' ? 60 : 40;
    const gained = base * state.combo;
    state.score += gained;
    if (ev.type === 'gold') { state.coins += 8; setFeedback(`★ GOLDEN ${ev.tile.letter}! It joins the wyrm's back, pays +8 coins 🪙 and scores +${gained}. Next: ${word[eatenCount()] || '—'}!`); beep(880, 120); }
    else { setFeedback(`✔ Correct! ${ev.tile.letter} is now spelled on the wyrm's back (+${gained} points). Next letter: ${word[eatenCount()] || 'word complete'}!`); beep(620, 80); }
    addPopup(ev.tile.x, ev.tile.y, `+${gained} ×${state.combo}`);
    if (state.combo >= 3) showBanner(`COMBO ×${state.combo} — keep it alive!`);
    if (eatenCount() >= word.length) return wordComplete();
    spawnField(state.wyrm, word, eatenCount(), 0.35);
  } else if (ev.type === 'thorn') {
    if (consumeShield(state)) { setFeedback(`🛡️ Shield blocked the thorn ${ev.tile.letter}! No heart lost.`); beep(300, 120); }
    else { state.hearts -= 1; state.combo = 1; state.comboTimer = 0; setFeedback(`✕ THORN! ${ev.tile.letter} is not the next letter — you lose a heart and your combo resets. You needed ${word[eatenCount()]}!`); beep(160, 200); }
    spawnField(state.wyrm, word, eatenCount(), 0.35);
    if (state.hearts <= 0) return gameOver();
  } else if (ev.type === 'decoy') {
    setFeedback(`That ${ev.tile.letter} comes later in ${word} — eat ${word[eatenCount()]} first!`);
    spawnField(state.wyrm, word, eatenCount(), 0.35);
  } else if (ev.type === 'wall' || ev.type === 'self') {
    state.hearts -= 1; state.combo = 1;
    setFeedback(ev.type === 'wall' ? '💥 You hit the garden wall — lose a heart!' : '💥 You bit your own tail — lose a heart!');
    beep(140, 200);
    // Reset position, keep the letters already eaten.
    const keep = state.wyrm.letters.slice();
    const midY = Math.floor(ROWS / 2);
    state.wyrm.cells = [{ x: 6, y: midY }, { x: 5, y: midY }, { x: 4, y: midY }, ...keep.map((_, i) => ({ x: 3 - i, y: midY }))].filter((c) => c.x >= 0);
    state.wyrm.dir = { x: 1, y: 0 }; state.wyrm.pendingDir = { x: 1, y: 0 };
    spawnField(state.wyrm, word, eatenCount(), 0.35);
    if (state.hearts <= 0) return gameOver();
  }
  updateHUD(); drawBoard();
}

function wordComplete() {
  const word = currentWord();
  state.wordsDone += 1;
  state.score += 100 * state.combo;
  setFeedback(`🎉 Word complete: ${word}! +${100 * state.combo} bonus points.`);
  showBanner(`🎉 ${word} complete!`);
  beep(980, 180);
  if (state.wordsDone >= theme().quota) return levelComplete();
  state.wordIndex += 1;
  newWord(); updateHUD(); drawBoard();
}

function levelComplete() {
  showOverlay('end');
  $('end-title').textContent = `🏆 Level ${state.levelIndex + 1} Complete — ${theme().name}!`;
  $('end-body').textContent = `Score ${state.score} · Coins ${state.coins} 🪙 · Hearts ${state.hearts} · Words spelled: ${state.wordsDone}`;
  $('btn-end-next').textContent = state.levelIndex >= THEMES.length - 1 ? '▶ Claim Victory!' : '▶ Bonus Round: Anagram Sprint!';
  updateHUD(); drawBoard();
}

function gameOver() {
  showOverlay('end'); state.screen = 'gameover';
  $('end-title').textContent = '💀 Game Over';
  $('end-body').textContent = `The wyrm ran out of hearts on Level ${state.levelIndex + 1} (${theme().name}). Final score: ${state.score} · Coins: ${state.coins} 🪙`;
  $('btn-end-next').textContent = '↻ Play Again';
}

function victory() {
  showOverlay('end'); state.screen = 'victory';
  $('end-title').textContent = '👑 VICTORY — You cleared all 5 levels!';
  $('end-body').textContent = `Final score: ${state.score} · Total coins earned bank: ${state.coins} 🪙 · Hearts left: ${state.hearts}. The Letterwyrm spells them all!`;
  $('btn-end-next').textContent = '↻ Play Again';
}

// ---- bonus + shop ---------------------------------------------------------

function startBonus() {
  const anagram = ANAGRAMS[(state.levelIndex * 2 + state.wordsDone) % ANAGRAMS.length];
  state.bonus = createBonusRound(anagram, 1234 + state.levelIndex * 99);
  showOverlay('bonus'); renderBonus();
}
function renderBonus() {
  const b = state.bonus; if (!b) return;
  $('bonus-hint').textContent = `${b.hint} (${b.theme})`;
  $('bonus-time').textContent = String(Math.ceil(b.secondsLeft));
  $('bonus-timer').style.width = (b.secondsLeft / 30 * 100) + '%';
  const placed = $('bonus-placed'); placed.innerHTML = '';
  b.word.split('').forEach((_, i) => {
    const d = document.createElement('div'); d.className = 'placed-cell';
    const w = placedWord(b); if (w[i]) { d.classList.add('filled'); d.textContent = w[i]; }
    placed.appendChild(d);
  });
  const tiles = $('bonus-tiles'); tiles.innerHTML = '';
  for (const t of b.tiles) {
    const btn = document.createElement('button'); btn.className = 'letter-tile' + (t.used ? ' used' : '');
    btn.textContent = t.letter; btn.disabled = t.used;
    btn.addEventListener('click', () => {
      const r = clickBonusTile(b, t.id);
      if (r === 'wrong') $('bonus-feedback').textContent = '✗ That letter does not come next — try another tile!';
      else if (r === 'won') { state.coins += BONUS_REWARD; $('bonus-feedback').textContent = `🎉 ${b.word}! +${BONUS_REWARD} coins 🪙 — heading to the shop…`; beep(980, 200); setTimeout(startShop, state.frozen ? 999999 : 900); }
      else $('bonus-feedback').textContent = '✔ Good — keep spelling!';
      renderBonus(); updateHUD();
    });
    tiles.appendChild(btn);
  }
}
function startShop() {
  showOverlay('shop'); renderShop();
}
function renderShop() {
  $('shop-summary').textContent = `Level ${state.levelIndex + 1} complete! Score ${state.score} · Words spelled ${state.wordsDone} · Hearts ${state.hearts}`;
  $('shop-coins').textContent = String(state.coins);
  const box = $('shop-items'); box.innerHTML = '';
  for (const item of SHOP_ITEMS) {
    const row = document.createElement('div'); row.className = 'shop-item';
    row.innerHTML = `<div class="info"><b>${item.icon} ${item.name}</b> — ${item.price} coins 🪙<br><small>${item.blurb}</small><br><small>Owned: ${state.inventory[item.id]}</small></div>`;
    const btn = document.createElement('button'); btn.className = 'btn gold'; btn.textContent = `Buy — ${item.price} 🪙`;
    btn.disabled = state.coins < item.price;
    btn.addEventListener('click', () => { const r = buyItem(state, item.id); $('shop-feedback').textContent = r.ok ? `✔ ${r.reason}` : `✗ ${r.reason}`; renderShop(); updateHUD(); });
    row.appendChild(btn); box.appendChild(row);
  }
}

// ---- input + loop ---------------------------------------------------------

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  const map = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
  if (map[k] && state.screen === 'play') { setDirection(state.wyrm, ...DIRS[map[k]]); e.preventDefault(); }
  if (k === 'p') togglePause();
});
document.querySelectorAll('#controls button').forEach((b) => b.addEventListener('click', () => { if (state.screen === 'play') setDirection(state.wyrm, ...DIRS[b.dataset.dir]); }));
function togglePause() {
  if (state.screen === 'play') { state.screen = 'paused'; showBanner('⏸ PAUSED — press P to resume'); }
  else if (state.screen === 'paused') { state.screen = 'play'; showBanner(''); }
}
$('btn-pause').addEventListener('click', togglePause);
$('btn-restart').addEventListener('click', () => startLevel(0, false));
$('btn-howto').addEventListener('click', () => showOverlay('howto'));
$('btn-start').addEventListener('click', () => startLevel(0, false));
$('btn-level-go').addEventListener('click', () => { showOverlay(null); showBanner(''); });
$('btn-bonus-undo').addEventListener('click', () => { undoBonusTile(state.bonus); renderBonus(); });
$('btn-bonus-skip').addEventListener('click', () => { $('bonus-feedback').textContent = 'Skipped — no coins this time.'; startShop(); });
$('btn-shop-next').addEventListener('click', () => {
  state.inventory.slowActive = state.inventory.slow > 0 ? state.inventory.slowActive : false;
  if (state.levelIndex >= THEMES.length - 1) return victory();
  startLevel(state.levelIndex + 1, true);
});
$('btn-end-next').addEventListener('click', () => {
  if (state.screen === 'gameover' || state.screen === 'victory') return startLevel(0, false);
  if (state.levelIndex >= THEMES.length - 1) return victory();
  startBonus();
});

let lastTime = 0; let moveAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (state.frozen) return;
  const dt = Math.min(0.05, (now - lastTime) / 1000 || 0); lastTime = now;
  if (state.screen === 'play' && state.wyrm) {
    if (state.comboTimer > 0) { state.comboTimer = Math.max(0, state.comboTimer - dt / 3.2); if (state.comboTimer === 0) { state.combo = 1; showBanner(''); } }
    moveAcc += dt * 1000;
    if (moveAcc >= tickMs()) { moveAcc = 0; onEatEvent(stepWyrm(state.wyrm, currentWord(), eatenCount())); }
    updateHUD(); drawBoard();
  }
  if (state.screen === 'bonus' && state.bonus && !state.bonus.done) {
    tickBonus(state.bonus, dt); renderBonus();
    if (state.bonus.done && !state.bonus.won) { $('bonus-feedback').textContent = `⏰ Time up! The word was ${state.bonus.word}.`; setTimeout(startShop, 900); }
  }
}

// ---- staging (frozen, seeded) --------------------------------------------

function stagePlay(p) {
  const level = Math.min(5, Math.max(1, parseInt(p.get('level') || '3', 10))) ;
  state.levelIndex = level - 1;
  state.score = parseInt(p.get('score') || '4860', 10);
  state.coins = parseInt(p.get('coins') || '47', 10);
  state.combo = parseInt(p.get('combo') || '3', 10);
  state.comboTimer = 0.62; state.hearts = 3; state.wordsDone = 1;
  state.inventory = createInventory(); state.inventory.shield = 1;
  const rng = mulberry(4242);
  state.wordOrder = theme().words.slice();
  state.wordIndex = Math.max(0, parseInt(p.get('word') || '2', 10) - 1);
  const word = currentWord();
  const eaten = Math.min(word.length - 1, parseInt(p.get('eaten') || '3', 10));
  state.wyrm = createWyrm(rng);
  // A lively S-shaped wyrm across the middle of the board.
  state.wyrm.cells = [ {x:13,y:8},{x:12,y:8},{x:11,y:8},{x:10,y:8},{x:10,y:9},{x:10,y:10},{x:11,y:10} ];
  state.wyrm.letters = word.slice(0, eaten).split('');
  while (state.wyrm.cells.length < eaten + 4) state.wyrm.cells.push({ x: 11, y: 10 });
  state.wyrm.cells = state.wyrm.cells.slice(0, eaten + 4);
  state.wyrm.dir = { x: 1, y: 0 }; state.wyrm.pendingDir = { x: 1, y: 0 };
  seedDecor(state.wyrm, theme(), 16);
  const needed = word[eaten];
  state.wyrm.tiles = [
    { x: 17, y: 8, letter: needed, kind: TILE_GOLD },
    { x: 20, y: 5, letter: needed, kind: TILE_NEXT },
    { x: 15, y: 12, letter: word[0], kind: TILE_THORN },
    { x: 6, y: 5, letter: 'Z', kind: TILE_THORN },
    { x: 19, y: 13, letter: word[1] || 'X', kind: TILE_THORN },
    { x: 8, y: 13, letter: word[eaten + 1] || 'Q', kind: TILE_DECOY },
    { x: 4, y: 9, letter: word[eaten + 2] || 'J', kind: TILE_DECOY },
  ];
  state.screen = 'play'; state.frozen = true;
  showOverlay(null); state.screen = 'play';
  showBanner(`COMBO ×${state.combo} — keep it alive!`);
  setFeedback(`✔ Correct! ${word[eaten - 1] || ''} joins the wyrm. Eat the golden ${needed} next for coins!`);
  updateHUD(); drawBoard();
  addPopup(13, 7, `+${40 * state.combo} ×${state.combo}`);
}
function stageBonus(p) {
  state.coins = parseInt(p.get('coins') || '47', 10); state.levelIndex = 1; state.score = 2100; state.wordsDone = 3;
  state.wyrm = createWyrm(mulberry(7)); seedDecor(state.wyrm, theme(), 10); state.wordOrder = theme().words.slice();
  state.bonus = createBonusRound(ANAGRAMS[0], 42);
  // Place the first three letters correctly for a mid-round look.
  for (const ch of state.bonus.word.slice(0, 3)) {
    const tile = state.bonus.tiles.find((t) => !t.used && t.letter === ch && clickBonusTile(state.bonus, t.id) !== 'ignored' ? true : false);
    if (!tile) break;
  }
  state.bonus.secondsLeft = 19;
  state.frozen = true; showOverlay('bonus'); state.screen = 'bonus';
  renderBonus(); $('bonus-feedback').textContent = '✔ Good — keep spelling! Three letters placed, 19 seconds left.';
  updateHUD(); drawBoard();
}
function stageShop(p) {
  state.coins = parseInt(p.get('coins') || '64', 10);
  state.levelIndex = Math.max(0, parseInt(p.get('level') || '3', 10) - 2);
  state.score = 3420; state.wordsDone = theme().quota; state.hearts = 2;
  state.inventory = createInventory(); state.inventory.shield = 1;
  state.wyrm = createWyrm(mulberry(9)); seedDecor(state.wyrm, theme(), 10); state.wordOrder = theme().words.slice();
  state.frozen = true; showOverlay('shop'); state.screen = 'shop';
  renderShop(); $('shop-summary').textContent = `Level 2 complete! Score ${state.score} · Words spelled ${state.wordsDone} of ${theme().quota} · Hearts ${state.hearts}`;
  updateHUD(); drawBoard();
}

// ---- boot ------------------------------------------------------------------

const stage = params.get('stage');
if (stage === 'play') stagePlay(params);
else if (stage === 'bonus') stageBonus(params);
else if (stage === 'shop') stageShop(params);
else if (stage === 'howto') { state.frozen = true; startLevel(0, false); showOverlay('howto'); state.frozen = true; }
else { startLevel(0, false); showOverlay('howto'); }
if (state.frozen) { updateHUD(); drawBoard(); requestAnimationFrame(() => requestAnimationFrame(() => { window.__shotReady = true; })); }
else requestAnimationFrame(frame);
