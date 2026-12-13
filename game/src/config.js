// Dawn Cast — shared geometry, timing and palette.
//
// The lake is drawn on a fixed 1280x800 logical canvas and scaled to the
// window by the renderer, so every rule and every screenshot uses the same
// coordinates whatever the display size. The dock sits on the left, the
// open water in the middle, and the catch log down the right-hand side.

export const FIELD = { width: 1280, height: 800 };
export const STEP = 1 / 60;

/** Length of one fishing day, in seconds, and the coin target for the day. */
export const DAY_SECONDS = 180;
export const DAY_TARGET_COINS = 500;

/** Where the water surface sits; everything below this line is underwater. */
export const WATER_Y = 478;

/** The wooden dock the angler stands on, and the angler's anchor point. */
export const DOCK = { x: 0, deckY: 462, width: 330, plankHeight: 16 };
export const ANGLER = { x: 196, feetY: DOCK.deckY, handX: 238, handY: 372 };

/** Resting position of the rod tip; it bends away from here under load. */
export const ROD_TIP = { x: 356, y: 286 };

/** Bobbers can land anywhere in this stretch of open water. */
export const CAST_ZONE = { minX: 440, maxX: 968 };

/** The catch-log panel down the right side of the screen. */
export const LOG_PANEL = { x: 1006, y: 84, width: 252, height: 548 };

/** Clickable HUD buttons, shared by the renderer and the click handling. */
export const SHOP_BUTTON = { x: 884, y: 22, width: 104, height: 40 };
export const START_BUTTON = { x: 470, y: 560, width: 340, height: 62 };
export const AGAIN_BUTTON = { x: 470, y: 664, width: 340, height: 58 };

export const PALETTE = {
  ink: '#17303e',
  paper: '#fff7e8',
  cream: '#ffe9bd',
  muted: '#cfe3e8',
  gold: '#ffc94d',
  coin: '#ffd94d',
  danger: '#ff5a4d',
  good: '#7ee08a',
  panel: 'rgba(16, 42, 56, 0.84)',
  panelEdge: 'rgba(255, 233, 189, 0.55)',
  line: 'rgba(255, 250, 235, 0.92)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const DISPLAY_FONT = 'Georgia, "Times New Roman", serif';

/** Where the best day's total is kept between visits (this browser only). */
export const BEST_KEY = 'dawn-cast.best-day';

/** Clamp a number into a range. */
export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

/** Linear interpolation between two numbers. */
export function lerp(from, to, amount) {
  return from + (to - from) * amount;
}

/** True when a point falls inside a rectangle. */
export function pointInRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

/** Format seconds as m:ss for the day timer. */
export function formatClock(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}
