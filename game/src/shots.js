// The screenshot scenes behind ?shot=night|day|craft|dawn. Each one plays the real
// rules forward from a fresh valley for a fixed stretch, steered by a simple autopilot
// (walk to the nearest needed resource, gather it, craft with the real recipes, then
// stand by the fire when night falls), so every frame is what a real game looks like
// and the same seed always gives the same frame.
import { CAMPFIRE, PLAYER, STEP, WOLF } from './config.js';
import { craftRecipe } from './craft.js';
import { eatFood } from './gather.js';
import { NODE_BUSH, NODE_PINE, NODE_ROCK } from './gather.js';

const SHOT_SEEDS = { night: 7, day: 3, craft: 5, dawn: 11 };

function needsMet(state, needs) {
  return state.inventory.wood >= needs.wood
    && state.inventory.stone >= needs.stone
    && state.inventory.berry >= needs.berry;
}

function nearestNodeOfKind(state, kind) {
  let best = null;
  let bestDist = Infinity;
  for (const node of state.nodes) {
    if (!node.alive || node.kind !== kind) continue;
    const d = Math.hypot(node.x - state.player.x, node.y - state.player.y);
    if (d < bestDist) { bestDist = d; best = node; }
  }
  return best;
}

function pickTarget(state, needs) {
  if (state.inventory.wood < needs.wood) return nearestNodeOfKind(state, NODE_PINE);
  if (state.inventory.stone < needs.stone) return nearestNodeOfKind(state, NODE_ROCK);
  if (state.inventory.berry < needs.berry) return nearestNodeOfKind(state, NODE_BUSH);
  return null;
}

/** Gather until the needs are met (or the time budget runs out), eating when hungry. */
function gatherPhase(world, needs, maxSeconds) {
  const state = world.state;
  let t = 0;
  while (t < maxSeconds && !state.gameOver) {
    if (state.player.hunger < 35) eatFood(state, null);
    const target = pickTarget(state, needs);
    let move = { x: 0, y: 0 };
    let use = false;
    if (target) {
      const dx = target.x - state.player.x;
      const dy = target.y - state.player.y;
      const d = Math.hypot(dx, dy);
      if (d < PLAYER.reach - 14) use = true;
      else move = { x: dx / d, y: dy / d };
    }
    world.step(STEP, move, use, false, null);
    t += STEP;
    if (needsMet(state, needs)) break;
  }
}

/** Walk to the nearest lit campfire and wait there, spear out, eating when hungry. */
function guardPhase(world, maxSeconds) {
  const state = world.state;
  let t = 0;
  while (t < maxSeconds && !state.gameOver) {
    if (state.player.hunger < 35) eatFood(state, null);
    let move = { x: 0, y: 0 };
    let use = false;
    const fire = world.nearestFire(state.player.x, state.player.y);
    if (fire.fire) {
      const dx = fire.fire.x - state.player.x;
      const dy = fire.fire.y - state.player.y;
      const d = Math.hypot(dx, dy);
      if (d > 60) move = { x: dx / d, y: dy / d };
      else {
        // Face the dark and hold: the spear is out, but the keeper does not swing
        // during staging, so the whole pack stays circling for the cover frame.
        state.player.facing = Math.atan2(-dy, -dx);
        use = false;
      }
    }
    world.step(STEP, move, use, false, null);
    t += STEP;
  }
}

/** Run the clock forward to a time of day, guarding the fire once night falls. */
function advanceTo(world, targetTime, maxSeconds) {
  const state = world.state;
  let t = 0;
  while (state.timeOfDay < targetTime && t < maxSeconds && !state.gameOver) {
    if (state.player.hunger < 35) eatFood(state, null);
    let move = { x: 0, y: 0 };
    let use = false;
    const night = state.timeOfDay >= 0.58 && state.timeOfDay < 0.97;
    if (night) {
      const fire = world.nearestFire(state.player.x, state.player.y);
      if (fire.fire) {
        const dx = fire.fire.x - state.player.x;
        const dy = fire.fire.y - state.player.y;
        const d = Math.hypot(dx, dy);
        if (d > 60) move = { x: dx / d, y: dy / d };
        // No swinging while the clock runs forward: the pack must still be
        // circling when the night scene is painted.
        else use = false;
      }
    }
    world.step(STEP, move, use, false, null);
    t += STEP;
  }
}

