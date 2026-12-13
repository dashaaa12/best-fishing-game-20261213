// Keyboard and pointer input for Dawn Cast.
//
// The whole game runs on one verb — press, hold, release — so input is
// reported as press/release events (with logical coordinates for clicks
// on buttons) plus two polled values the loop reads each step: whether
// the player is currently holding (charging / reeling) and an aim
// direction from A/D or the arrow keys.

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

export function createInput(canvas, toLogical, handlers) {
  let pointerHeld = false;
  let spaceHeld = false;
  let left = false;
  let right = false;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (event.code === 'Space' || event.code === 'Enter') {
      if (!event.repeat) {
        spaceHeld = true;
        handlers.press(-1, -1);
      }
    } else if (event.code === 'KeyB') {
      if (!event.repeat) handlers.shop();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) handlers.pause();
    } else if (event.code === 'KeyR') {
      if (!event.repeat) handlers.restart();
    } else return;
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (event.code === 'Space' || event.code === 'Enter') {
      spaceHeld = false;
      handlers.release();
    }
  });

  // A key or pointer released while the tab is hidden never sends its
  // up event: let go of everything on blur so the line never sticks.
  window.addEventListener('blur', () => {
    if (pointerHeld || spaceHeld) handlers.release();
    pointerHeld = false;
    spaceHeld = false;
    left = false;
    right = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    pointerHeld = true;
    canvas.setPointerCapture(event.pointerId);
    const point = toLogical(event.clientX, event.clientY);
    handlers.press(point.x, point.y);
    event.preventDefault();
  });
  canvas.addEventListener('pointerup', () => {
    pointerHeld = false;
    handlers.release();
  });
  canvas.addEventListener('pointercancel', () => {
    pointerHeld = false;
    handlers.release();
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    handlers.move(point.x, point.y);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** True while the mouse button or SPACE is held down. */
    holding() {
      return pointerHeld || spaceHeld;
    },
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
  };
}
