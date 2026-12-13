// Dawn Cast's rules and state, with no drawing in it: the day timer, the
// cast/wait/bite/reel phase machine, the school, the catch log, the shop
// and the splash particles. The renderer only reads state; main.js feeds
// input in and plays the sound events the world queues up.
//
// Phases within a day: aim -> charging -> casting -> waiting (calm,
// approach, nibble, bite) -> reeling -> caught / escaped -> aim again,
// until the day timer runs out and the Day's Catch sheet appears.
import {
  AGAIN_BUTTON, CAST_ZONE, DAY_SECONDS, DAY_TARGET_COINS, SHOP_BUTTON,
  START_BUTTON, WATER_Y, clamp, pointInRect,
} from './config.js';
import { createSchool, nearestFish, restockFish, updateSchool } from './fish.js';
import {
  beginCharge, bobberPosition, createCastState, launchCast,
  updateCharge, updateFlight,
} from './cast.js';
import { createReelState, startReel, updateReel } from './reel.js';
import { buyUpgrade, createCatchLog, recordCatch } from './log.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_END = 'end';

/** Shop panel geometry, shared with the renderer so clicks match pixels. */
export const SHOP_PANEL = { x: 330, y: 138, width: 620, height: 470 };
export const BAIT_BUY_BUTTON = { x: 838, y: 316, width: 84, height: 44 };
export const ROD_BUY_BUTTON = { x: 838, y: 450, width: 84, height: 44 };
export const SHOP_CLOSE_BUTTON = { x: 540, y: 548, width: 200, height: 48 };

/** The end-of-day sheet and its shop column. */
export const END_PANEL = { x: 190, y: 84, width: 900, height: 648 };
export const END_BAIT_BUTTON = { x: 946, y: 466, width: 104, height: 42 };
export const END_ROD_BUTTON = { x: 946, y: 548, width: 104, height: 42 };

