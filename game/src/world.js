// The valley itself: seeded terrain, resources, built structures, weather and the
// day/night clock. No drawing and no browser in here — step() advances one fixed step
// and returns what happened as bit flags, so the caller can react (and play sounds)
// without the world knowing about screens or sound.
import {
  BUSH, CAMPFIRE, COUNTS, DAY_LENGTH, PHASES, PINE, PLAYER, ROCK, WEATHER, WORLD,
} from './config.js';
import { range } from './random.js';
import { gatherOrAttack, interactWithFire } from './gather.js';
import { updateCreatures } from './creatures.js';

export const NODE_PINE = 0;
export const NODE_ROCK = 1;
export const NODE_BUSH = 2;

export const EVENT_GATHERED = 1;
export const EVENT_BUILT = 2;
export const EVENT_HURT = 4;
export const EVENT_WOLF_SPAWN = 8;
export const EVENT_DAWN = 16;
export const EVENT_DUSK = 32;
export const EVENT_ATE = 64;
export const EVENT_COOKED = 128;
export const EVENT_GAME_OVER = 256;

export function isNight(timeOfDay) {
  return timeOfDay >= PHASES.duskEnd && timeOfDay < PHASES.nightEnd;
}

export function isDawn(timeOfDay) {
  return timeOfDay < PHASES.dawnEnd || timeOfDay >= PHASES.nightEnd;
}

/** Daylight 0..1: full at noon, 0 at night, smooth at the edges. */
export function daylight(timeOfDay) {
  if (timeOfDay < PHASES.dawnEnd) return timeOfDay / PHASES.dawnEnd * 0.5;
  if (timeOfDay < PHASES.dayEnd) return 0.5 + 0.5 * Math.sin((Math.PI * (timeOfDay - PHASES.dawnEnd)) / (PHASES.dayEnd - PHASES.dawnEnd));
  if (timeOfDay < PHASES.duskEnd) return 0.5 * (1 - (timeOfDay - PHASES.dayEnd) / (PHASES.duskEnd - PHASES.dayEnd));
  if (timeOfDay < PHASES.nightEnd) return 0;
  return 0.5 * ((timeOfDay - PHASES.nightEnd) / (1 - PHASES.nightEnd));
}

