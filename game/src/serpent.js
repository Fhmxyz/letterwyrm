// serpent.js — the Letterwyrm itself: grid movement, letter-field spawning,
// collision and eating. The wyrm is a chain of cells; its body segments carry
// the letters eaten for the current word, spelling it along its back.

export const COLS = 24;
export const ROWS = 16;
export const CELL = 32;

export const TILE_NEXT = 'next';     // the letter the player needs now
export const TILE_GOLD = 'gold';     // golden version of the needed letter
export const TILE_THORN = 'thorn';   // wrong letter: costs a heart
export const TILE_DECOY = 'decoy';   // harmless wrong letter for later in word

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function createWyrm(rng) {
  const midY = Math.floor(ROWS / 2);
  return {
    rng,
    cells: [ { x: 6, y: midY }, { x: 5, y: midY }, { x: 4, y: midY } ],
    letters: [],           // letters eaten for the current word, in order
    dir: { x: 1, y: 0 },
    pendingDir: { x: 1, y: 0 },
    tiles: [],             // letter tiles on the board
    decor: [],             // purely decorative garden marks
    tickMs: 150,
    accumulator: 0,
  };
}

export function setDirection(wyrm, x, y) {
  // Never allow a 180-degree turn into the wyrm's own neck.
  if (wyrm.dir.x === -x && wyrm.dir.y === -y) return;
  if (wyrm.dir.x === x && wyrm.dir.y === y) return;
  wyrm.pendingDir = { x, y };
}

function freeCell(wyrm) {
  for (let tries = 0; tries < 80; tries++) {
    const x = Math.floor(wyrm.rng() * COLS);
    const y = Math.floor(wyrm.rng() * ROWS);
    const onWyrm = wyrm.cells.some((c) => c.x === x && c.y === y);
    const onTile = wyrm.tiles.some((t) => t.x === x && t.y === y);
    if (!onWyrm && !onTile) return { x, y };
  }
  return null;
}

/** (Re)build the letter field for the current target word and progress. */
export function spawnField(wyrm, word, eatenCount, goldChance) {
  wyrm.tiles = [];
  const needed = word[eatenCount];
  if (!needed) return;
  const gold = wyrm.rng() < (goldChance ?? 0.35);
  const spot = freeCell(wyrm);
  if (spot) wyrm.tiles.push({ ...spot, letter: needed, kind: gold ? TILE_GOLD : TILE_NEXT });
  // A second copy of the needed letter further away keeps the board fair.
  const spot2 = freeCell(wyrm);
  if (spot2) wyrm.tiles.push({ ...spot2, letter: needed, kind: TILE_NEXT });
  // Thorn letters: plausible but wrong — letters from the word that are NOT next.
  const thornPool = word.split('').filter((ch, i) => i !== eatenCount);
  for (let i = 0; i < 3; i++) {
    const p = freeCell(wyrm);
    if (!p) break;
    const letter = thornPool.length && wyrm.rng() < 0.6
      ? thornPool[Math.floor(wyrm.rng() * thornPool.length)]
      : ALPHABET[Math.floor(wyrm.rng() * 26)];
    if (letter === needed) continue;
    wyrm.tiles.push({ ...p, letter, kind: TILE_THORN });
  }
  // Decoys: other letters of the word, safe but useless if eaten early.
  for (let i = eatenCount + 1; i < Math.min(word.length, eatenCount + 3); i++) {
    const p = freeCell(wyrm);
    if (p) wyrm.tiles.push({ ...p, letter: word[i], kind: TILE_DECOY });
  }
}

export function seedDecor(wyrm, theme, count) {
  wyrm.decor = [];
  for (let i = 0; i < (count ?? 14); i++) {
    const p = freeCell(wyrm);
    if (p) wyrm.decor.push({ ...p, glyph: theme.decor[i % theme.decor.length] });
  }
}

/**
 * Advance one grid step. Returns an event object describing what the head met:
 * { type: 'none'|'correct'|'gold'|'thorn'|'decoy'|'wall'|'self', tile? }
 */
export function stepWyrm(wyrm, word, eatenCount) {
  wyrm.dir = wyrm.pendingDir;
  const head = wyrm.cells[0];
  const nx = head.x + wyrm.dir.x;
  const ny = head.y + wyrm.dir.y;
  if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) return { type: 'wall' };
  if (wyrm.cells.some((c) => c.x === nx && c.y === ny)) return { type: 'self' };
  const tileIndex = wyrm.tiles.findIndex((t) => t.x === nx && t.y === ny);
  const tile = tileIndex >= 0 ? wyrm.tiles[tileIndex] : null;
  wyrm.cells.unshift({ x: nx, y: ny });
  if (!tile) { wyrm.cells.pop(); return { type: 'none' }; }
  wyrm.tiles.splice(tileIndex, 1);
  if (tile.kind === TILE_NEXT || tile.kind === TILE_GOLD) {
    wyrm.letters.push(tile.letter);
    return { type: tile.kind === TILE_GOLD ? 'gold' : 'correct', tile };
  }
  wyrm.cells.pop();
  if (tile.kind === TILE_THORN) return { type: 'thorn', tile };
  return { type: 'decoy', tile };
}

