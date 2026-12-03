// shop.js — the between-level shop. Coins earned from golden letters are
// spent here; purchases persist for the rest of the run and are shown with
// prices and owned counts on the shop screen.

export const SHOP_ITEMS = [
  { id: 'shield', name: 'Shield', price: 25, icon: '🛡️', blurb: 'Blocks one thorn hit — no heart lost.' },
  { id: 'slow', name: 'Slow Charm', price: 20, icon: '🐢', blurb: 'The wyrm moves slower next level.' },
  { id: 'beacon', name: 'Beacon', price: 30, icon: '🧭', blurb: 'An arrow points to the next needed letter.' },
  { id: 'heart', name: 'Extra Heart', price: 40, icon: '❤️', blurb: 'Gain +1 heart right now (max 5).' },
];

export function createInventory() {
  return { shield: 0, slow: 0, beacon: 0, heart: 0, beaconActive: false, slowActive: false };
}

/** Try to buy an item. Returns { ok, reason } and mutates state on success. */
export function buyItem(state, itemId) {
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) return { ok: false, reason: 'Unknown item' };
  if (state.coins < item.price) return { ok: false, reason: 'Not enough coins' };
  if (itemId === 'heart' && state.hearts >= 5) return { ok: false, reason: 'Hearts already full (max 5)' };
  state.coins -= item.price;
  state.inventory[itemId] += 1;
  if (itemId === 'heart') state.hearts += 1;
  if (itemId === 'beacon') state.inventory.beaconActive = true;
  if (itemId === 'slow') state.inventory.slowActive = true;
  return { ok: true, reason: `${item.name} bought!` };
}

/** Consume a shield if one is held. Returns true when a hit was blocked. */
export function consumeShield(state) {
  if (state.inventory.shield > 0) { state.inventory.shield -= 1; return true; }
  return false;
}

export function shopSummaryLines(state) {
  return SHOP_ITEMS.map((item) => `${item.icon} ${item.name} — ${item.price} coins — owned: ${state.inventory[item.id]}`);
}