export function createWorld(random) {
  const player = {
    x: WORLD.width / 2, y: WORLD.height / 2, radius: PLAYER.radius,
    facing: 0, moving: false, swing: 0, hurtFlash: 0,
    health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
    invulnerable: 0, torchLit: false, hasSpear: false,
  };
  const inventory = { wood: 0, stone: 0, berry: 0, roastBerry: 0, torch: 0, spear: 0, wall: 0 };
  const state = {
    player, inventory,
    timeOfDay: 0.08, day: 1, elapsed: 0,
    nodes: [], structures: [], wolves: [], crows: [],
    particles: [], floats: [], messages: [],
    rain: 0, rainTimer: WEATHER.rainEveryMin,
    gatherTarget: null, gatherProgress: 0,
    craftOpen: false, selectedSlot: 1, gameOver: false,
    wolvesDrivenOff: 0, gatheredTotal: 0, builtTotal: 0,
    seed: 0,
  };

  function scatter(count, minGap, place) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 40) {
      guard += 1;
      const x = range(random, 60, WORLD.width - 60);
      const y = range(random, 60, WORLD.height - 60);
      let ok = true;
      for (const p of placed) {
        if (Math.hypot(p.x - x, p.y - y) < minGap) { ok = false; break; }
      }
      if (!ok) continue;
      // Keep the middle clearing open so the keeper starts in the clear.
      if (Math.hypot(x - WORLD.width / 2, y - WORLD.height / 2) < 190) continue;
      const item = place(x, y);
      placed.push(item);
    }
    return placed;
  }

  function generate(seed) {
    state.seed = seed;
    state.nodes = [];
    state.structures = [];
    state.wolves = [];
    state.crows = [];
    state.particles = [];
    state.floats = [];
    state.messages = [];
    state.timeOfDay = 0.08;
    state.day = 1;
    state.elapsed = 0;
    state.rain = 0;
    state.rainTimer = WEATHER.rainEveryMin;
    state.gatherTarget = null;
    state.gatherProgress = 0;
    state.craftOpen = false;
    state.selectedSlot = 1;
    state.gameOver = false;
    state.wolvesDrivenOff = 0;
    state.gatheredTotal = 0;
    state.builtTotal = 0;
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.invulnerable = 0;
    player.torchLit = false;
    player.hasSpear = false;
    player.swing = 0;
    player.hurtFlash = 0;
    inventory.wood = 0;
    inventory.stone = 0;
    inventory.berry = 0;
    inventory.roastBerry = 0;
    inventory.torch = 0;
    inventory.spear = 0;
    inventory.wall = 0;

    // The pond: one still ellipse of water in the north-west quarter.
    state.pond = { x: WORLD.width * 0.24, y: WORLD.height * 0.26, rx: 260, ry: 150 };

    // Ground speckles for texture, placed once per seed.
    state.speckles = [];
    for (let i = 0; i < 420; i += 1) {
      state.speckles.push({ x: random() * WORLD.width, y: random() * WORLD.height, r: 2 + random() * 7, shade: random() });
    }
    state.clearings = [];
    for (let i = 0; i < COUNTS.clearings; i += 1) {
      state.clearings.push({ x: random() * WORLD.width, y: random() * WORLD.height, r: 120 + random() * 130 });
    }

    const pines = scatter(COUNTS.pines, 70, (x, y) => ({
      kind: NODE_PINE, x, y, radius: 26, size: 0.8 + random() * 0.5,
      hitsLeft: PINE.chops, alive: true, sway: random() * Math.PI * 2,
    }));
    const rocks = scatter(COUNTS.rocks, 90, (x, y) => ({
      kind: NODE_ROCK, x, y, radius: 22, size: 0.8 + random() * 0.5,
      hitsLeft: ROCK.hits, alive: true,
    }));
    const bushes = scatter(COUNTS.bushes, 80, (x, y) => ({
      kind: NODE_BUSH, x, y, radius: 20, size: 0.9 + random() * 0.4,
      hitsLeft: 1, alive: true, regrow: 0,
    }));
    state.nodes = [...pines, ...rocks, ...bushes];

    for (let i = 0; i < 70; i += 1) {
      state.particles.push({
        kind: 'ash', x: random() * WORLD.width, y: random() * WORLD.height,
        vx: 8 + random() * 14, vy: 6 + random() * 10, size: 1 + random() * 2, alpha: 0.25 + random() * 0.4,
      });
    }
    for (let i = 0; i < 20; i += 1) {
      state.particles.push({
        kind: 'rain', x: random() * WORLD.width, y: random() * WORLD.height,
        vx: -30, vy: 420, size: 1, alpha: 0.35,
      });
    }
    for (let i = 0; i < 26; i += 1) {
      state.particles.push({
        kind: 'ember', x: 0, y: 0, vx: 0, vy: 0, size: 1.5 + random() * 1.5, alpha: 0, life: 0,
      });
    }
    for (let i = 0; i < 40; i += 1) {
      state.particles.push({
        kind: 'mote', x: random() * WORLD.width, y: random() * WORLD.height,
        vx: -6 + random() * 12, vy: -4 + random() * 8, size: 1 + random() * 1.5, alpha: 0.15 + random() * 0.25,
      });
    }
    for (let i = 0; i < 14; i += 1) {
      state.particles.push({
        kind: 'star', x: random() * WORLD.width, y: random() * WORLD.height,
        vx: 0, vy: 0, size: 1 + random() * 1.6, alpha: 0.4 + random() * 0.6, twinkle: random() * Math.PI * 2,
      });
    }
    for (let i = 0; i < 4; i += 1) {
      state.crows.push({
        x: WORLD.width / 2 + range(random, -300, 300), y: WORLD.height / 2 + range(random, -300, 300),
        vx: 0, vy: 0, state: 'perch', timer: range(random, 2, 8), flap: 0,
      });
    }
  }

  function addFloat(x, y, text, colour) {
    state.floats.push({ x, y, text, colour: colour || '#f2e8d5', life: 1.4, maxLife: 1.4 });
  }

  function addMessage(text) {
    state.messages.push({ text, life: 5 });
    if (state.messages.length > 3) state.messages.shift();
  }

  function nearestFire(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const s of state.structures) {
      if (s.kind !== 'campfire' || s.fuel <= 0) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestDist) { bestDist = d; best = s; }
    }
    return { fire: best, dist: bestDist };
  }

  function nearFirelight(x, y) {
    const { fire, dist } = nearestFire(x, y);
    if (fire && dist < CAMPFIRE.lightRadius) return true;
    if (player.torchLit) return Math.hypot(player.x - x, player.y - y) < TORCH.lightRadius;
    return false;
  }

  function movePlayer(dx, dy) {
    const nextX = player.x + dx;
    const nextY = player.y + dy;
    player.x = Math.max(30, Math.min(WORLD.width - 30, nextX));
    player.y = Math.max(30, Math.min(WORLD.height - 30, nextY));
    // Solid things push the keeper back out: rocks, pines and walls.
    for (const node of state.nodes) {
      if (!node.alive || node.kind === NODE_BUSH) continue;
      const d = Math.hypot(node.x - player.x, node.y - player.y);
      const min = node.radius * 0.7 + player.radius;
      if (d < min && d > 0.01) {
        player.x = node.x + ((player.x - node.x) / d) * min;
        player.y = node.y + ((player.y - node.y) / d) * min;
      }
    }
    for (const s of state.structures) {
      if (s.kind !== 'wall') continue;
      const d = Math.hypot(s.x - player.x, s.y - player.y);
      const min = 26 + player.radius;
      if (d < min && d > 0.01) {
        player.x = s.x + ((player.x - s.x) / d) * min;
        player.y = s.y + ((player.y - s.y) / d) * min;
      }
    }
  }

  /** Firelight at a point, for the creatures: the nearest lit fire and how far it is. */
  function fireAt(x, y) {
    const { fire, dist } = nearestFire(x, y);
    return { near: fire !== null, dist, x: fire ? fire.x : 0, y: fire ? fire.y : 0 };
  }

  function step(dt, move, use, interact, audio) {
    if (state.gameOver) return 0;
    let events = 0;
    const wasNight = isNight(state.timeOfDay);
    const wasDawn = isDawn(state.timeOfDay);
    state.elapsed += dt;
    const prevTime = state.timeOfDay;
    state.timeOfDay += dt / DAY_LENGTH;
    if (state.timeOfDay >= 1) {
      state.timeOfDay -= 1;
      state.day += 1;
      addMessage(`Day ${state.day} — the valley holds its breath.`);
    }
    const night = isNight(state.timeOfDay);
    if (!wasNight && night) {
      events |= EVENT_DUSK;
      addMessage('Night falls. The ember-wolves are waking.');
      if (audio) audio.wolfGrowl();
    }
    if (!wasDawn && isDawn(state.timeOfDay) && prevTime > 0.9) {
      events |= EVENT_DAWN;
      addMessage('Dawn breaks. The wolves melt back into the trees.');
      if (audio) audio.dawn();
    }

    // --- Movement ---
    player.moving = move.x !== 0 || move.y !== 0;
    if (player.moving) {
      player.facing = Math.atan2(move.y, move.x);
      movePlayer(move.x * PLAYER.speed * dt, move.y * PLAYER.speed * dt);
    }
    if (player.swing > 0) player.swing -= dt;
    if (player.hurtFlash > 0) player.hurtFlash -= dt;
    if (player.invulnerable > 0) player.invulnerable -= dt;

    // --- Hunger, cold, health ---
    const drain = night ? PLAYER.hungerDrainNight : PLAYER.hungerDrainDay;
    player.hunger = Math.max(0, player.hunger - drain * dt);
    const warm = nearFirelight(player.x, player.y);
    if (player.hunger <= 0) {
      player.health -= PLAYER.starveDrain * dt;
      events |= EVENT_HURT;
    } else if (night && !warm) {
      player.health -= PLAYER.coldDrain * dt;
      events |= EVENT_HURT;
    } else if (player.hunger > 40 && (warm || !night)) {
      player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.regen * dt);
    }
    if (player.health <= 0) {
      player.health = 0;
      state.gameOver = true;
      events |= EVENT_GAME_OVER;
    }

    // --- Campfires burn down; embers rise from lit ones ---
    for (const s of state.structures) {
      if (s.kind !== 'campfire') continue;
      if (s.fuel > 0) {
        s.fuel -= (night ? CAMPFIRE.burnNight : CAMPFIRE.burnDay) * dt;
        if (s.fuel <= 0) {
          s.fuel = 0;
          addMessage('Your campfire has gone out.');
        }
        if (Math.random() < dt * 6) {
          const e = state.particles.find((p) => p.kind === 'ember' && p.life <= 0);
          if (e) {
            e.x = s.x + (Math.random() - 0.5) * 20;
            e.y = s.y - 6;
            e.vx = (Math.random() - 0.5) * 12;
            e.vy = -30 - Math.random() * 30;
            e.life = 0.9 + Math.random() * 0.7;
            e.alpha = 0.9;
          }
        }
      }
    }

    // --- Weather: rain comes and goes; ash always drifts ---
    state.rainTimer -= dt;
    if (state.rainTimer <= 0) {
      state.rain = state.rain > 0 ? 0 : 1;
      state.rainTimer = state.rain > 0 ? WEATHER.rainLength : range(random, WEATHER.rainEveryMin, WEATHER.rainEveryMax);
      if (state.rain > 0) addMessage('Rain sweeps in over the valley.');
    }
    for (const p of state.particles) {
      if (p.kind === 'ash' || p.kind === 'mote') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.x > WORLD.width) p.x = 0;
        if (p.y > WORLD.height) p.y = 0;
        if (p.x < 0) p.x = WORLD.width;
        if (p.y < 0) p.y = WORLD.height;
      } else if (p.kind === 'rain') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > WORLD.height) { p.y = -10; p.x = random() * WORLD.width; }
        if (p.x < 0) p.x = WORLD.width;
      } else if (p.kind === 'ember') {
        if (p.life > 0) {
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.alpha = Math.max(0, p.life);
        }
      }
    }

    // --- Bushes regrow ---
    for (const node of state.nodes) {
      if (node.kind === NODE_BUSH && !node.alive) {
        node.regrow -= dt;
        if (node.regrow <= 0) {
          node.alive = true;
          node.hitsLeft = 1;
        }
      }
    }

    // --- Use: gather, chop, mine or attack ---
    if (use && player.swing <= 0) {
      player.swing = 0.32;
      const gathered = gatherOrAttack(state, audio);
      if (gathered) events |= EVENT_GATHERED;
    }

    // --- Interact: cook at a fire, feed a fire, or eat from the hotbar ---
    if (interact) {
      const done = interactWithFire(state, audio);
      if (done) events |= done;
    }

    // --- Wolves and crows ---
    events |= updateCreatures(state, dt, night, random, audio, fireAt);

    // --- Floating texts and messages fade ---
    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      state.floats[i].life -= dt;
      state.floats[i].y -= 26 * dt;
      if (state.floats[i].life <= 0) state.floats.splice(i, 1);
    }
    for (let i = state.messages.length - 1; i >= 0; i -= 1) {
      state.messages[i].life -= dt;
      if (state.messages[i].life <= 0) state.messages.splice(i, 1);
    }
    if (state.gatherTarget && (!state.gatherTarget.alive || Math.hypot(state.gatherTarget.x - player.x, state.gatherTarget.y - player.y) > PLAYER.reach + 60)) {
      state.gatherTarget = null;
      state.gatherProgress = 0;
    }
    return events;
  }

  return {
    state,
    generate,
    addFloat,
    addMessage,
    nearestFire,
    nearFirelight,
    step,
    movePlayer,
  };
}