export function drawWyrm(ctx, wyrm, theme) {
  // Body: tail first so the head paints on top. Letters ride on segments.
  for (let i = wyrm.cells.length - 1; i >= 1; i--) {
    const c = wyrm.cells[i];
    const letter = wyrm.letters[i - 1];
    ctx.fillStyle = i % 2 ? '#58b368' : '#3f9e57';
    roundRect(ctx, c.x * CELL + 2, c.y * CELL + 2, CELL - 4, CELL - 4, 8);
    ctx.fill();
    if (letter) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(letter, c.x * CELL + CELL / 2, c.y * CELL + CELL / 2 + 1);
    }
  }
  const h = wyrm.cells[0];
  ctx.fillStyle = '#7ed957';
  roundRect(ctx, h.x * CELL + 1, h.y * CELL + 1, CELL - 2, CELL - 2, 9);
  ctx.fill();
  ctx.fillStyle = '#12330f';
  const ex = wyrm.dir.x, ey = wyrm.dir.y;
  ctx.beginPath();
  ctx.arc(h.x * CELL + CELL / 2 + ex * 5 - ey * 6, h.y * CELL + CELL / 2 + ey * 5 + ex * 6, 3, 0, 7);
  ctx.arc(h.x * CELL + CELL / 2 + ex * 5 + ey * 6, h.y * CELL + CELL / 2 + ey * 5 - ex * 6, 3, 0, 7);
  ctx.fill();
}

/** Decorative ground dressing: tiny tufts and speckles so the board reads as a living garden, not a bare grid. Deterministic from cell position. */
export function drawGroundDressing(ctx, theme) {
  ctx.save();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const h = (x * 31 + y * 57) % 11;
      const cx = x * CELL + CELL / 2, cy = y * CELL + CELL / 2;
      if (h === 0) {
        ctx.strokeStyle = theme.accent; ctx.globalAlpha = 0.35; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy + 6); ctx.lineTo(cx - 3, cy - 4);
        ctx.moveTo(cx, cy + 6); ctx.lineTo(cx + 1, cy - 6);
        ctx.moveTo(cx + 5, cy + 6); ctx.lineTo(cx + 6, cy - 3);
        ctx.stroke();
      } else if (h === 5) {
        ctx.fillStyle = theme.accent; ctx.globalAlpha = 0.22;
        ctx.beginPath(); ctx.arc(cx + 6, cy - 5, 3, 0, 7); ctx.fill();
      }
    }
  }
  ctx.restore();
  // A soft inner border frames the playfield.
  ctx.save();
  ctx.strokeStyle = theme.accent; ctx.globalAlpha = 0.5; ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, COLS * CELL - 4, ROWS * CELL - 4);
  ctx.restore();
}

export function drawTiles(ctx, wyrm, theme, beaconOn, neededPos) {
  for (const t of wyrm.tiles) {
    const x = t.x * CELL, y = t.y * CELL;
    if (t.kind === TILE_GOLD) { ctx.fillStyle = '#ffd21f'; ctx.strokeStyle = '#a87e00'; }
    else if (t.kind === TILE_THORN) { ctx.fillStyle = '#5a1f1f'; ctx.strokeStyle = '#ff5a5a'; }
    else if (t.kind === TILE_DECOY) { ctx.fillStyle = '#cfd8dc'; ctx.strokeStyle = '#607d8b'; }
    else { ctx.fillStyle = theme.tile; ctx.strokeStyle = theme.accent; }
    ctx.lineWidth = 2;
    // The needed letter gets a glowing halo so the player's goal is never ambiguous.
    if (t.kind === TILE_NEXT || t.kind === TILE_GOLD) {
      ctx.save(); ctx.shadowColor = t.kind === TILE_GOLD ? '#ffd21f' : theme.accent; ctx.shadowBlur = 14;
      roundRect(ctx, x + 3, y + 3, CELL - 6, CELL - 6, 7); ctx.fill(); ctx.restore();
    }
    roundRect(ctx, x + 3, y + 3, CELL - 6, CELL - 6, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = t.kind === TILE_THORN ? '#ffb3b3' : '#1c2b1a';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t.letter, x + CELL / 2, y + CELL / 2 - (t.kind === TILE_THORN ? 3 : 0));
    if (t.kind === TILE_THORN) {
      ctx.fillStyle = '#ff5a5a'; ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText('✕ THORN', x + CELL / 2, y + CELL - 7);
    }
    if (t.kind === TILE_GOLD) {
      ctx.fillStyle = '#7a5200'; ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillText('★ COIN', x + CELL / 2, y + CELL - 6);
    }
  }
  if (beaconOn && neededPos) drawBeaconArrow(ctx, neededPos);
}

function drawBeaconArrow(ctx, pos) {
  const cx = COLS * CELL, cy = ROWS * CELL;
  const tx = pos.x * CELL + CELL / 2, ty = pos.y * CELL + CELL / 2;
  const ang = Math.atan2(ty - cy / 2, tx - cx / 2);
  const ax = cx / 2 + Math.cos(ang) * (cx / 2 - 18);
  const ay = cy / 2 + Math.sin(ang) * (cy / 2 - 18);
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
  ctx.fillStyle = '#ffd21f';
  ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -7); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
