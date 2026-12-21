// Boot and the one loop for Aurora Rescue: Night Mail. Input is read every
// frame, the world advances in fixed 1/60 s steps, and the renderer paints
// what is there. Screens: title, play, paused and game over (win or lose).
// Sound effects are triggered from the world's event flags; M mutes.
//
// ?seed=N fixes the valley. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_BEACON, EVENT_CRASH, EVENT_DROP, EVENT_GOOD, EVENT_LEVEL,
  EVENT_LOW_FUEL, EVENT_MISS, EVENT_OVER, EVENT_PERFECT, EVENT_PICKUP,
  EVENT_RESCUE, EVENT_REFUEL,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_DROP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world.terrainHeightAt);
const sound = createSound();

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
    // Storage can be off (private windows): the best lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let dropQueued = false;

  canvas.addEventListener('pointerdown', () => sound.ensure());

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    dropQueued = false;
    screen = SCREEN_PLAY;
    sound.ensure();
    sound.click();
    announce(`Flying. ${LIVES} hull hearts. Deliver the crate to a cabin pad.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (world.state.won) sound.win();
    else sound.gameOver();
    announce(world.state.won
      ? `Rescue complete! Score ${world.state.score}. Best ${best}.`
      : `Night mail over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_OVER) { endGame(); return; }
    if (events & EVENT_CRASH) {
      sound.crash();
      announce(world.state.message || 'Crash! Back at the depot.');
      return;
    }
    if (events & EVENT_RESCUE) sound.rescue();
    else if (events & EVENT_PERFECT) sound.perfect();
    else if (events & EVENT_GOOD) sound.good();
    else if (events & EVENT_BEACON) sound.beacon();
    else if (events & EVENT_PICKUP) sound.pickup();
    else if (events & EVENT_MISS) sound.miss();
    else if (events & EVENT_LEVEL) sound.level();
    else if (events & EVENT_DROP) sound.drop();
    else if (events & EVENT_LOW_FUEL) sound.lowFuel();
    else if (events & EVENT_REFUEL) sound.refuel();
    if (events & (EVENT_PERFECT | EVENT_RESCUE | EVENT_BEACON | EVENT_PICKUP | EVENT_MISS | EVENT_LEVEL)) {
      announce(world.state.message);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (!actions) return;
    sound.ensure();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMuted();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART) {
      startGame();
      return;
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Flying.');
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_DROP) {
        dropQueued = true;
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, null, true);
      return;
    }
    const axes = input.axes();
    const events = world.step(STEP, { tx: axes.tx, ty: axes.ty, drop: dropQueued }, false);
    dropQueued = false;
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { muted: sound.muted });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      dropQueued = false;
      announce('Paused.');
    }
  });

  announce('Aurora Rescue: Night Mail. Press Space or tap to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
