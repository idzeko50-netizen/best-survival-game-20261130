// Gathering, chopping, mining and cooking: what the keeper's hands do to the valley.
// Every action here runs through the real rules (reach, hits left, inventory) so a
// screenshot staged by the autopilot shows a state real play can reach.
import { BUSH, CAMPFIRE, FOOD, HAND, PINE, PLAYER, ROCK, SPEAR, WOLF } from './config.js';

export const NODE_PINE = 0;
export const NODE_ROCK = 1;
export const NODE_BUSH = 2;

/** Said once per fall: a second pine inside the first line's life does not repeat it. */
const PINE_FELL = 'The pine comes down. Wood for the fire.';

function nearestNode(state, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const node of state.nodes) {
    if (!node.alive) continue;
    const d = Math.hypot(node.x - state.player.x, node.y - state.player.y);
    if (d < bestDist) { bestDist = d; best = node; }
  }
  return best;
}

function nearestWolf(state, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - state.player.x, w.y - state.player.y);
    if (d < bestDist) { bestDist = d; best = w; }
  }
  return best;
}

function burst(state, x, y, count) {
  for (let i = 0; i < count; i += 1) {
    const p = state.particles.find((q) => q.kind === 'ember' && q.life <= 0);
    if (!p) break;
    p.x = x;
    p.y = y;
    p.vx = (Math.random() - 0.5) * 90;
    p.vy = -20 - Math.random() * 50;
    p.life = 0.5 + Math.random() * 0.4;
    p.alpha = 0.9;
    p.size = 2;
  }
}

/**
 * One use of the keeper's hands: a wolf in reach is struck; otherwise the nearest
 * pine, rock or berry bush in reach is worked. Returns true when something was gathered.
 */
export function gatherOrAttack(state, audio) {
  const player = state.player;
  const reach = player.hasSpear ? SPEAR.reach : PLAYER.reach;
  const wolf = nearestWolf(state, reach + 20);
  if (wolf) {
    const damage = player.hasSpear ? SPEAR.damage : HAND.damage;
    wolf.health -= damage;
    const d = Math.hypot(wolf.x - player.x, wolf.y - player.y) || 1;
    const push = player.hasSpear ? 90 : 40;
    wolf.x += ((wolf.x - player.x) / d) * push;
    wolf.y += ((wolf.y - player.y) / d) * push;
    wolf.fleeing = true;
    wolf.fleeTimer = 2.5;
    state.floats.push({ x: wolf.x, y: wolf.y - 20, text: `-${damage}`, colour: '#ffd27a', life: 1.4, maxLife: 1.4 });
    if (audio) { audio.spearSwing(); if (wolf.health <= 0) audio.wolfYelp(); }
    if (wolf.health <= 0) {
      state.wolvesDrivenOff += 1;
      state.messages.push({ text: 'The ember-wolf yelps and flees into the dark.', life: 5 });
    }
    return false;
  }
  const node = nearestNode(state, reach);
  if (!node) return false;
  player.facing = Math.atan2(node.y - player.y, node.x - player.x);
  node.hitsLeft -= 1;
  state.gatherProgress = 0;
  if (node.kind === NODE_PINE) {
    state.inventory.wood += PINE.woodPerChop;
    state.gatheredTotal += 1;
    state.floats.push({ x: node.x, y: node.y - 30, text: '+1 Wood', colour: '#e8c98a', life: 1.4, maxLife: 1.4 });
    burst(state, node.x, node.y, 8);
    if (audio) audio.chop();
  } else if (node.kind === NODE_ROCK) {
    state.inventory.stone += ROCK.stonePerHit;
    state.gatheredTotal += 1;
    state.floats.push({ x: node.x, y: node.y - 30, text: '+1 Stone', colour: '#c9ccd2', life: 1.4, maxLife: 1.4 });
    burst(state, node.x, node.y, 8);
    if (audio) audio.mine();
  } else {
    state.inventory.berry += BUSH.berriesPerPick;
    state.gatheredTotal += 1;
    state.floats.push({ x: node.x, y: node.y - 30, text: `+${BUSH.berriesPerPick} Berries`, colour: '#e87a8a', life: 1.4, maxLife: 1.4 });
    burst(state, node.x, node.y, 10);
    if (audio) audio.pickup();
  }
  if (node.hitsLeft <= 0) {
    node.alive = false;
    if (node.kind === NODE_BUSH) node.regrow = BUSH.regrowSeconds;
    if (node.kind === NODE_PINE && state.messages[state.messages.length - 1]?.text !== PINE_FELL) state.messages.push({ text: PINE_FELL, life: 5 });
  }
  return true;
}

/**
 * Interact at a campfire: roast berries into a filling meal, or feed the fire wood.
 * Returns an event flag (0 when nothing happened).
 */
export function interactWithFire(state, audio) {
  const player = state.player;
  let fire = null;
  let fireDist = Infinity;
  for (const s of state.structures) {
    if (s.kind !== 'campfire' || s.fuel <= 0) continue;
    const d = Math.hypot(s.x - player.x, s.y - player.y);
    if (d < fireDist) { fireDist = d; fire = s; }
  }
  if (!fire || fireDist >= 130) return 0;
  if (state.inventory.berry > 0) {
    state.inventory.berry -= 1;
    state.inventory.roastBerry += 1;
    state.floats.push({ x: fire.x, y: fire.y - 34, text: '+1 Roast berry', colour: '#ffb347', life: 1.4, maxLife: 1.4 });
    state.messages.push({ text: 'Berries roast over the fire — far more filling.', life: 5 });
    if (audio) audio.craft();
    return 128; // EVENT_COOKED
  }
  if (state.inventory.wood > 0) {
    state.inventory.wood -= 1;
    fire.fuel = Math.min(CAMPFIRE.fuelMax, fire.fuel + CAMPFIRE.woodFuel);
    state.floats.push({ x: fire.x, y: fire.y - 34, text: 'Fire fed', colour: '#ffd27a', life: 1.4, maxLife: 1.4 });
    if (audio) audio.fireLit();
    return 1; // EVENT_GATHERED
  }
  state.messages.push({ text: 'The fire needs wood. Chop a pine first.', life: 5 });
  return 0;
}

/** Eat from the hotbar: a berry, or a roast berry when one is held. */
export function eatFood(state, audio) {
  const player = state.player;
  if (state.inventory.roastBerry > 0) {
    state.inventory.roastBerry -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.roastBerry.hunger);
    player.health = Math.min(PLAYER.maxHealth, player.health + FOOD.roastBerry.health);
    state.floats.push({ x: player.x, y: player.y - 30, text: `+${FOOD.roastBerry.hunger} Hunger`, colour: '#ffb347', life: 1.4, maxLife: 1.4 });
    if (audio) audio.eat();
    return true;
  }
  if (state.inventory.berry > 0) {
    state.inventory.berry -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.berry.hunger);
    state.floats.push({ x: player.x, y: player.y - 30, text: `+${FOOD.berry.hunger} Hunger`, colour: '#e87a8a', life: 1.4, maxLife: 1.4 });
    if (audio) audio.eat();
    return true;
  }
  state.messages.push({ text: 'Nothing to eat. Pick berries from the bushes.', life: 5 });
  return false;
}

/** The nearest gatherable node of any kind, for the autopilot and for hints. */
export function nearestGatherable(state) {
  return nearestNode(state, Infinity);
}
