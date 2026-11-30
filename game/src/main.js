// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the valley. ?shot=night|day|craft|dawn (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GAME_OVER, EVENT_HURT } from './world.js';
import {
  ACTION_CONFIRM, ACTION_CRAFT_MENU, ACTION_INTERACT, ACTION_MUTE, ACTION_PAUSE,
  ACTION_RESTART, ACTION_USE, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { craftRecipe } from './craft.js';
import { eatFood } from './gather.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const hud = createHud(canvas);
const audio = createAudio();
const state = world.state;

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
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

// A handle for scripted play-tests: the world, its state, and the current screen.
// (Start the game the same way a player does: press Space or click the canvas.)
window.__emberfall = {
  state,
  world,
  screen() { return currentScreen; },
};

// A DOM bridge for scripted play-tests: some browsers run page scripts and automation
// in separate JavaScript realms, so a window property set by the game is not always
// visible to the test driver. The game mirrors a small state summary into the status
// line's data attribute (invisible, aria text untouched) and marks the canvas when a
// screenshot scene is painted.
function publishState() {
  status.dataset.emberfall = JSON.stringify({
    screen: currentScreen,
    timeOfDay: +state.timeOfDay.toFixed(3),
    day: state.day,
    health: Math.round(state.player.health),
    hunger: Math.round(state.player.hunger),
    inv: state.inventory,
    structures: state.structures.map((s) => s.kind),
    wolves: state.wolves.length,
    craftOpen: state.craftOpen,
    gameOver: state.gameOver,
    gathered: state.gatheredTotal,
  });
}
let currentScreen = SCREEN_TITLE;

function runShot(name) {
  const scene = stageShot(name, world);
  currentScreen = scene.screen;
  publishState();
  let painted = 0;
  function paint() {
    renderer.draw(state, currentScreen, performance.now() / 1000);
    hud.drawPlay(state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      canvas.dataset.shotReady = 'true';
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let useQueued = false;
  let interactQueued = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.generate(Math.floor(Math.random() * 4294967296));
    accumulator = 0;
    screen = SCREEN_PLAY;
    currentScreen = screen;
    announce('Playing. Chop wood, mine stone, pick berries — and raise a campfire before night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    currentScreen = screen;
    if (state.day > best) {
      best = state.day;
      saveBest(best);
    }
    announce(`The valley keeps you. You survived ${state.day} day${state.day === 1 ? '' : 's'}. Press R to try again.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const hotbar = input.takeHotbarKey();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (hotbar > 0) {
      if (state.craftOpen) {
        const names = ['campfire', 'torch', 'spear', 'wall'];
        if (hotbar >= 1 && hotbar <= 4) craftRecipe(state, names[hotbar - 1], audio);
      } else if (hotbar <= 5) {
        state.selectedSlot = hotbar;
      }
    }
    if (actions & ACTION_CRAFT_MENU && screen === SCREEN_PLAY) {
      state.craftOpen = !state.craftOpen;
      announce(state.craftOpen ? 'Crafting. Press 1 to 4 to craft.' : 'Crafting closed.');
    }
    if (actions & ACTION_USE) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        if (screen === SCREEN_TITLE) startGame();
        else startGame();
      } else if (screen === SCREEN_PLAY) {
        if (state.craftOpen) state.craftOpen = false;
        else useQueued = true;
      }
    }
    if (actions & ACTION_INTERACT && screen === SCREEN_PLAY) {
      if (state.craftOpen) state.craftOpen = false;
      else interactQueued = true;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      currentScreen = screen;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      currentScreen = screen;
      announce('Playing.');
    }
    if (actions & ACTION_RESTART && screen === SCREEN_OVER) startGame();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The valley idles behind the title: ash drifts, crows hop, time stands still.
      world.step(STEP, { x: 0, y: 0 }, false, false, null);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    // E near a fire cooks or feeds it; anywhere else it eats a berry.
    let interact = false;
    if (interactQueued) {
      interactQueued = false;
      const fire = world.nearestFire(state.player.x, state.player.y);
      if (fire.fire && fire.dist < 130) interact = true;
      else eatFood(state, audio);
    }
    const use = useQueued;
    useQueued = false;
    const events = world.step(STEP, input.direction(), use, interact, audio);
    if (events & EVENT_HURT && state.player.hurtFlash > 0.3) {
      announce(state.player.health <= 20 ? 'Hurt — and low on health. Eat, or get to the fire.' : 'Hurt.');
    }
    if (events & EVENT_GAME_OVER) endGame();
    if (state.player.health > 0 && state.structures.some((s) => s.kind === 'campfire' && s.fuel > 0)) audio.startCrackle();
    else audio.stopCrackle();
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
    renderer.draw(state, screen, now / 1000);
    if (screen === SCREEN_TITLE) hud.drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) { hud.drawPlay(state); hud.drawPaused(); }
    else if (screen === SCREEN_OVER) { hud.drawPlay(state); hud.drawGameOver(state, best); }
    else hud.drawPlay(state);
    publishState();
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      currentScreen = screen;
      announce('Paused.');
    }
  });

  world.generate(seed);
  announce('Emberfall. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
