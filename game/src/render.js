// Drawing only: world state in, pixels out. A dawn lake in layered canvas
// shapes — gradient sky, low sun, pine ridges, reflective water with fish
// shadows beneath it, a wooden dock and a silhouetted angler — plus the
// HUD, catch log, tackle shop and end-of-day sheet. The 1280x800 field is
// scaled to fit the window and centred.
import {
  AGAIN_BUTTON, ANGLER, DAY_TARGET_COINS, DISPLAY_FONT, DOCK, FIELD, FONT,
  LOG_PANEL, PALETTE, ROD_TIP, SHOP_BUTTON, START_BUTTON, WATER_Y,
  clamp, formatClock, lerp,
} from './config.js';
import { SPECIES } from './fish.js';
import { landingXForPower, previewArcPoints } from './cast.js';
import { tensionZone } from './reel.js';
import { MAX_UPGRADE_LEVEL, SHOP_ITEMS, biggestCatch, nextUpgradeCost } from './log.js';
import {
  BAIT_BUY_BUTTON, END_BAIT_BUTTON, END_PANEL, END_ROD_BUTTON,
  ROD_BUY_BUTTON, SCREEN_END, SCREEN_PLAY, SCREEN_TITLE,
  SHOP_CLOSE_BUTTON, SHOP_PANEL,
} from './world.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, ratio: 1 };

  function resize() {
    view.ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * view.ratio);
    canvas.height = Math.round(window.innerHeight * view.ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }
  resize();
  window.addEventListener('resize', resize);

  /** Convert a pointer event's client coordinates to logical field ones. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) * view.ratio - view.x) / view.scale,
      y: ((clientY - rect.top) * view.ratio - view.y) / view.scale,
    };
  }

  // ---- small helpers ----------------------------------------------------

  function text(value, x, y, size, color, align = 'left', weight = 600, font = FONT) {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function roundedRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  function panel(x, y, width, height, radius = 18) {
    ctx.save();
    ctx.shadowColor = 'rgba(10, 30, 45, 0.45)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    roundedRect(x, y, width, height, radius);
    ctx.fillStyle = PALETTE.panel;
    ctx.fill();
    ctx.restore();
    roundedRect(x, y, width, height, radius);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function button(rect, label, options = {}) {
    const { fill = '#e8873a', ink = '#fff8ec', size = 21, disabled = false } = options;
    ctx.save();
    if (!disabled) {
      ctx.shadowColor = 'rgba(10, 30, 45, 0.4)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
    }
    roundedRect(rect.x, rect.y, rect.width, rect.height, 14);
    ctx.fillStyle = disabled ? '#5d707c' : fill;
    ctx.fill();
    ctx.restore();
    roundedRect(rect.x, rect.y, rect.width, rect.height, 14);
    ctx.strokeStyle = 'rgba(255, 248, 236, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(label, rect.x + rect.width / 2, rect.y + rect.height / 2 + size * 0.36,
      size, disabled ? '#c8d4da' : ink, 'center', 800);
  }

  function coinIcon(x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.coin;
    ctx.fill();
    ctx.strokeStyle = '#c9930a';
    ctx.lineWidth = 2;
    ctx.stroke();
    text('¢', x, y + radius * 0.42, radius * 1.15, '#9a6d05', 'center', 900);
  }

  // ---- the lake ---------------------------------------------------------

  function drawSky(state) {
    const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
    sky.addColorStop(0, '#2c3e63');
    sky.addColorStop(0.42, '#7a5a7e');
    sky.addColorStop(0.72, '#e07a5f');
    sky.addColorStop(1, '#ffb26b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, WATER_Y);

    // The low sun and its glow, just clearing the far ridge.
    const sunX = 872;
    const sunY = WATER_Y - 88;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 300);
    glow.addColorStop(0, 'rgba(255, 214, 140, 0.85)');
    glow.addColorStop(0.35, 'rgba(255, 170, 100, 0.35)');
    glow.addColorStop(1, 'rgba(255, 160, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 320, sunY - 320, 640, 340);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe3a3';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sunX, sunY, 36, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3cf';
    ctx.fill();

    // Dawn clouds: soft pink ellipses drifting very slowly.
    ctx.fillStyle = 'rgba(255, 190, 170, 0.5)';
    const clouds = [[210, 108, 150], [520, 76, 190], [1010, 128, 170], [1180, 70, 130], [700, 150, 120]];
    for (const [cx, cy, w] of clouds) {
      const drift = Math.sin(state.elapsed * 0.02 + cx) * 14;
      for (const [ox, oy, s] of [[0, 0, 1], [-0.32, 8, 0.7], [0.34, 6, 0.75]]) {
        ctx.beginPath();
        ctx.ellipse(cx + drift + ox * w, cy + oy, w * 0.32 * s, 17 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Birds heading out over the water.
    ctx.strokeStyle = 'rgba(40, 45, 70, 0.8)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let index = 0; index < 5; index += 1) {
      const bx = 300 + index * 64 + Math.sin(state.elapsed * 0.12 + index) * 22;
      const by = 150 + (index % 3) * 26 + Math.cos(state.elapsed * 0.5 + index * 2) * 5;
      const flap = Math.sin(state.elapsed * 6 + index * 1.7) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 13, by - flap);
      ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
      ctx.quadraticCurveTo(bx + 4, by + 3, bx + 13, by - flap);
      ctx.stroke();
    }

    drawRidge('#4a4468', 392, [0, 120, 300, 470, 660, 850, 1040, 1280],
      [392, 318, 372, 288, 360, 322, 378, 340]);
    drawRidge('#2e3d52', 452, [0, 170, 360, 560, 760, 960, 1140, 1280],
      [430, 372, 424, 366, 420, 384, 432, 398]);
    drawPineShore();
  }

  function drawRidge(color, baseY, xs, ys) {
    ctx.beginPath();
    ctx.moveTo(0, WATER_Y);
    for (let index = 0; index < xs.length; index += 1) ctx.lineTo(xs[index], ys[index]);
    ctx.lineTo(FIELD.width, WATER_Y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    void baseY;
  }

  function drawPineShore() {
    ctx.fillStyle = '#22384a';
    ctx.fillRect(0, WATER_Y - 26, FIELD.width, 26);
    for (let x = 6; x < FIELD.width; x += 26) {
      const height = 34 + ((x * 37) % 29);
      const base = WATER_Y - 14;
      ctx.beginPath();
      ctx.moveTo(x, base - height);
      ctx.lineTo(x - 11, base);
      ctx.lineTo(x + 11, base);
      ctx.closePath();
      ctx.fillStyle = x % 52 === 6 ? '#1b2f40' : '#274257';
      ctx.fill();
    }
  }

  function drawWater(state) {
    const water = ctx.createLinearGradient(0, WATER_Y, 0, FIELD.height);
    water.addColorStop(0, '#e8906a');
    water.addColorStop(0.14, '#7d7f92');
    water.addColorStop(0.34, '#2f6d86');
    water.addColorStop(1, '#123a4e');
    ctx.fillStyle = water;
    ctx.fillRect(0, WATER_Y, FIELD.width, FIELD.height - WATER_Y);

    // Sun glitter path.
    for (let row = 0; row < 26; row += 1) {
      const y = WATER_Y + 12 + row * 11;
      const spread = 26 + row * 7;
      const wobble = Math.sin(state.elapsed * 2.2 + row * 1.9) * 16;
      ctx.strokeStyle = `rgba(255, 205, 130, ${0.5 - row * 0.016})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(872 - spread + wobble, y);
      ctx.lineTo(872 + spread + wobble, y);
      ctx.stroke();
    }

    // Gentle surface wavelets.
    ctx.strokeStyle = 'rgba(255, 240, 220, 0.28)';
    ctx.lineWidth = 2;
    for (let index = 0; index < 34; index += 1) {
      const x = (index * 173 + Math.sin(state.elapsed * 0.7 + index) * 18) % FIELD.width;
      const y = WATER_Y + 10 + ((index * 61) % 120);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 16, y - 3, x + 34, y);
      ctx.stroke();
    }

    // Underwater light shafts and the lake bed.
    ctx.fillStyle = 'rgba(255, 220, 160, 0.06)';
    for (const x of [520, 760, 1010]) {
      ctx.beginPath();
      ctx.moveTo(x, WATER_Y);
      ctx.lineTo(x + 90, WATER_Y);
      ctx.lineTo(x + 190, FIELD.height);
      ctx.lineTo(x + 40, FIELD.height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#0d2c3c';
    ctx.beginPath();
    ctx.moveTo(0, FIELD.height);
    ctx.lineTo(0, 772);
    for (let x = 0; x <= FIELD.width; x += 90) {
      ctx.quadraticCurveTo(x + 45, 758 + ((x * 13) % 17), x + 90, 772);
    }
    ctx.lineTo(FIELD.width, FIELD.height);
    ctx.closePath();
    ctx.fill();
    drawWeedsAndRocks(state);
  }

  function drawWeedsAndRocks(state) {
    ctx.strokeStyle = 'rgba(64, 150, 110, 0.75)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const baseX of [420, 610, 820, 1080, 1230]) {
      for (let blade = -2; blade <= 2; blade += 1) {
        const sway = Math.sin(state.elapsed * 1.1 + baseX + blade) * 9;
        ctx.beginPath();
        ctx.moveTo(baseX + blade * 9, 786);
        ctx.quadraticCurveTo(baseX + blade * 12 + sway, 724, baseX + blade * 15 + sway * 1.7, 676 - Math.abs(blade) * 12);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#1d465c';
    for (const [x, y, w] of [[500, 782, 90], [930, 788, 120], [1180, 780, 80]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, w / 2, 17, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    // Lily pads near the dock.
    for (const [x, y, r] of [[392, WATER_Y + 26, 30], [452, WATER_Y + 48, 22], [968, WATER_Y + 30, 26]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.32, 0, 0.35, Math.PI * 2 - 0.35);
      ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = '#3d7d57';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(398, WATER_Y + 18, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#f6a8c1';
    ctx.fill();
  }

  // ---- fish -------------------------------------------------------------

  /**
   * Draw one fish centred at (x, y), facing `direction` (1 right, -1
   * left), rotated by `angle`. `alpha` < 1 makes the underwater shadow.
   */
  function drawFish(fish, x, y, direction, angle, alpha, scale = 1) {
    const species = SPECIES[fish.speciesIndex];
    const length = fish.length * scale;
    const height = length * (species.id === 'pike' ? 0.24 : 0.36);
    const wag = Math.sin(fish.phase) * length * 0.09;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle * direction);
    ctx.scale(direction, 1);

    // Tail fin.
    ctx.beginPath();
    ctx.moveTo(-length * 0.38, 0);
    ctx.lineTo(-length * 0.62, -height * 0.62 + wag);
    ctx.lineTo(-length * 0.54, wag * 0.4);
    ctx.lineTo(-length * 0.62, height * 0.62 + wag);
    ctx.closePath();
    ctx.fillStyle = species.fin;
    ctx.fill();

    // Body.
    const bodyGradient = ctx.createLinearGradient(0, -height / 2, 0, height / 2);
    bodyGradient.addColorStop(0, species.body);
    bodyGradient.addColorStop(0.62, species.body);
    bodyGradient.addColorStop(1, species.belly);
    ctx.beginPath();
    ctx.moveTo(length * 0.5, 0);
    ctx.quadraticCurveTo(length * 0.22, -height * 0.58, -length * 0.18, -height * 0.42);
    ctx.quadraticCurveTo(-length * 0.44, -height * 0.2, -length * 0.44, 0);
    ctx.quadraticCurveTo(-length * 0.44, height * 0.2, -length * 0.18, height * 0.42);
    ctx.quadraticCurveTo(length * 0.22, height * 0.58, length * 0.5, 0);
    ctx.closePath();
    ctx.fillStyle = bodyGradient;
    ctx.fill();

    // Species stripe and markings, clipped to the body.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = species.stripe;
    ctx.globalAlpha = alpha * 0.85;
    if (species.id === 'perch') {
      for (let stripe = 0; stripe < 4; stripe += 1) {
        ctx.fillRect(-length * 0.28 + stripe * length * 0.17, -height / 2, length * 0.07, height);
      }
    } else if (species.id === 'koi') {
      for (const [ox, oy, r] of [[-0.2, -0.12, 0.13], [0.05, 0.14, 0.1], [0.28, -0.1, 0.08]]) {
        ctx.beginPath();
        ctx.ellipse(ox * length, oy * length, r * length, r * length * 0.62, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillRect(-length * 0.5, -height * 0.1, length, height * 0.2);
    }
    ctx.restore();
    ctx.globalAlpha = alpha;

    // Dorsal and side fins.
    ctx.beginPath();
    ctx.moveTo(-length * 0.05, -height * 0.44);
    ctx.quadraticCurveTo(length * 0.08, -height * 0.85, length * 0.24, -height * 0.4);
    ctx.closePath();
    ctx.fillStyle = species.fin;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(length * 0.12, height * 0.22, length * 0.13, height * 0.2, 0.7, 0, Math.PI * 2);
    ctx.fill();

    // Gill curve and eye.
    ctx.strokeStyle = 'rgba(20, 40, 55, 0.45)';
    ctx.lineWidth = Math.max(1.6, length * 0.022);
    ctx.beginPath();
    ctx.arc(length * 0.26, 0, height * 0.34, -1.1, 1.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(length * 0.36, -height * 0.14, Math.max(2.4, length * 0.045), 0, Math.PI * 2);
    ctx.fillStyle = '#12222e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(length * 0.375, -height * 0.19, Math.max(1, length * 0.016), 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Catfish whiskers.
    if (species.id === 'catfish') {
      ctx.strokeStyle = species.belly;
      ctx.lineWidth = 2.4;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(length * 0.48, side * height * 0.08);
        ctx.quadraticCurveTo(length * 0.66, side * height * 0.3, length * 0.78, side * height * 0.52);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSchool(state) {
    for (const fish of state.school) {
      const depth = clamp((fish.y - WATER_Y) / 300, 0, 1);
      const alpha = fish.mood === 'interested' || fish.mood === 'nibbling'
        ? 0.92 : 0.78 - depth * 0.3;
      drawFish(fish, fish.x, fish.y, fish.direction, fish.angle, alpha);
    }
  }

  // ---- dock, angler, rod, line ------------------------------------------

  function rodTipFor(state) {
    let bend = 0;
    if (state.phase === 'charging') bend = -state.cast.power * 34;
    else if (state.phase === 'reeling') bend = state.reel.tension * 58;
    else if (state.phase === 'waiting' && state.biteStage === 'bite') bend = 26;
    else if (state.phase === 'caught') bend = 18;
    return { x: ROD_TIP.x + bend, y: ROD_TIP.y + Math.abs(bend) * 0.55 };
  }

  function drawDockAndAngler(state) {
    // Posts down into the water.
    ctx.fillStyle = '#4a3423';
    for (const x of [36, 150, 292]) ctx.fillRect(x, DOCK.deckY, 20, 190);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (const x of [36, 150, 292]) ctx.fillRect(x, WATER_Y + 30, 20, 160);

    // Deck planks with gaps and grain.
    for (let plank = 0; plank < 6; plank += 1) {
      const x = plank * 56;
      ctx.fillStyle = plank % 2 ? '#7d5a38' : '#8a653f';
      ctx.fillRect(x, DOCK.deckY, 52, DOCK.plankHeight);
      ctx.strokeStyle = 'rgba(60, 38, 20, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + 4, DOCK.deckY + 6);
      ctx.lineTo(x + 48, DOCK.deckY + 5);
      ctx.moveTo(x + 4, DOCK.deckY + 12);
      ctx.lineTo(x + 48, DOCK.deckY + 12);
      ctx.stroke();
    }
    ctx.fillStyle = '#5f4228';
    ctx.fillRect(0, DOCK.deckY + DOCK.plankHeight, DOCK.width, 10);

    // Tackle box and a bucket of the day's catch beside the angler.
    roundedRect(96, DOCK.deckY - 34, 58, 34, 6);
    ctx.fillStyle = '#b84a3a';
    ctx.fill();
    ctx.fillStyle = '#8f3529';
    ctx.fillRect(96, DOCK.deckY - 34, 58, 10);
    ctx.strokeStyle = '#5d241c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(125, DOCK.deckY - 34, 16, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(268, DOCK.deckY - 38);
    ctx.lineTo(306, DOCK.deckY - 38);
    ctx.lineTo(300, DOCK.deckY);
    ctx.lineTo(274, DOCK.deckY);
    ctx.closePath();
    ctx.fillStyle = '#3f6d86';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(287, DOCK.deckY - 38, 19, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#9fd4e8';
    ctx.fill();

    drawAngler(state);
  }

  function drawAngler(state) {
    const x = ANGLER.x;
    const feet = ANGLER.feetY;
    const lean = state.phase === 'reeling' ? -7 : state.phase === 'charging' ? 5 : 0;
    ctx.save();
    ctx.translate(lean, 0);
    ctx.lineCap = 'round';

    // Legs and boots.
    ctx.strokeStyle = '#46617a';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(x - 4, feet - 62);
    ctx.lineTo(x - 14, feet - 6);
    ctx.moveTo(x + 8, feet - 62);
    ctx.lineTo(x + 20, feet - 6);
    ctx.stroke();
    ctx.fillStyle = '#5a3d24';
    ctx.fillRect(x - 30, feet - 10, 30, 10);
    ctx.fillRect(x + 8, feet - 10, 32, 10);

    // Coat body.
    ctx.beginPath();
    ctx.moveTo(x - 26, feet - 58);
    ctx.quadraticCurveTo(x - 30, feet - 118, x - 12, feet - 138);
    ctx.lineTo(x + 22, feet - 138);
    ctx.quadraticCurveTo(x + 34, feet - 100, x + 28, feet - 58);
    ctx.closePath();
    ctx.fillStyle = '#31566b';
    ctx.fill();
    ctx.fillStyle = '#e8873a';
    ctx.fillRect(x - 14, feet - 142, 38, 12); // scarf

    // Head and wide-brim hat.
    ctx.beginPath();
    ctx.arc(x + 5, feet - 160, 19, 0, Math.PI * 2);
    ctx.fillStyle = '#e8b08a';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + 5, feet - 172, 34, 8, -0.06, 0, Math.PI * 2);
    ctx.fillStyle = '#c9a24d';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + 3, feet - 180, 19, 13, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a6d2a';
    ctx.fillRect(x - 16, feet - 176, 38, 6);

    // Arms reaching to the rod handle.
    ctx.strokeStyle = '#31566b';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(x + 16, feet - 126);
    ctx.quadraticCurveTo(x + 42, feet - 108, ANGLER.handX - lean, ANGLER.handY + 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ANGLER.handX - lean, ANGLER.handY + 8, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#e8b08a';
    ctx.fill();
    ctx.restore();

    drawRodAndLine(state);
  }

  function drawRodAndLine(state) {
    const tip = rodTipFor(state);
    const handle = { x: ANGLER.handX - 26, y: ANGLER.handY + 26 };
    // Reel drum.
    ctx.beginPath();
    ctx.arc(ANGLER.handX - 6, ANGLER.handY + 24, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#22303c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ANGLER.handX - 6, ANGLER.handY + 24, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#c9d6de';
    ctx.fill();
    // The rod itself, bending toward the load.
    ctx.strokeStyle = '#4a3220';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(handle.x, handle.y);
    ctx.quadraticCurveTo(
      lerp(ANGLER.handX, tip.x, 0.45), lerp(ANGLER.handY, tip.y, 0.45) - 16,
      tip.x, tip.y,
    );
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 230, 190, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(handle.x, handle.y - 2);
    ctx.quadraticCurveTo(
      lerp(ANGLER.handX, tip.x, 0.45), lerp(ANGLER.handY, tip.y, 0.45) - 18,
      tip.x, tip.y - 1,
    );
    ctx.stroke();

    // The line, to bobber or hooked fish, sagging when slack.
    let target = null;
    let taut = 0.25;
    if (state.phase === 'reeling' && state.reel.fish) {
      target = { x: state.reel.x - state.reel.fish.length * 0.42, y: state.reel.y };
      taut = 0.35 + state.reel.tension * 0.65;
    } else if (state.phase === 'caught' && state.reel.fish) {
      target = { x: 372, y: 386 };
      taut = 0.8;
    } else if (state.cast.flight || state.cast.bobber) {
      target = bobberDrawPosition(state);
      taut = state.biteStage === 'bite' ? 0.75 : 0.3;
    }
    if (target) {
      const sag = (1 - taut) * Math.min(90, Math.abs(target.x - tip.x) * 0.16);
      ctx.strokeStyle = PALETTE.line;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo(
        (tip.x + target.x) / 2, (tip.y + target.y) / 2 + sag,
        target.x, target.y,
      );
      ctx.stroke();
    }
  }

  function bobberDrawPosition(state) {
    if (state.cast.flight) {
      const { fromX, fromY, toX, t } = state.cast.flight;
      return {
        x: lerp(fromX, toX, t),
        y: lerp(fromY, WATER_Y + 4, t) - Math.sin(t * Math.PI) * (120 + (toX - fromX) * 0.22),
      };
    }
    const bobber = state.cast.bobber;
    return {
      x: bobber.x,
      y: bobber.y + Math.sin(state.elapsed * 2.4 + bobber.x * 0.01) * 2.5 + bobber.dip,
    };
  }

  function drawBobber(state) {
    if (!state.cast.flight && !state.cast.bobber) return;
    const pos = bobberDrawPosition(state);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(Math.sin(state.elapsed * 3) * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, 10, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#e84a3a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI);
    ctx.fillStyle = '#fff6e8';
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,50,65,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e84a3a';
    ctx.fillRect(-2, -22, 4, 13);
    ctx.beginPath();
    ctx.arc(0, -24, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd94d';
    ctx.fill();
    ctx.restore();

    if (state.phase === 'waiting' && state.biteStage === 'bite') {
      const pulse = 1 + Math.sin(state.elapsed * 14) * 0.14;
      ctx.save();
      ctx.translate(pos.x + 30, pos.y - 58);
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fillStyle = '#ffcf3f';
      ctx.fill();
      ctx.strokeStyle = '#fff6e8';
      ctx.lineWidth = 4;
      ctx.stroke();
      text('!', 0, 15, 40, '#8a4b00', 'center', 900);
      ctx.restore();
    } else if (state.phase === 'waiting' && state.biteStage === 'nibble') {
      text('· · ·', pos.x + 26, pos.y - 34, 30, '#fff6e8', 'center', 900);
    }
  }

  function drawAimAndPower(state) {
    if (state.screen !== SCREEN_PLAY || state.shopOpen) return;
    if (state.phase === 'aim' || state.phase === 'charging') {
      const aimX = state.cast.aimX;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 246, 220, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.ellipse(aimX, WATER_Y + 10, 42, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(aimX, WATER_Y + 10, 20, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(aimX, WATER_Y - 34);
      ctx.lineTo(aimX, WATER_Y + 2);
      ctx.strokeStyle = 'rgba(255, 246, 220, 0.6)';
      ctx.stroke();
      text('AIM', aimX, WATER_Y - 42, 15, '#fff6e8', 'center', 800);
      ctx.restore();
    }
    if (state.phase === 'charging') {
      // Dotted preview of the arc at the current power.
      ctx.fillStyle = 'rgba(255, 246, 220, 0.9)';
      for (const point of previewArcPoints(state.cast)) {
        ctx.beginPath();
        ctx.arc(point.x, point.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      const landX = landingXForPower(state.cast.power);
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(landX, WATER_Y + 10, 30, 9, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Power meter, bottom centre.
      const bar = { x: 440, y: 716, width: 400, height: 26 };
      panel(bar.x - 14, bar.y - 40, bar.width + 28, 84, 14);
      text('CAST POWER — release to throw!', bar.x + bar.width / 2, bar.y - 14, 17, PALETTE.cream, 'center', 800);
      roundedRect(bar.x, bar.y, bar.width, bar.height, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fill();
      const gradient = ctx.createLinearGradient(bar.x, 0, bar.x + bar.width, 0);
      gradient.addColorStop(0, '#7ee08a');
      gradient.addColorStop(0.6, '#ffd94d');
      gradient.addColorStop(1, '#ff7a4d');
      roundedRect(bar.x, bar.y, Math.max(14, bar.width * state.cast.power), bar.height, 12);
      ctx.fillStyle = gradient;
      ctx.fill();
    }
  }

  function drawHookedFish(state) {
    if (state.phase === 'reeling' && state.reel.fish) {
      const fish = state.reel.fish;
      fish.phase += 0.35;
      drawFish(fish, state.reel.x, state.reel.y, -1, state.reel.angle, 1);
    } else if (state.phase === 'caught' && state.reel.fish) {
      const fish = state.reel.fish;
      fish.phase += 0.2;
      const swing = Math.sin(state.elapsed * 3.2) * 0.16;
      drawFish(fish, 372, 424, -1, 1.25 + swing, 1);
    }
  }

  function drawParticles(state) {
    for (const ripple of state.ripples) {
      ctx.strokeStyle = `rgba(230, 248, 255, ${Math.max(0, ripple.alpha)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(ripple.x, ripple.y, ripple.radius, ripple.radius * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const particle of state.particles) {
      ctx.globalAlpha = clamp(1 - particle.life / particle.maxLife, 0, 1);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- HUD and panels ---------------------------------------------------

  function drawHud(state) {
    ctx.fillStyle = 'rgba(14, 36, 50, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, 74);
    ctx.fillStyle = 'rgba(255, 217, 130, 0.5)';
    ctx.fillRect(0, 74, FIELD.width, 2);

    text('DAWN CAST', 26, 46, 30, PALETTE.cream, 'left', 800, DISPLAY_FONT);

    // Day timer with a little sun.
    ctx.beginPath();
    ctx.arc(268, 37, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#ffcf6e';
    ctx.fill();
    text(formatClock(state.timeLeft), 292, 48, 32,
      state.timeLeft <= 20 ? '#ff9a8a' : PALETTE.paper, 'left', 800);
    text('of daylight', 376, 47, 16, PALETTE.muted, 'left', 600);

    // Catches and coins.
    text(`Fish  ${state.log.entries.length}`, 500, 48, 27, PALETTE.paper, 'left', 800);
    coinIcon(648, 37, 15);
    text(`${state.wallet.coins}`, 674, 48, 27, PALETTE.coin, 'left', 800);

    // Day value against the target.
    text(`Day  ${state.log.totalValue} / ${state.target}`, 756, 34, 17, PALETTE.muted, 'left', 700);
    roundedRect(756, 44, 112, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fill();
    roundedRect(756, 44, Math.max(8, 112 * clamp(state.log.totalValue / DAY_TARGET_COINS, 0, 1)), 12, 6);
    ctx.fillStyle = state.log.totalValue >= DAY_TARGET_COINS ? PALETTE.good : PALETTE.gold;
    ctx.fill();

    button(SHOP_BUTTON, 'SHOP  (B)', { fill: '#2e7d6b', size: 19 });
    text('P pause', 1018, 48, 17, PALETTE.muted, 'left', 600);
    text(`Bait Lv ${state.wallet.bait} · Rod Lv ${state.wallet.rod}`,
      1092, 48, 17, PALETTE.cream, 'left', 700);
  }

  function drawLogPanel(state) {
    const { x, y, width, height } = LOG_PANEL;
    panel(x, y, width, height, 16);
    text('CATCH LOG', x + 18, y + 36, 21, PALETTE.cream, 'left', 800);
    text(`${state.log.entries.length} fish`, x + width - 18, y + 36, 17, PALETTE.muted, 'right', 700);
    ctx.fillStyle = 'rgba(255, 233, 189, 0.35)';
    ctx.fillRect(x + 18, y + 48, width - 36, 2);

    const entries = state.log.entries;
    if (entries.length === 0) {
      text('Nothing yet —', x + 18, y + 88, 18, PALETTE.muted, 'left', 600);
      text('the lake is waking up.', x + 18, y + 114, 18, PALETTE.muted, 'left', 600);
      text('Worth catching:', x + 18, y + 162, 17, PALETTE.cream, 'left', 800);
      SPECIES.forEach((species, index) => {
        const rowY = y + 196 + index * 46;
        const ghost = { speciesIndex: index, length: 44, phase: index * 2 };
        drawFish(ghost, x + 36, rowY - 6, 1, 0, 0.95);
        text(species.name, x + 72, rowY - 2, 16, PALETTE.paper, 'left', 700);
        text(`~${Math.round(species.minWeight * species.coinsPerKg)}–${Math.round(species.maxWeight * species.coinsPerKg)} coins`,
          x + 72, rowY + 17, 14, PALETTE.muted, 'left', 600);
      });
    } else {
      const shown = entries.slice(-9);
      shown.forEach((entry, index) => {
        const rowY = y + 86 + index * 47;
        const species = SPECIES[entry.speciesIndex];
        const ghost = { speciesIndex: entry.speciesIndex, length: 46, phase: index * 2.4 };
        drawFish(ghost, x + 32, rowY - 7, 1, 0, 0.97);
        text(species.name, x + 72, rowY - 4, 15, PALETTE.paper, 'left', 700);
        text(`${entry.weightKg.toFixed(1)} kg`, x + 72, rowY + 15, 14, PALETTE.muted, 'left', 600);
        coinIcon(x + width - 54, rowY - 8, 9);
        text(`${entry.value}`, x + width - 14, rowY, 19, PALETTE.coin, 'right', 800);
      });
      if (entries.length > shown.length) {
        text(`+ ${entries.length - shown.length} earlier in the bucket`,
          x + 18, y + 86 + shown.length * 47, 15, PALETTE.muted, 'left', 600);
      }
    }

    const footY = y + height - 58;
    ctx.fillStyle = 'rgba(255, 233, 189, 0.35)';
    ctx.fillRect(x + 18, footY - 24, width - 36, 2);
    text("Day's value", x + 18, footY + 8, 18, PALETTE.muted, 'left', 700);
    coinIcon(x + width - 96, footY, 11);
    text(`${state.log.totalValue}`, x + width - 18, footY + 9, 26, PALETTE.coin, 'right', 900);
    text(`Target ${state.target} coins`, x + 18, footY + 34, 15,
      state.log.totalValue >= state.target ? PALETTE.good : PALETTE.muted, 'left', 700);
  }

  function instructionFor(state) {
    if (state.shopOpen) return 'Spend coins, then close the shop to cast again.';
    switch (state.phase) {
      case 'aim': return 'Move mouse / A D to aim · HOLD mouse or SPACE to charge your cast';
      case 'charging': return 'Release to throw — land on the AIM ring for a perfect cast!';
      case 'casting': return '…';
      case 'waiting':
        if (state.biteStage === 'bite') return 'NOW! Click or press SPACE to set the hook!';
        if (state.biteStage === 'nibble') return 'Something is tasting the bait… get ready…';
        if (state.biteStage === 'approach') return 'A fish is coming to look… hold still…';
        return 'Waiting… watch the bobber. Clicking now reels in empty.';
      case 'reeling': return 'HOLD to reel · RELEASE when tension nears the red!';
      case 'caught': return 'Into the log! Click or press SPACE for the next cast.';
      case 'escaped': return 'It got away…';
      default: return '';
    }
  }

  function drawInstruction(state) {
    const label = instructionFor(state);
    if (!label) return;
    ctx.font = `700 19px ${FONT}`;
    const width = ctx.measureText(label).width + 44;
    const x = (FIELD.width - LOG_PANEL.width - width) / 2;
    roundedRect(x, 742, width, 42, 21);
    ctx.fillStyle = 'rgba(14, 36, 50, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 233, 189, 0.4)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(label, x + width / 2, 770, 19, PALETTE.paper, 'center', 700);
  }

  function drawMessage(state) {
    if (state.messageTimer <= 0 || !state.message) return;
    ctx.font = `800 22px ${FONT}`;
    const width = ctx.measureText(state.message).width + 52;
    const x = (FIELD.width - LOG_PANEL.width - width) / 2;
    const alpha = clamp(state.messageTimer / 0.5, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    roundedRect(x, 92, width, 48, 24);
    ctx.fillStyle = 'rgba(255, 247, 232, 0.94)';
    ctx.fill();
    text(state.message, x + width / 2, 124, 22, '#274b5e', 'center', 800);
    ctx.restore();
  }

  function drawTensionMeter(state) {
    if (state.phase !== 'reeling' || !state.reel.fish) return;
    const fish = state.reel.fish;
    const species = SPECIES[fish.speciesIndex];
    const bar = { x: 340, y: 656, width: 560, height: 30 };
    panel(bar.x - 18, bar.y - 58, bar.width + 36, 122, 16);
    text(`${species.name} on the line!`, bar.x, bar.y - 24, 22, PALETTE.cream, 'left', 800);
    text(`${fish.weightKg.toFixed(1)} kg · ${fish.value} coins`,
      bar.x + bar.width, bar.y - 24, 18, PALETTE.muted, 'right', 700);

    // Distance-to-dock progress.
    roundedRect(bar.x, bar.y - 14, bar.width, 10, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fill();
    roundedRect(bar.x, bar.y - 14, Math.max(10, bar.width * state.reel.progress), 10, 5);
    ctx.fillStyle = '#6fd3e7';
    ctx.fill();

    // Tension zones: green, amber, red.
    const zones = [[0, 0.58, '#3f9e57'], [0.58, 0.82, '#e8a83a'], [0.82, 1, '#d6453a']];
    for (const [from, to, color] of zones) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(bar.x + bar.width * from, bar.y + 8, bar.width * (to - from), bar.height);
      ctx.globalAlpha = 1;
    }
    const zone = tensionZone(state.reel.tension);
    const fillColor = zone === 'danger' ? '#ff5a4d' : zone === 'warning' ? '#ffb03a' : '#7ee08a';
    roundedRect(bar.x, bar.y + 8, Math.max(16, bar.width * state.reel.tension), bar.height, 10);
    ctx.fillStyle = fillColor;
    ctx.fill();
    roundedRect(bar.x, bar.y + 8, bar.width, bar.height, 10);
    ctx.strokeStyle = 'rgba(255, 246, 220, 0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(zone === 'danger' ? 'LINE TENSION — LET GO!' : 'LINE TENSION',
      bar.x + bar.width / 2, bar.y + 30, 18, '#17303e', 'center', 900);
  }

  function drawCaughtCard(state) {
    if (state.phase !== 'caught' || !state.lastCatch) return;
    const entry = state.lastCatch;
    const species = SPECIES[entry.speciesIndex];
    const card = { x: 470, y: 196, width: 420, height: 252 };
    panel(card.x, card.y, card.width, card.height, 20);
    text('CAUGHT!', card.x + card.width / 2, card.y + 46, 34, PALETTE.gold, 'center', 900, DISPLAY_FONT);
    const showFish = { speciesIndex: entry.speciesIndex, length: 190, phase: state.elapsed * 6 };
    drawFish(showFish, card.x + card.width / 2, card.y + 112, 1, 0, 1);
    text(species.name, card.x + card.width / 2, card.y + 176, 28, PALETTE.paper, 'center', 800);
    text(`${entry.weightKg.toFixed(1)} kg`, card.x + card.width / 2 - 70, card.y + 216, 22, PALETTE.muted, 'center', 700);
    coinIcon(card.x + card.width / 2 + 26, card.y + 208, 13);
    text(`+${entry.value}`, card.x + card.width / 2 + 86, card.y + 217, 26, PALETTE.coin, 'center', 900);
    text('Written into the catch log →', card.x + card.width / 2, card.y + 242, 15, PALETTE.muted, 'center', 600);
  }

  function levelPips(x, y, level) {
    for (let index = 0; index < MAX_UPGRADE_LEVEL; index += 1) {
      ctx.beginPath();
      ctx.arc(x + index * 26, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = index < level ? PALETTE.gold : 'rgba(255,255,255,0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 246, 220, 0.6)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  function drawShopRow(state, item, buyButton, rowY) {
    const level = state.wallet[item.id];
    const cost = nextUpgradeCost(item, level);
    text(item.name, SHOP_PANEL.x + 44, rowY, 27, PALETTE.paper, 'left', 800);
    levelPips(SHOP_PANEL.x + 300, rowY - 9, level);
    text(level >= MAX_UPGRADE_LEVEL
      ? `Now: ${item.levels[level]} (best there is)`
      : `Now: ${item.levels[level]}  →  ${item.levels[level + 1]}`,
    SHOP_PANEL.x + 44, rowY + 34, 19, PALETTE.cream, 'left', 700);
    text(item.blurb, SHOP_PANEL.x + 44, rowY + 64, 17, PALETTE.muted, 'left', 600);
    if (cost === null) {
      button(buyButton, 'MAX', { disabled: true, size: 19 });
    } else {
      button(buyButton, `${cost} ¢`, {
        fill: state.wallet.coins >= cost ? '#2e7d6b' : '#5d707c', size: 20,
      });
    }
  }

  function drawShop(state) {
    if (!state.shopOpen) return;
    ctx.fillStyle = 'rgba(10, 28, 40, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(SHOP_PANEL.x, SHOP_PANEL.y, SHOP_PANEL.width, SHOP_PANEL.height, 22);
    text('TACKLE SHOP', SHOP_PANEL.x + SHOP_PANEL.width / 2, SHOP_PANEL.y + 56,
      38, PALETTE.cream, 'center', 900, DISPLAY_FONT);
    coinIcon(SHOP_PANEL.x + SHOP_PANEL.width / 2 - 118, SHOP_PANEL.y + 92, 14);
    text(`${state.wallet.coins} coins to spend`, SHOP_PANEL.x + SHOP_PANEL.width / 2 - 96,
      SHOP_PANEL.y + 101, 21, PALETTE.coin, 'left', 800);
    text('The daylight waits while you shop.', SHOP_PANEL.x + SHOP_PANEL.width / 2,
      SHOP_PANEL.y + 130, 16, PALETTE.muted, 'center', 600);
    ctx.fillStyle = 'rgba(255, 233, 189, 0.35)';
    ctx.fillRect(SHOP_PANEL.x + 44, SHOP_PANEL.y + 148, SHOP_PANEL.width - 88, 2);
    drawShopRow(state, SHOP_ITEMS[0], BAIT_BUY_BUTTON, SHOP_PANEL.y + 196);
    ctx.fillStyle = 'rgba(255, 233, 189, 0.2)';
    ctx.fillRect(SHOP_PANEL.x + 44, SHOP_PANEL.y + 292, SHOP_PANEL.width - 88, 2);
    drawShopRow(state, SHOP_ITEMS[1], ROD_BUY_BUTTON, SHOP_PANEL.y + 330);
    button(SHOP_CLOSE_BUTTON, 'BACK TO FISHING', { size: 19 });
  }

  function drawTitle(state, best) {
    const card = { x: 330, y: 78, width: 620, height: 608 };
    panel(card.x, card.y, card.width, card.height, 26);
    text('DAWN CAST', card.x + card.width / 2, card.y + 92, 76, PALETTE.cream,
      'center', 900, DISPLAY_FONT);
    text('One quiet lake. Three minutes of first light.', card.x + card.width / 2,
      card.y + 130, 21, PALETTE.muted, 'center', 600);
    text(`Land ${DAY_TARGET_COINS} coins of fish before the day begins.`,
      card.x + card.width / 2, card.y + 160, 21, PALETTE.gold, 'center', 800);

    const steps = [
      ['1  AIM & CAST', 'Mouse / A D aims. HOLD to charge, release to throw.'],
      ['2  WATCH', 'A fish will nose the bobber. When it plunges — ! — strike!'],
      ['3  REEL', 'HOLD to wind in, RELEASE before the tension hits red.'],
      ['4  LOG & SHOP', 'Every catch is logged. Spend coins on bait and rod (B).'],
    ];
    steps.forEach(([head, body], index) => {
      const rowY = card.y + 196 + index * 48;
      text(head, card.x + 56, rowY, 19, PALETTE.gold, 'left', 900);
      text(body, card.x + 56, rowY + 25, 17.5, PALETTE.paper, 'left', 600);
    });

    // The species strip: what swims below, and roughly what it pays.
    SPECIES.forEach((species, index) => {
      const colX = card.x + 92 + (index % 3) * 196;
      const rowY = card.y + 408 + Math.floor(index / 3) * 44;
      const ghost = { speciesIndex: index, length: 58, phase: index * 2 };
      drawFish(ghost, colX - 42, rowY - 8, 1, 0, 0.97);
      text(species.name, colX, rowY - 4, 15, PALETTE.paper, 'left', 700);
      text(`~${Math.round(species.minWeight * species.coinsPerKg)}–${Math.round(species.maxWeight * species.coinsPerKg)} ¢`,
        colX, rowY + 16, 14, PALETTE.muted, 'left', 600);
    });

    button(START_BUTTON, 'START FISHING', { size: 26 });
    if (best > 0) {
      text(`Best day so far: ${best} coins`, card.x + card.width / 2,
        card.y + card.height - 18, 16, PALETTE.muted, 'center', 700);
    }
    void state;
  }

  function drawEndSheet(state, best) {
    ctx.fillStyle = 'rgba(10, 28, 40, 0.42)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(END_PANEL.x, END_PANEL.y, END_PANEL.width, END_PANEL.height, 24);
    const centreX = END_PANEL.x + END_PANEL.width / 2;
    text("DAY'S CATCH", centreX, END_PANEL.y + 64, 52, PALETTE.cream, 'center', 900, DISPLAY_FONT);
    const reached = state.log.totalValue >= state.target;
    text(reached
      ? `Target reached — ${state.log.totalValue} of ${state.target} coins. The lake provides!`
      : `${state.log.totalValue} of ${state.target} coins — the big ones are still out there.`,
    centreX, END_PANEL.y + 100, 20, reached ? PALETTE.good : PALETTE.muted, 'center', 700);

    // Left: the full log table.
    const tableX = END_PANEL.x + 48;
    text('Species', tableX + 64, END_PANEL.y + 146, 16, PALETTE.muted, 'left', 800);
    text('Weight', tableX + 300, END_PANEL.y + 146, 16, PALETTE.muted, 'right', 800);
    text('Value', tableX + 420, END_PANEL.y + 146, 16, PALETTE.muted, 'right', 800);
    ctx.fillStyle = 'rgba(255, 233, 189, 0.35)';
    ctx.fillRect(tableX, END_PANEL.y + 158, 440, 2);
    const entries = state.log.entries;
    if (entries.length === 0) {
      text('An empty bucket today. The fish tell stories about you.',
        tableX, END_PANEL.y + 210, 19, PALETTE.paper, 'left', 600);
    }
    entries.slice(0, 9).forEach((entry, index) => {
      const rowY = END_PANEL.y + 196 + index * 42;
      const ghost = { speciesIndex: entry.speciesIndex, length: 52, phase: index * 2.2 };
      drawFish(ghost, tableX + 28, rowY - 7, 1, 0, 0.97);
      text(SPECIES[entry.speciesIndex].name, tableX + 76, rowY, 19, PALETTE.paper, 'left', 700);
      text(`${entry.weightKg.toFixed(1)} kg`, tableX + 300, rowY, 18, PALETTE.muted, 'right', 600);
      coinIcon(tableX + 356, rowY - 7, 10);
      text(`${entry.value}`, tableX + 420, rowY, 20, PALETTE.coin, 'right', 800);
    });
    if (entries.length > 9) {
      text(`…and ${entries.length - 9} more in the bucket`,
        tableX + 64, END_PANEL.y + 196 + 9 * 42, 17, PALETTE.muted, 'left', 600);
    }

    // Right: totals and the shop for tomorrow.
    const sideX = END_PANEL.x + 540;
    ctx.fillStyle = 'rgba(255, 233, 189, 0.25)';
    ctx.fillRect(sideX - 28, END_PANEL.y + 130, 2, 430);
    text('TOTAL VALUE', sideX, END_PANEL.y + 170, 17, PALETTE.muted, 'left', 800);
    coinIcon(sideX + 22, END_PANEL.y + 208, 17);
    text(`${state.log.totalValue}`, sideX + 52, END_PANEL.y + 222, 44, PALETTE.coin, 'left', 900);
    const biggest = biggestCatch(state.log);
    text(`${entries.length} fish caught`, sideX, END_PANEL.y + 262, 19, PALETTE.paper, 'left', 700);
    if (biggest) {
      text(`Biggest: ${SPECIES[biggest.speciesIndex].name}, ${biggest.weightKg.toFixed(1)} kg`,
        sideX, END_PANEL.y + 292, 18, PALETTE.paper, 'left', 600);
    }
    if (best > 0) {
      text(`Best day: ${Math.max(best, state.log.totalValue)} coins`,
        sideX, END_PANEL.y + 322, 18, PALETTE.muted, 'left', 600);
    }

    text('SHOP FOR TOMORROW', sideX, END_PANEL.y + 368, 17, PALETTE.cream, 'left', 900);
    coinIcon(sideX + 216, END_PANEL.y + 361, 11);
    text(`${state.wallet.coins}`, sideX + 236, END_PANEL.y + 369, 20, PALETTE.coin, 'left', 800);
    SHOP_ITEMS.forEach((item, index) => {
      const rowY = END_PANEL.y + 404 + index * 82;
      const level = state.wallet[item.id];
      const cost = nextUpgradeCost(item, level);
      text(item.name, sideX, rowY, 19, PALETTE.paper, 'left', 800);
      text(level >= MAX_UPGRADE_LEVEL ? item.levels[level] : `${item.levels[level]} → ${item.levels[level + 1]}`,
        sideX, rowY + 26, 15.5, PALETTE.muted, 'left', 600);
      const buyButton = index === 0 ? END_BAIT_BUTTON : END_ROD_BUTTON;
      if (cost === null) button(buyButton, 'MAX', { disabled: true, size: 18 });
      else {
        button(buyButton, `${cost} ¢`, {
          fill: state.wallet.coins >= cost ? '#2e7d6b' : '#5d707c', size: 19,
        });
      }
    });

    button(AGAIN_BUTTON, 'FISH ANOTHER DAWN', { size: 24 });
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 28, 40, 0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(490, 320, 300, 160, 20);
    text('PAUSED', 640, 392, 44, PALETTE.cream, 'center', 900, DISPLAY_FONT);
    text('Press P or click to resume', 640, 434, 18, PALETTE.muted, 'center', 600);
  }

  /** Paint one frame of the whole scene for the given world state. */
  function draw(state, best = 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#16222e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawSky(state);
    drawWater(state);
    drawSchool(state);
    drawParticles(state);
    drawDockAndAngler(state);
    drawHookedFish(state);
    drawBobber(state);
    drawAimAndPower(state);

    if (state.screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state);
    if (state.screen === SCREEN_PLAY) {
      drawLogPanel(state);
      drawTensionMeter(state);
      drawCaughtCard(state);
      drawMessage(state);
      drawInstruction(state);
      drawShop(state);
      if (state.paused) drawPaused();
    } else if (state.screen === SCREEN_END) {
      drawEndSheet(state, best);
      drawMessage(state);
    }
  }

  return { draw, toLogical };
}
