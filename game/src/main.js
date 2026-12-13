// Dawn Cast — boot and the one loop.
//
// Input events go straight to the world (press / release / aim), the
// simulation advances in fixed 1/60 s steps whatever the display rate,
// sound cues queued by the world are played, and the renderer paints.
// ?seed=N fixes the lake; ?shot=start|play|shop|end&seed=N stages that
// scene, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { SCREEN_END, createWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; longer stalls are dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best day lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let announcedScreen = '';

  function announce(message) {
    status.textContent = message;
  }

  const input = createInput(canvas, renderer.toLogical, {
    press(x, y) {
      audio.unlock();
      world.press(x, y);
    },
    release() {
      world.release();
    },
    move(x) {
      world.movePointer(x);
    },
    shop() {
      audio.unlock();
      world.toggleShop();
    },
    pause() {
      world.togglePause();
    },
    restart() {
      world.startDay();
      announce('A new dawn. Cast near a fish shadow.');
    },
  });

  /** Play every sound cue the world queued during the last steps. */
  function drainSoundEvents() {
    const events = world.state.events;
    for (const event of events) {
      if (event === 'cast') audio.castWhoosh();
      else if (event === 'plop') audio.plop();
      else if (event === 'nibble') audio.nibble();
      else if (event === 'bite') audio.bite();
      else if (event === 'splash') audio.splash(true);
      else if (event === 'reel') audio.reelClick();
      else if (event === 'snap') audio.snap();
      else if (event === 'caught') audio.caught();
      else if (event === 'coin') audio.coin();
      else if (event === 'denied') audio.denied();
    }
    events.length = 0;
  }

  /** Keep the screen-reader line and the best day in step with the game. */
  function watchState() {
    const { state } = world;
    if (state.screen !== announcedScreen) {
      announcedScreen = state.screen;
      if (state.screen === SCREEN_END) {
        if (state.log.totalValue > best) {
          best = state.log.totalValue;
          saveBest(best);
        }
        announce(`Day over. ${state.log.entries.length} fish, `
          + `${state.log.totalValue} coins of catch. Best day ${best}.`);
      } else if (state.screen === 'play') {
        announce('Fishing. Hold to charge a cast, release to throw.');
      }
    }
    if (state.phase === 'caught' && state.lastCatch) {
      const entry = state.lastCatch;
      announce(`Caught a fish worth ${entry.value} coins. `
        + `${state.log.entries.length} in the log.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (accumulator >= STEP) {
      world.step(STEP, { holding: input.holding(), direction: input.direction() });
      accumulator -= STEP;
    }
    drainSoundEvents();
    watchState();
    renderer.draw(world.state, best);
  }

  // Leaving the tab pauses the day rather than letting it drain unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.state.screen === 'play' && !world.state.paused) {
      world.togglePause();
    }
  });

  announce('Dawn Cast. Press Space or click Start Fishing.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
