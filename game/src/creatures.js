// The valley's creatures: ember-wolves that hunt at night and crows that keep the
// days company. Wolves are the threat the whole gather-craft loop answers: firelight
// holds them at the edge, walls stop them, a spear drives them off.
import { CAMPFIRE, TORCH, WOLF, WORLD } from './config.js';
import { range } from './random.js';

/** A night pack gathers out in the dark, a few hundred paces from the keeper. */
export function spawnWolfPack(state, random) {
  const pack = WOLF.packMin + Math.floor(random() * (WOLF.packMax - WOLF.packMin + 1));
  for (let i = 0; i < pack; i += 1) {
    const angle = random() * Math.PI * 2;
    const dist = 700 + random() * 300;
    state.wolves.push({
      x: state.player.x + Math.cos(angle) * dist,
      y: state.player.y + Math.sin(angle) * dist,
      health: WOLF.health, fleeing: false, fleeTimer: 0,
      attackCooldown: 0, howl: range(random, 1, 4),
    });
  }
  return pack;
}

/**
 * Advance wolves and crows one step. Returns event flags (hurt / game over) for the caller.
 * `nearFire` is the world's own firelight test, passed in so this file stays pure logic.
 */
export function updateCreatures(state, dt, night, random, audio, nearFire) {
  const player = state.player;
  let events = 0;
  if (night && state.wolves.length === 0 && state.elapsed > 5) {
    spawnWolfPack(state, random);
    events |= 8; // EVENT_WOLF_SPAWN
    state.messages.push({ text: 'Eyes in the dark — ember-wolves are closing in.', life: 5 });
    if (audio) audio.wolfGrowl();
  }
  if (!night && state.wolves.length > 0) {
    // Dawn: the pack melts back into the trees.
    state.wolves = [];
    state.wolvesDrivenOff += 1;
  }
  for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
    const w = state.wolves[i];
    if (w.health <= 0) { state.wolves.splice(i, 1); continue; }
    if (w.attackCooldown > 0) w.attackCooldown -= dt;
    const d = Math.hypot(w.x - player.x, w.y - player.y) || 1;
    if (w.fleeTimer > 0) {
      w.fleeTimer -= dt;
      w.x += ((w.x - player.x) / d) * WOLF.huntSpeed * dt;
      w.y += ((w.y - player.y) / d) * WOLF.huntSpeed * dt;
      if (w.fleeTimer <= 0 || d > 900) { state.wolves.splice(i, 1); continue; }
      continue;
    }
    const fire = nearFire(w.x, w.y);
    const fireLit = fire.near && fire.dist < CAMPFIRE.lightRadius * WOLF.fireKeepOut;
    const torchNear = player.torchLit && d < TORCH.lightRadius * 0.9;
    let speed = WOLF.speed;
    if (d < 420) speed = WOLF.huntSpeed;
    if (fireLit || torchNear) {
      // Circle the firelight's edge, looking for a way in.
      const cx = fire.near ? fire.x : player.x;
      const cy = fire.near ? fire.y : player.y;
      const cd = Math.hypot(w.x - cx, w.y - cy) || 1;
      const awayX = (w.x - cx) / cd;
      const awayY = (w.y - cy) / cd;
      const edge = fire.near ? cd - CAMPFIRE.lightRadius * WOLF.fireKeepOut : d - TORCH.lightRadius;
      if (edge < 20) {
        w.x += awayX * speed * 0.5 * dt;
        w.y += awayY * speed * 0.5 * dt;
      } else {
        w.x += -awayY * speed * 0.4 * dt;
        w.y += awayX * speed * 0.4 * dt;
      }
    } else {
      w.x += ((player.x - w.x) / d) * speed * dt;
      w.y += ((player.y - w.y) / d) * speed * dt;
    }
    // Walls stop them; a wall takes damage while a wolf worries at it.
    for (let j = state.structures.length - 1; j >= 0; j -= 1) {
      const s = state.structures[j];
      if (s.kind !== 'wall') continue;
      const wd = Math.hypot(w.x - s.x, w.y - s.y);
      if (wd < 34) {
        w.x = s.x + ((w.x - s.x) / (wd || 1)) * 34;
        w.y = s.y + ((w.y - s.y) / (wd || 1)) * 34;
        s.health -= 6 * dt;
        if (s.health <= 0) {
          state.structures.splice(j, 1);
          state.messages.push({ text: 'A log wall gives way under the wolves.', life: 5 });
        }
      }
    }
    // A wolf that reaches the keeper bites.
    if (d < player.radius + WOLF.radius + 4 && player.invulnerable <= 0) {
      player.health -= WOLF.damage;
      player.invulnerable = 1;
      player.hurtFlash = 0.4;
      state.floats.push({ x: player.x, y: player.y - 30, text: `-${WOLF.damage}`, colour: '#ff6b5e', life: 1.4, maxLife: 1.4 });
      state.messages.push({ text: 'An ember-wolf bites! Firelight or a spear will drive it off.', life: 5 });
      if (audio) audio.hurt();
      events |= 4; // EVENT_HURT
      w.attackCooldown = 1.2;
      player.x += ((player.x - w.x) / d) * 26;
      player.y += ((player.y - w.y) / d) * 26;
      if (player.health <= 0) {
        player.health = 0;
        state.gameOver = true;
        events |= 256; // EVENT_GAME_OVER
      }
    }
  }

  // Crows: daytime birds. They perch, hop, and fly off when the keeper comes close.
  for (const crow of state.crows) {
    crow.timer -= dt;
    if (crow.state === 'perch') {
      if (Math.hypot(crow.x - player.x, crow.y - player.y) < 130 || crow.timer <= 0) {
        crow.state = 'fly';
        crow.timer = 2 + random() * 2;
        const a = random() * Math.PI * 2;
        crow.vx = Math.cos(a) * 260;
        crow.vy = Math.sin(a) * 260;
      }
    } else {
      crow.flap += dt * 14;
      crow.x += crow.vx * dt;
      crow.y += crow.vy * dt;
      if (crow.timer <= 0 || crow.x < 40 || crow.x > WORLD.width - 40 || crow.y < 40 || crow.y > WORLD.height - 40) {
        crow.state = 'perch';
        crow.timer = 4 + random() * 10;
        crow.x = Math.max(60, Math.min(WORLD.width - 60, player.x + range(random, -400, 400)));
        crow.y = Math.max(60, Math.min(WORLD.height - 60, player.y + range(random, -400, 400)));
      }
    }
  }
  return events;
}
