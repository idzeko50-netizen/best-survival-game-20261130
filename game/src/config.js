// Every tuning number and colour for Emberfall in one place. The world is a fixed
// 3200x2400 pine valley; the camera shows a window of it scaled to the canvas, so no
// rule below depends on the screen size.
export const WORLD = { width: 3200, height: 2400 };

// One full day is 180 seconds. timeOfDay runs 0..1: dawn 0..0.06, day 0.06..0.45,
// dusk 0.45..0.58, night 0.58..0.97, dawn again 0.97..1. The game starts at 0.08.
export const DAY_LENGTH = 180;
export const PHASES = { dawnEnd: 0.06, dayEnd: 0.45, duskEnd: 0.58, nightEnd: 0.97 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 230,
  reach: 78,
  gatherTime: 0.45,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains this fast per second (faster at night); eating restores it.
  hungerDrainDay: 0.28,
  hungerDrainNight: 0.45,
  // Health lost per second while starving, and while cold at night outside firelight.
  starveDrain: 1.6,
  coldDrain: 0.9,
  // Health regained per second while fed and warm.
  regen: 1.2,
};

export const PINE = { woodPerChop: 1, chops: 3, woodTotal: 3 };
export const ROCK = { stonePerHit: 1, hits: 2, stoneTotal: 2 };
export const BUSH = { berriesPerPick: 3, regrowSeconds: 90 };

export const FOOD = {
  berry: { hunger: 12, health: 0 },
  roastBerry: { hunger: 34, health: 6 },
};

// Crafting recipes: cost in inventory counts, and what crafting makes.
export const RECIPES = {
  campfire: { label: 'Campfire', wood: 5, stone: 3, key: '1', blurb: 'Light and warmth. Wolves keep their distance.' },
  torch: { label: 'Torch', wood: 2, stone: 0, key: '2', blurb: 'Carry light with you. A small circle of safety.' },
  spear: { label: 'Wooden spear', wood: 3, stone: 1, key: '3', blurb: 'Longer reach, harder hits. Drives wolves off.' },
  wall: { label: 'Log wall', wood: 4, stone: 0, key: '4', blurb: 'A stout barrier. Wolves cannot pass it.' },
};

export const CAMPFIRE = { fuelMax: 100, burnDay: 0.35, burnNight: 0.8, woodFuel: 30, lightRadius: 230 };
export const TORCH = { lightRadius: 130 };
export const WALL = { health: 40 };
export const SPEAR = { reach: 120, damage: 34, knockback: 260 };
export const HAND = { reach: 78, damage: 12, knockback: 120 };

export const WOLF = {
  radius: 15,
  speed: 150,
  huntSpeed: 185,
  damage: 9,
  health: 40,
  // Wolves will not step inside a lit campfire's light unless the fire is nearly out.
  fireKeepOut: 0.8,
  spawnAtNight: true,
  packMin: 2,
  packMax: 3,
};

export const CROW = { count: 4, fleeRadius: 130 };

// Ash drifts always; rain comes in bursts; fog hangs at dawn.
export const WEATHER = { ashCount: 90, rainEveryMin: 55, rainEveryMax: 110, rainLength: 14 };

/** How many resource nodes and creatures the valley holds at the start. */
export const COUNTS = { pines: 150, rocks: 46, bushes: 34, clearings: 5 };

export const PALETTE = {
  // Ash-grey sky and ember light: the valley's two moods.
  skyDay: '#9aa5a0',
  skyDusk: '#c97e4a',
  skyNight: '#131a26',
  groundDay: '#5d6b46',
  groundNight: '#232c22',
  groundPatch: '#6d7a52',
  pineDark: '#2c4630',
  pine: '#3a5c38',
  pineLight: '#4d7345',
  trunk: '#4a3524',
  rock: '#8a8d90',
  rockDark: '#5f6266',
  berryLeaf: '#3f6136',
  berry: '#c73e4e',
  pond: '#5d7d84',
  pondDeep: '#45646b',
  playerCloak: '#7a5a34',
  playerHood: '#5d4326',
  playerSkin: '#d9b48f',
  wolf: '#3a3a40',
  wolfDark: '#26262b',
  // Firelit flank: at night the fire catches the wolf's back, so the body reads
  // against the dark ground instead of vanishing into it.
  wolfNight: '#6b5b45',
  wolfEye: '#ffb347',
  crow: '#1c1c22',
  fireCore: '#ffd27a',
  fireMid: '#ff8c2e',
  fireEdge: '#d94f1e',
  ember: '#ff9a3d',
  hudPanel: 'rgba(24, 20, 14, 0.72)',
  hudPanelBorder: '#8a6b3f',
  hudText: '#f2e8d5',
  hudMuted: '#c9b896',
  health: '#d94f3e',
  hunger: '#e8a13c',
  stamina: '#7fb069',
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survival (days) is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall.bestDays';
