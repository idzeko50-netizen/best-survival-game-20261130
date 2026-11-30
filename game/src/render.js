// Everything the valley looks like: terrain, trees, the keeper, wolves, firelight and
// weather, painted on one canvas. The HUD lives in hud.js; this file paints the world.
import { CAMPFIRE, PALETTE, TORCH, WORLD } from './config.js';
import { daylight, isDawn, isNight } from './world.js';
import { NODE_BUSH, NODE_PINE, NODE_ROCK } from './gather.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    lightCanvas.width = canvas.width;
    lightCanvas.height = canvas.height;
  }
  window.addEventListener('resize', resize);
  resize();

  function camera(state) {
    const p = state.player;
    const viewW = width;
    const viewH = height;
    let x = p.x - viewW / 2;
    let y = p.y - viewH / 2;
    x = Math.max(0, Math.min(WORLD.width - viewW, x));
    y = Math.max(0, Math.min(WORLD.height - viewH, y));
    // When the world is smaller than the view, centre it instead of clamping to a corner.
    if (WORLD.width < viewW) x = (WORLD.width - viewW) / 2;
    if (WORLD.height < viewH) y = (WORLD.height - viewH) / 2;
    return { x, y, width: viewW, height: viewH };
  }

  function lerp(a, b, t) { return a + (b - a) * t; }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mix(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
  }

  function drawGround(state, cam, day) {
    ctx.fillStyle = mix(PALETTE.groundNight, PALETTE.groundDay, day);
    ctx.fillRect(0, 0, width, height);
    // Clearings read as lighter meadow.
    ctx.globalAlpha = 0.25;
    for (const c of state.clearings) {
      ctx.fillStyle = mix('#1c221a', '#7d8a60', day);
      ctx.beginPath();
      ctx.ellipse(c.x - cam.x, c.y - cam.y, c.r, c.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Ground speckles: grass tufts and stones, seeded with the world.
    for (const s of state.speckles) {
      const sx = s.x - cam.x;
      const sy = s.y - cam.y;
      if (sx < -10 || sx > width + 10 || sy < -10 || sy > height + 10) continue;
      ctx.fillStyle = s.shade > 0.5 ? mix('#141a14', '#6e7d55', day) : mix('#141a14', '#5a6846', day);
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // The pond, north-west: still water with a slow shimmer.
    const pond = state.pond;
    const px = pond.x - cam.x;
    const py = pond.y - cam.y;
    ctx.fillStyle = mix(PALETTE.pondDeep, PALETTE.pond, 0.4 + day * 0.6);
    ctx.beginPath();
    ctx.ellipse(px, py, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(220,235,235,${0.12 + day * 0.2})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(px, py, pond.rx * (0.4 + i * 0.25), pond.ry * (0.4 + i * 0.25), 0, 0.3 + i * 0.7, 0.3 + i * 0.7 + 1.1);
      ctx.stroke();
    }
  }

  function drawPine(node, cam, t) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    const s = node.size;
    const sway = Math.sin(t * 0.7 + node.sway) * 2 * s;
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(x - 4 * s, y - 6, 8 * s, 14);
    const tiers = [
      { w: 46, h: 34, y0: -44 },
      { w: 36, h: 30, y0: -66 },
      { w: 24, h: 26, y0: -86 },
    ];
    for (let i = 0; i < tiers.length; i += 1) {
      const tier = tiers[i];
      ctx.fillStyle = [PALETTE.pineDark, PALETTE.pine, PALETTE.pineLight][i];
      ctx.beginPath();
      ctx.moveTo(x + sway * (i + 1) * 0.3 - tier.w * s / 2, y + tier.y0 * s + tier.h * s);
      ctx.lineTo(x + sway * (i + 1) * 0.3, y + tier.y0 * s);
      ctx.lineTo(x + sway * (i + 1) * 0.3 + tier.w * s / 2, y + tier.y0 * s + tier.h * s);
      ctx.closePath();
      ctx.fill();
    }
    if (!node.alive) {
      // A felled pine leaves a stump.
      ctx.fillStyle = '#6b5136';
      ctx.beginPath();
      ctx.ellipse(x, y + 4, 12 * s, 6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRock(node, cam) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    const s = node.size;
    ctx.fillStyle = node.alive ? PALETTE.rock : PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(x - 22 * s, y + 8);
    ctx.lineTo(x - 12 * s, y - 14 * s);
    ctx.lineTo(x + 8 * s, y - 18 * s);
    ctx.lineTo(x + 22 * s, y + 2);
    ctx.lineTo(x + 14 * s, y + 10);
    ctx.lineTo(x - 14 * s, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(x - 12 * s, y - 14 * s);
    ctx.lineTo(x + 8 * s, y - 18 * s);
    ctx.lineTo(x + 2 * s, y - 4 * s);
    ctx.closePath();
    ctx.fill();
  }

  function drawBush(node, cam) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    const s = node.size;
    ctx.fillStyle = PALETTE.berryLeaf;
    for (const [ox, oy, r] of [[-12, 2, 13], [10, 4, 12], [0, -8, 14], [-2, 8, 11]]) {
      ctx.beginPath();
      ctx.arc(x + ox * s, y + oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    if (node.alive) {
      ctx.fillStyle = PALETTE.berry;
      for (const [ox, oy] of [[-10, -4], [8, -2], [0, 6], [12, 8], [-4, -10]]) {
        ctx.beginPath();
        ctx.arc(x + ox * s, y + oy * s, 3.4 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = '#5d4a33';
      ctx.lineWidth = 2;
      for (const [ox, oy] of [[-8, -6], [6, -8], [0, 4]]) {
        ctx.beginPath();
        ctx.moveTo(x, y + 6);
        ctx.lineTo(x + ox * s, y + oy * s);
        ctx.stroke();
      }
    }
  }

  function drawCampfire(s, cam, t) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    // Stone ring.
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (s.fuel <= 0) {
      // Cold ashes: grey, no flame.
      ctx.fillStyle = '#4a4a48';
      ctx.beginPath();
      ctx.ellipse(x, y, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // Logs.
    ctx.strokeStyle = '#3a2a18';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x - 12, y + 4); ctx.lineTo(x + 12, y - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 12, y - 4); ctx.lineTo(x + 12, y + 4); ctx.stroke();
    // Flickering flame: three layered tongues.
    const flick = Math.sin(t * 11 + s.x) * 3 + Math.sin(t * 23) * 1.5;
    const flames = [
      { h: 34 + flick, w: 20, colour: PALETTE.fireEdge },
      { h: 26 + flick * 0.7, w: 14, colour: PALETTE.fireMid },
      { h: 17 + flick * 0.5, w: 9, colour: PALETTE.fireCore },
    ];
    for (const f of flames) {
      ctx.fillStyle = f.colour;
      ctx.beginPath();
      ctx.moveTo(x - f.w / 2, y);
      ctx.quadraticCurveTo(x - f.w / 4, y - f.h * 0.7, x + flick * 0.3, y - f.h);
      ctx.quadraticCurveTo(x + f.w / 4, y - f.h * 0.7, x + f.w / 2, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawWall(s, cam) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.angle + Math.PI / 2);
    for (let i = -1; i <= 1; i += 1) {
      ctx.fillStyle = i === 0 ? '#6b5136' : '#7d6242';
      ctx.beginPath();
      ctx.roundRect(-26, i * 11 - 5, 52, 10, 5);
      ctx.fill();
      ctx.strokeStyle = '#4a3524';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
    if (s.health < WALL_HEALTH_FULL * 0.5) {
      ctx.strokeStyle = 'rgba(30,20,10,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 12);
      ctx.lineTo(x + 6, y + 10);
      ctx.stroke();
    }
  }

  function drawPlayer(state, cam, t) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(t * 12) * 2 : Math.sin(t * 2) * 1;
    const flash = p.hurtFlash > 0 && Math.floor(t * 14) % 2 === 0;
    ctx.save();
    ctx.translate(x, y + bob);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 14 - bob, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Spear, held out when equipped.
    if (p.hasSpear) {
      ctx.save();
      ctx.rotate(p.facing + (p.swing > 0 ? -0.9 : 0.15));
      ctx.strokeStyle = '#8a6b3f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(46, 0);
      ctx.stroke();
      ctx.fillStyle = '#c9ccd2';
      ctx.beginPath();
      ctx.moveTo(46, 0);
      ctx.lineTo(56, -4);
      ctx.lineTo(56, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Cloak: a hooded keeper, ash-brown, with a satchel.
    ctx.fillStyle = flash ? '#c9c9c9' : PALETTE.playerCloak;
    ctx.beginPath();
    ctx.moveTo(-13, 14);
    ctx.quadraticCurveTo(-16, -4, -9, -12);
    ctx.lineTo(9, -12);
    ctx.quadraticCurveTo(16, -4, 13, 14);
    ctx.closePath();
    ctx.fill();
    // Hood and a face in shadow.
    ctx.fillStyle = flash ? '#c9c9c9' : PALETTE.playerHood;
    ctx.beginPath();
    ctx.arc(0, -14, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    ctx.beginPath();
    ctx.arc(Math.cos(p.facing) * 3, -14 + Math.sin(p.facing) * 2, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath();
    ctx.arc(Math.cos(p.facing) * 4, -14 + Math.sin(p.facing) * 2, 3.4, 0, Math.PI * 2);
    ctx.fill();
    // Torch flame, held high when lit.
    if (p.torchLit) {
      const fx = -14;
      const fy = -18;
      ctx.fillStyle = PALETTE.fireMid;
      ctx.beginPath();
      ctx.arc(fx, fy + Math.sin(t * 13) * 1.5, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.arc(fx, fy + Math.sin(t * 13) * 1.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWolf(w, cam, t, night) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    const run = Math.sin(t * 14 + w.x * 0.01) * 2;
    ctx.save();
    ctx.translate(x, y);
    // Staging may ask a wolf to face the fire (its head is drawn on the +x side);
    // live wolves never set this and keep facing right as before.
    if (w.faceLeft) ctx.scale(-1, 1);
    // At night the fire catches the wolf's back: a warm rim so the threat reads
    // against the dark, not in it.
    if (night) {
      ctx.strokeStyle = 'rgba(255,154,61,0.8)';
      ctx.lineWidth = 3;
      ctx.shadowColor = PALETTE.wolfEye;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body, head, ears, tail — a low, dark shape with ember eyes. At night the
    // firelit flank (wolfNight) keeps the silhouette readable against the ground.
    ctx.fillStyle = w.fleeing ? PALETTE.wolf : (night ? PALETTE.wolfNight : PALETTE.wolfDark);
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(19, -7 + run * 0.3, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12, -15); ctx.lineTo(15, -25); ctx.lineTo(20, -15); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(21, -15); ctx.lineTo(24, -25); ctx.lineTo(28, -14); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.quadraticCurveTo(-34, -7 + run, -31, 5);
    ctx.quadraticCurveTo(-24, 2, -22, 2);
    ctx.closePath();
    ctx.fill();
    // Glowing eyes — the thing you see first at night. Big and bright enough
    // to read at contact-sheet size.
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.shadowColor = PALETTE.wolfEye;
    ctx.shadowBlur = night ? 22 : 3;
    ctx.beginPath(); ctx.arc(23, -9, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(23, -3.5, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawCrow(crow, cam, t) {
    const x = crow.x - cam.x;
    const y = crow.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = PALETTE.crow;
    if (crow.state === 'fly') {
      const flap = Math.sin(crow.flap) * 8;
      ctx.beginPath();
      ctx.ellipse(-4, -flap * 0.4, 9, 3, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(4, flap * 0.4, 9, 3, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(6, -3, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(9, -3);
    ctx.lineTo(13, -2);
    ctx.lineTo(9, -1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(state, cam, day) {
    for (const p of state.particles) {
      if (p.kind === 'star') continue; // Stars are painted with the night overlay.
      const sx = p.x - cam.x;
      const sy = p.y - cam.y;
      if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;
      if (p.kind === 'ash') {
        ctx.fillStyle = `rgba(210,205,195,${p.alpha * (0.4 + day * 0.4)})`;
        ctx.fillRect(sx, sy, p.size, p.size);
      } else if (p.kind === 'rain' && state.rain > 0) {
        ctx.strokeStyle = `rgba(180,200,215,${p.alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 3, sy + 12);
        ctx.stroke();
      } else if (p.kind === 'ember' && p.life > 0) {
        ctx.fillStyle = `rgba(255,154,61,${p.alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'mote') {
        ctx.fillStyle = `rgba(240,230,200,${p.alpha * (0.3 + day * 0.7)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawNight(state, cam, day, t) {
    const night = isNight(state.timeOfDay);
    const darkness = 1 - day;
    if (darkness <= 0.02 && !night) return;
    lightCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lightCtx.clearRect(0, 0, width, height);
    // The dark itself: deep blue at night, a warm dusk haze at the edges of day.
    const nightColour = isDawn(state.timeOfDay) ? 'rgba(70,80,110,0.55)' : 'rgba(10,14,28,0.88)';
    lightCtx.fillStyle = nightColour;
    lightCtx.globalAlpha = darkness;
    lightCtx.fillRect(0, 0, width, height);
    lightCtx.globalAlpha = 1;
    // Punch light out of the dark: fires, the torch, and a little around the keeper.
    lightCtx.globalCompositeOperation = 'destination-out';
    function punch(x, y, r, strength) {
      const g = lightCtx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.55})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(x, y, r, 0, Math.PI * 2);
      lightCtx.fill();
    }
    for (const s of state.structures) {
      if (s.kind !== 'campfire' || s.fuel <= 0) continue;
      const flicker = 1 + Math.sin(t * 9 + s.x) * 0.06;
      punch(s.x - cam.x, s.y - cam.y, CAMPFIRE.lightRadius * flicker, 0.95);
    }
    if (state.player.torchLit) punch(state.player.x - cam.x, state.player.y - cam.y, TORCH.lightRadius, 0.85);
    punch(state.player.x - cam.x, state.player.y - cam.y, 90, 0.35);
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0, width, height);
    // Stars, faint through the dark.
    if (night) {
      for (const p of state.particles) {
        if (p.kind !== 'star') continue;
        const sx = p.x - cam.x;
        const sy = p.y - cam.y;
        if (sx < 0 || sx > width || sy < 0 || sy > height) continue;
        const tw = 0.5 + 0.5 * Math.sin(t * 2 + p.twinkle);
        ctx.fillStyle = `rgba(230,235,255,${p.alpha * tw * darkness})`;
        ctx.fillRect(sx, sy, p.size, p.size);
      }
    }
    // Dawn fog: a soft vertical gradient thickening toward the ground, plus one
    // slow-drifting low-alpha mist bank — mist, not hard horizontal bands.
    if (isDawn(state.timeOfDay)) {
      const fg = ctx.createLinearGradient(0, 0, 0, height);
      fg.addColorStop(0, 'rgba(200,205,215,0)');
      fg.addColorStop(0.55, 'rgba(200,205,215,0.08)');
      fg.addColorStop(1, 'rgba(200,205,215,0.16)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, width, height);
      const mx = ((t * 8) % (width + 800)) - 400;
      const mg = ctx.createRadialGradient(mx, height * 0.78, 0, mx, height * 0.78, 460);
      mg.addColorStop(0, 'rgba(205,210,220,0.10)');
      mg.addColorStop(1, 'rgba(205,210,220,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, width, height);
    }
  }

  function drawFloats(state, cam) {
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floats) {
      const a = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.colour;
      ctx.globalAlpha = a;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function draw(state, screen, t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cam = camera(state);
    const day = daylight(state.timeOfDay);
    drawGround(state, cam, day);
    // Depth order: everything that stands on the ground, sorted by its feet.
    const drawables = [];
    for (const node of state.nodes) {
      if (node.x < cam.x - 80 || node.x > cam.x + cam.width + 80 || node.y < cam.y - 120 || node.y > cam.y + cam.height + 80) continue;
      drawables.push({ y: node.y, draw: () => {
        if (node.kind === NODE_PINE) drawPine(node, cam, t);
        else if (node.kind === NODE_ROCK) drawRock(node, cam);
        else drawBush(node, cam);
      } });
    }
    for (const s of state.structures) {
      drawables.push({ y: s.y, draw: () => {
        if (s.kind === 'campfire') drawCampfire(s, cam, t);
        else drawWall(s, cam);
      } });
    }
    for (const w of state.wolves) drawables.push({ y: w.y, draw: () => drawWolf(w, cam, t, isNight(state.timeOfDay)) });
    for (const crow of state.crows) {
      if (crow.state === 'perch') drawables.push({ y: crow.y, draw: () => drawCrow(crow, cam, t) });
    }
    drawables.push({ y: state.player.y, draw: () => drawPlayer(state, cam, t) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    // Flying crows above everything on the ground.
    for (const crow of state.crows) {
      if (crow.state === 'fly') drawCrow(crow, cam, t);
    }
    drawParticles(state, cam, day);
    drawNight(state, cam, day, t);
    drawFloats(state, cam);
    // Vignette: the valley closes in a little at the edges, day or night.
    const vg = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.45, width / 2, height / 2, Math.max(width, height) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, width, height);
  }

  return { draw, resize, camera };
}

const WALL_HEALTH_FULL = 40;