/** Build the keeper's kit: campfire, torch, spear and a log wall, with real recipes. */
function buildKit(world) {
  const state = world.state;
  craftRecipe(state, 'campfire', null);
  craftRecipe(state, 'torch', null);
  craftRecipe(state, 'spear', null);
  craftRecipe(state, 'wall', null);
  state.craftOpen = false;
}

/**
 * Pose the night pack for the cover frame: every wolf on the firelight's
 * keep-out ring — one left, one right, one below the campfire — clear of pines
 * and the wall, facing the fire. The ring is where real night spawns end up
 * (firelight holds them there while they circle), so these are positions a real
 * game reaches; fixing them here only stops the circle leaving the threat
 * half-hidden behind a tree, overlapping its packmate, or off the frame's edge
 * when the shutter falls. A pine's canopy reaches ~86px above its trunk, so a
 * slot counts as clear only with 100px around it.
 */
function posePackForCover(world) {
  const state = world.state;
  const fire = state.structures.find((s) => s.kind === 'campfire' && s.fuel > 0);
  if (!fire) return;
  const ring = CAMPFIRE.lightRadius * WOLF.fireKeepOut;
  // Screen-left, screen-right, screen-below the fire (world +y is screen-down).
  const slots = [Math.PI, 0, Math.PI / 2];
  while (state.wolves.length < 3) {
    state.wolves.push({
      x: fire.x, y: fire.y, health: WOLF.health,
      fleeing: false, fleeTimer: 0, attackCooldown: 0, howl: 2,
    });
  }
  state.wolves.slice(0, 3).forEach((w, i) => {
    let angle = slots[i % slots.length];
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const x = fire.x + Math.cos(angle) * ring;
      const y = fire.y + Math.sin(angle) * ring;
      const behindTree = state.nodes.some((n) => n.alive && n.kind === NODE_PINE && Math.hypot(n.x - x, n.y - y) < 100);
      const atWall = state.structures.some((s) => s.kind === 'wall' && Math.hypot(s.x - x, s.y - y) < 60);
      if (!behindTree && !atWall) break;
      angle += Math.PI / 6;
    }
    w.x = fire.x + Math.cos(angle) * ring;
    w.y = fire.y + Math.sin(angle) * ring;
    // Face the fire: the head is drawn on the wolf's +x side.
    w.faceLeft = Math.cos(angle) > 0.2;
  });
}

/**
 * Set `world` to the named scene (night, day, craft or dawn; any other name is day)
 * and return the screen to draw over it. The world is generated from the shot's fixed
 * seed, so the scene is the same every time it is staged.
 */
export function stageShot(name, world) {
  const seed = SHOT_SEEDS[name] || SHOT_SEEDS.day;
  world.generate(seed);
  const state = world.state;
  if (name === 'day') {
    gatherPhase(world, { wood: 6, stone: 2, berry: 6 }, 70);
    return { screen: 1 };
  }
  if (name === 'craft') {
    gatherPhase(world, { wood: 16, stone: 8, berry: 9 }, 170);
    buildKit(world);
    advanceTo(world, 0.5, 90);
    state.craftOpen = true;
    return { screen: 1 };
  }
  if (name === 'dawn') {
    gatherPhase(world, { wood: 16, stone: 8, berry: 9 }, 170);
    buildKit(world);
    advanceTo(world, 0.75, 100);
    guardPhase(world, 8);
    advanceTo(world, 0.985, 60);
    return { screen: 1 };
  }
  // night (the cover): a built camp, fire lit, wolves closing in.
  gatherPhase(world, { wood: 16, stone: 8, berry: 9 }, 170);
  buildKit(world);
  advanceTo(world, 0.75, 100);
  guardPhase(world, 10);
  posePackForCover(world);
  return { screen: 1 };
}
