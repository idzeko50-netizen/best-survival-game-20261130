// Crafting: what gathered wood and stone become. Each recipe spends one resource to
// save another — wood burned to keep the fire alive is wood that cannot become a wall.
import { CAMPFIRE, RECIPES, WALL } from './config.js';

/** Whether the inventory can pay for the named recipe right now. */
export function canCraft(state, name) {
  const recipe = RECIPES[name];
  if (!recipe) return false;
  return state.inventory.wood >= recipe.wood && state.inventory.stone >= recipe.stone;
}

/**
 * Craft the named recipe. Campfires and walls are placed in the world at the keeper's
 * feet (a wall just ahead, in the facing direction); torches and spears go to the
 * inventory and are equipped. Returns true when something was crafted.
 */
export function craftRecipe(state, name, audio) {
  const recipe = RECIPES[name];
  if (!recipe || !canCraft(state, name)) return false;
  state.inventory.wood -= recipe.wood;
  state.inventory.stone -= recipe.stone;
  const player = state.player;
  if (name === 'campfire') {
    state.structures.push({
      kind: 'campfire', x: player.x + Math.cos(player.facing) * 44, y: player.y + Math.sin(player.facing) * 44,
      fuel: CAMPFIRE.fuelMax, built: state.elapsed,
    });
    state.messages.push({ text: 'Campfire lit. Its light is the only safe place tonight.', life: 5 });
  } else if (name === 'wall') {
    state.structures.push({
      kind: 'wall', x: player.x + Math.cos(player.facing) * 52, y: player.y + Math.sin(player.facing) * 52,
      health: WALL.health, angle: player.facing,
    });
    state.messages.push({ text: 'Log wall raised. Wolves cannot pass it.', life: 5 });
  } else if (name === 'torch') {
    state.inventory.torch += 1;
    player.torchLit = true;
    state.messages.push({ text: 'Torch lit. Carry the light with you.', life: 5 });
  } else if (name === 'spear') {
    state.inventory.spear += 1;
    player.hasSpear = true;
    state.messages.push({ text: 'Wooden spear ready. Space drives the wolves off.', life: 5 });
  }
  state.builtTotal += 1;
  state.floats.push({ x: player.x, y: player.y - 34, text: recipe.label, colour: '#ffd27a', life: 1.4, maxLife: 1.4 });
  if (audio) audio.craft();
  return true;
}

/** The craft menu's rows, in menu order, with what each costs and whether it is affordable. */
export function craftMenuRows(state) {
  return Object.entries(RECIPES).map(([name, recipe]) => ({
    name,
    label: recipe.label,
    blurb: recipe.blurb,
    key: recipe.key,
    wood: recipe.wood,
    stone: recipe.stone,
    affordable: canCraft(state, name),
  }));
}
