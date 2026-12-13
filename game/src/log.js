// The catch log and the little tackle shop.
//
// Every landed fish is written into the day's log with its species,
// weight and coin value; the log panel on the right of the screen and the
// end-of-day "Day's Catch" sheet both read from here. Coins earned can be
// spent between casts on better bait (rarer fish, keener bites) and a
// stronger rod (faster winding, gentler tension, a wider hook window).
import { SPECIES } from './fish.js';

export function createCatchLog() {
  return {
    entries: [], // { speciesIndex, weightKg, value }
    totalValue: 0, // everything caught today, spent or not
  };
}

/** Write a landed fish into the log. Returns the entry that was added. */
export function recordCatch(log, fish) {
  const entry = {
    speciesIndex: fish.speciesIndex,
    weightKg: fish.weightKg,
    value: fish.value,
  };
  log.entries.push(entry);
  log.totalValue += fish.value;
  return entry;
}

/** The heaviest fish in the log, or null before the first catch. */
export function biggestCatch(log) {
  let best = null;
  for (const entry of log.entries) {
    if (!best || entry.weightKg > best.weightKg) best = entry;
  }
  return best;
}

/** A one-line summary of a log entry, e.g. "Rainbow Trout · 1.4 kg · 82". */
export function describeEntry(entry) {
  const species = SPECIES[entry.speciesIndex];
  return `${species.name} · ${entry.weightKg.toFixed(1)} kg · ${entry.value} coins`;
}

/** The two upgrade tracks sold in the shop, three levels each. */
export const SHOP_ITEMS = [
  {
    id: 'bait',
    name: 'Better Bait',
    blurb: 'Rarer fish notice you, and bites come sooner.',
    levels: ['Worms', 'Sweetcorn', 'Glow Lures', 'Golden Dough'],
    costs: [80, 160, 280],
  },
  {
    id: 'rod',
    name: 'Stronger Rod',
    blurb: 'Wind faster, strain the line less, hook more surely.',
    levels: ['Bamboo Rod', 'Cane Rod', 'Carbon Rod', 'Dawnmaster Rod'],
    costs: [100, 190, 320],
  },
];

export const MAX_UPGRADE_LEVEL = 3;

/** The price of the next level of an item, or null when it is maxed out. */
export function nextUpgradeCost(item, currentLevel) {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return null;
  return item.costs[currentLevel];
}

/**
 * Try to buy the next level of a shop item. `wallet` is { coins, bait,
 * rod }; on success the coins are spent and the level rises. Returns a
 * short message for the banner either way.
 */
export function buyUpgrade(wallet, itemId) {
  const item = SHOP_ITEMS.find((candidate) => candidate.id === itemId);
  const level = wallet[itemId];
  const cost = nextUpgradeCost(item, level);
  if (cost === null) return `${item.name} is already the best there is.`;
  if (wallet.coins < cost) return `Not enough coins — ${item.levels[level + 1]} costs ${cost}.`;
  wallet.coins -= cost;
  wallet[itemId] = level + 1;
  return `${item.levels[level + 1]} ready for the next cast!`;
}