export function createWorld(random) {
  const state = {
    screen: SCREEN_TITLE,
    phase: 'aim',
    elapsed: 0,
    timeLeft: DAY_SECONDS,
    target: DAY_TARGET_COINS,
    school: createSchool(random, 0),
    cast: createCastState(),
    reel: createReelState(),
    log: createCatchLog(),
    wallet: { coins: 0, bait: 0, rod: 0 },
    shopOpen: false,
    paused: false,
    biteStage: 'calm', // calm | approach | nibble | bite
    biteTimer: 0,
    interestedSlot: -1,
    phaseTimer: 0,
    lastCatch: null,
    message: '',
    messageTimer: 0,
    particles: [],
    ripples: [],
    events: [], // sound cues for main.js: 'plop', 'bite', 'caught', ...
    rippleTimer: 0.4,
    castsMade: 0,
  };

  function queueEvent(name) {
    state.events.push(name);
  }

  function showMessage(text, seconds = 2.2) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function spawnSplash(x, y, count, color = '#dff4ff') {
    for (let index = 0; index < count; index += 1) {
      const angle = -Math.PI / 2 + (random() - 0.5) * 1.7;
      const speed = 90 + random() * 230;
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0, maxLife: 0.45 + random() * 0.5,
        size: 2 + random() * 3.5, color, gravity: 620,
      });
    }
    state.ripples.push({ x, y: WATER_Y + 6, radius: 6, alpha: 0.75 });
  }

  function spawnSparkles(x, y) {
    for (let index = 0; index < 26; index += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 40 + random() * 150;
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        life: 0, maxLife: 0.7 + random() * 0.6,
        size: 2.5 + random() * 3, color: '#ffd94d', gravity: 190,
      });
    }
  }

  /** Back to aiming, ready for the next cast (or the end of the day). */
  function nextCast() {
    state.cast.bobber = null;
    state.cast.flight = null;
    state.cast.power = 0;
    state.reel.fish = null;
    state.biteStage = 'calm';
    state.interestedSlot = -1;
    if (state.timeLeft <= 0) {
      state.screen = SCREEN_END;
      state.phase = 'aim';
      queueEvent('caught');
    } else {
      state.phase = 'aim';
    }
  }

  function releaseInterestedFish(flee) {
    if (state.interestedSlot >= 0) {
      const fish = state.school[state.interestedSlot];
      if (fish && (fish.mood === 'interested' || fish.mood === 'nibbling')) {
        fish.mood = flee ? 'fleeing' : 'swim';
        fish.moodTimer = 1.1;
        if (flee) fish.direction = fish.x < 700 ? -1 : 1;
      }
    }
    state.interestedSlot = -1;
  }

  function startDay() {
    state.screen = SCREEN_PLAY;
    state.phase = 'aim';
    state.timeLeft = DAY_SECONDS;
    state.log = createCatchLog();
    state.lastCatch = null;
    state.shopOpen = false;
    state.paused = false;
    state.castsMade = 0;
    state.cast = createCastState();
    state.reel = createReelState();
    state.school = createSchool(random, state.wallet.bait);
    showMessage('Cast near a fish shadow — land on the marker for a perfect cast!', 3.4);
  }

  function hookFish() {
    const slot = state.interestedSlot;
    const fish = state.school[slot];
    if (!fish) return;
    const bobberX = state.cast.bobber.x;
    fish.mood = 'hooked';
    startReel(state.reel, fish, slot, bobberX, random);
    // A newcomer takes the hooked fish's place in the lake.
    restockFish(state.school, slot, random, state.wallet.bait);
    state.interestedSlot = -1;
    state.cast.bobber = null;
    state.phase = 'reeling';
    spawnSplash(bobberX, WATER_Y, 30);
    queueEvent('splash');
    showMessage('Hooked! Hold to reel — release before the line turns red!', 2.6);
  }

  function landFish() {
    const fish = state.reel.fish;
    const entry = recordCatch(state.log, fish);
    state.wallet.coins += fish.value;
    state.lastCatch = entry;
    state.phase = 'caught';
    state.phaseTimer = 2.8;
    spawnSparkles(372, 400);
    queueEvent('caught');
    queueEvent('coin');
  }

  function loseFish(reason) {
    state.phase = 'escaped';
    state.phaseTimer = 1.9;
    showMessage(reason, 2.4);
  }

  // ---- input -----------------------------------------------------------

  function press(x, y) {
    if (state.screen === SCREEN_TITLE) {
      if (x < 0 || pointInRect(x, y, START_BUTTON)) startDay();
      return;
    }
    if (state.screen === SCREEN_END) {
      if (pointInRect(x, y, END_BAIT_BUTTON)) { shopBuy('bait'); return; }
      if (pointInRect(x, y, END_ROD_BUTTON)) { shopBuy('rod'); return; }
      if (x < 0 || pointInRect(x, y, AGAIN_BUTTON)) startDay();
      return;
    }
    if (state.paused) { state.paused = false; return; }
    if (state.shopOpen) {
      if (pointInRect(x, y, BAIT_BUY_BUTTON)) shopBuy('bait');
      else if (pointInRect(x, y, ROD_BUY_BUTTON)) shopBuy('rod');
      else if (x < 0 || pointInRect(x, y, SHOP_CLOSE_BUTTON)) state.shopOpen = false;
      return;
    }
    if (state.phase === 'aim' && pointInRect(x, y, SHOP_BUTTON)) {
      state.shopOpen = true;
      return;
    }
    if (state.phase === 'aim') {
      beginCharge(state.cast);
      state.phase = 'charging';
    } else if (state.phase === 'waiting') {
      if (state.biteStage === 'bite') hookFish();
      else {
        releaseInterestedFish(false);
        showMessage('Reeled in empty. Wait for the bobber to plunge!', 2);
        nextCast();
      }
    } else if (state.phase === 'caught' || state.phase === 'escaped') {
      nextCast();
    }
    // During reeling, holding is read directly by step(); a press alone
    // does nothing extra, which is exactly the rhythm the fight wants.
  }

  function release() {
    if (state.screen !== SCREEN_PLAY || state.paused || state.shopOpen) return;
    if (state.phase === 'charging') {
      launchCast(state.cast);
      state.phase = 'casting';
      state.castsMade += 1;
      queueEvent('cast');
    }
  }

  function movePointer(x) {
    if (state.phase === 'aim' || state.phase === 'charging') {
      state.cast.aimX = clamp(x, CAST_ZONE.minX, CAST_ZONE.maxX);
    }
  }

  function shopBuy(itemId) {
    const before = state.wallet.coins;
    const message = buyUpgrade(state.wallet, itemId);
    showMessage(message, 2.6);
    queueEvent(state.wallet.coins < before ? 'coin' : 'denied');
  }

  function toggleShop() {
    if (state.screen !== SCREEN_PLAY) return;
    if (state.shopOpen) state.shopOpen = false;
    else if (state.phase === 'aim') state.shopOpen = true;
    else showMessage('The shop opens between casts.', 1.8);
  }

  function togglePause() {
    if (state.shopOpen) { state.shopOpen = false; return; }
    if (state.screen === SCREEN_PLAY) state.paused = !state.paused;
  }

  // ---- simulation ------------------------------------------------------

  function updateWaiting(dt) {
    const bobber = state.cast.bobber;
    if (!bobber) return;
    if (state.biteStage === 'calm') {
      bobber.dip = 0;
      state.biteTimer -= dt;
      if (state.biteTimer <= 0) {
        const reach = 360 + state.wallet.bait * 80 + (state.cast.perfect ? 160 : 0);
        const found = nearestFish(state.school, bobber.x, WATER_Y + 60, reach);
        if (found) {
          found.fish.mood = 'interested';
          state.interestedSlot = found.slot;
          state.biteStage = 'approach';
        } else {
          state.biteTimer = 1.1; // nothing near; keep waiting for a passer-by
        }
      }
    } else if (state.biteStage === 'approach') {
      const fish = state.school[state.interestedSlot];
      bobber.dip = Math.max(0, bobber.dip - dt * 20);
      if (!fish) { state.biteStage = 'calm'; state.biteTimer = 0.6; return; }
      if (Math.hypot(fish.x - bobber.x, fish.y - (WATER_Y + 44)) < Math.max(54, fish.length * 0.55)) {
        fish.mood = 'nibbling';
        state.biteStage = 'nibble';
        state.biteTimer = 0.55 + random() * 0.5;
        queueEvent('nibble');
      }
    } else if (state.biteStage === 'nibble') {
      bobber.dip = 5 + Math.sin(state.elapsed * 16) * 4;
      state.biteTimer -= dt;
      if (state.biteTimer <= 0) {
        state.biteStage = 'bite';
        state.biteTimer = 0.82 + state.wallet.rod * 0.13;
        bobber.dip = 17;
        spawnSplash(bobber.x, WATER_Y, 12);
        queueEvent('bite');
      }
    } else if (state.biteStage === 'bite') {
      bobber.dip = 17 + Math.sin(state.elapsed * 22) * 3;
      state.biteTimer -= dt;
      if (state.biteTimer <= 0) {
        releaseInterestedFish(true);
        queueEvent('splash');
        loseFish('Too slow — it spat the hook and bolted!');
      }
    }
  }

  function updateParticles(dt) {
    for (let index = state.particles.length - 1; index >= 0; index -= 1) {
      const particle = state.particles[index];
      particle.life += dt;
      if (particle.life >= particle.maxLife) {
        state.particles.splice(index, 1);
        continue;
      }
      particle.vy += particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
    for (let index = state.ripples.length - 1; index >= 0; index -= 1) {
      const ripple = state.ripples[index];
      ripple.radius += 46 * dt;
      ripple.alpha -= 0.55 * dt;
      if (ripple.alpha <= 0) state.ripples.splice(index, 1);
    }
    // Idle ripples and rising bubbles keep the water alive.
    state.rippleTimer -= dt;
    if (state.rippleTimer <= 0) {
      state.rippleTimer = 0.5 + random() * 0.9;
      state.ripples.push({
        x: 380 + random() * 840, y: WATER_Y + 8 + random() * 26,
        radius: 4, alpha: 0.35,
      });
      state.particles.push({
        x: 380 + random() * 840, y: WATER_Y + 190 + random() * 70,
        vx: 0, vy: -26 - random() * 22,
        life: 0, maxLife: 2.4, size: 2 + random() * 2.5,
        color: 'rgba(220,245,255,0.7)', gravity: -8,
      });
    }
  }

  /**
   * Advance one fixed step. `input` is { holding, direction }: holding is
   * mouse-or-SPACE currently down (reeling), direction -1/0/1 nudges aim.
   */
  function step(dt, input) {
    state.elapsed += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    updateParticles(dt);

    const bobber = state.cast.bobber
      ? { x: state.cast.bobber.x, y: state.cast.bobber.y }
      : null;
    if (!state.paused) updateSchool(state.school, dt, bobber, state.elapsed);
    if (state.screen !== SCREEN_PLAY || state.paused || state.shopOpen) return;

    state.timeLeft -= dt;
    if (state.timeLeft <= 0
      && state.phase !== 'reeling' && state.phase !== 'caught') {
      state.timeLeft = 0;
      releaseInterestedFish(false);
      nextCast(); // sees the empty timer and opens the Day's Catch sheet
      return;
    }

    if (state.phase === 'aim') {
      if (input.direction !== 0) {
        state.cast.aimX = clamp(
          state.cast.aimX + input.direction * 340 * dt,
          CAST_ZONE.minX, CAST_ZONE.maxX,
        );
      }
    } else if (state.phase === 'charging') {
      updateCharge(state.cast, dt);
    } else if (state.phase === 'casting') {
      if (updateFlight(state.cast, dt)) {
        state.phase = 'waiting';
        state.biteStage = 'calm';
        const keen = state.cast.perfect ? 0.55 : 1;
        state.biteTimer = Math.max(0.4, (1.1 + random() * 1.7 - state.wallet.bait * 0.28) * keen);
        spawnSplash(state.cast.bobber.x, WATER_Y, state.cast.perfect ? 26 : 16);
        queueEvent('plop');
        if (state.cast.perfect) showMessage('Perfect cast! Something is already curious…', 2);
      }
    } else if (state.phase === 'waiting') {
      updateWaiting(dt);
    } else if (state.phase === 'reeling') {
      if (input.holding) queueEvent('reel');
      const outcome = updateReel(state.reel, dt, input.holding, state.wallet.rod, random);
      if (state.reel.splashed) {
        spawnSplash(state.reel.x, WATER_Y, 34);
        queueEvent('splash');
      }
      if (outcome === 'caught') landFish();
      else if (outcome === 'snapped') {
        queueEvent('snap');
        spawnSplash(state.reel.x, WATER_Y, 40);
        loseFish('Snap! The line gave way — ease off in the red.');
      }
    } else if (state.phase === 'caught' || state.phase === 'escaped') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) nextCast();
    }
  }

  return {
    state,
    startDay,
    press,
    release,
    movePointer,
    toggleShop,
    togglePause,
    step,
    spawnSplash,
    bobberNow: () => bobberPosition(state.cast, state.elapsed),
  };
}
