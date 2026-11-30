// The HUD, drawn on the same canvas in the same art as the world: ember-and-timber
// panels, serif titles, no DOM chrome. It shows health, hunger, the day clock, the
// hotbar, messages, the craft menu and the title / pause / game-over screens.
import { FONT, FONT_UI, PALETTE, PLAYER } from './config.js';
import { craftMenuRows } from './craft.js';
import { isNight } from './world.js';

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudPanelBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function bar(x, y, w, h, frac, colour, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    if (frac > 0) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, Math.max(6, (w - 4) * frac), h - 4, (h - 4) / 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 12px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 10, y + h / 2 + 0.5);
    ctx.textAlign = 'right';
    ctx.fillText(String(value), x + w - 10, y + h / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  function phaseName(state) {
    const t = state.timeOfDay;
    if (t < 0.06) return 'Dawn';
    if (t < 0.45) return 'Day';
    if (t < 0.58) return 'Dusk';
    if (t < 0.97) return 'Night';
    return 'Dawn';
  }

  function drawClock(state) {
    const x = width - 132;
    const y = 16;
    panel(x, y, 116, 64);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 15px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Day ${state.day}`, x + 12, y + 20);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `12px ${FONT_UI}`;
    ctx.fillText(phaseName(state), x + 12, y + 40);
    // A small sun/moon dial: the marker travels the arc through the day.
    const cx = x + 92;
    const cy = y + 34;
    ctx.strokeStyle = PALETTE.hudMuted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, Math.PI, 0);
    ctx.stroke();
    const a = Math.PI + state.timeOfDay * Math.PI;
    const mx = cx + Math.cos(a) * 14;
    const my = cy - Math.sin(a) * 14;
    ctx.fillStyle = isNight(state.timeOfDay) ? '#dfe6ff' : '#ffd27a';
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMeters(state) {
    const x = 16;
    const y = 16;
    panel(x, y, 236, 64);
    const p = state.player;
    bar(x + 10, y + 10, 216, 20, p.health / PLAYER.maxHealth, PALETTE.health, 'Health', Math.ceil(p.health));
    bar(x + 10, y + 36, 216, 20, p.hunger / PLAYER.maxHunger, PALETTE.hunger, 'Hunger', Math.ceil(p.hunger));
  }

  function drawHotbar(state) {
    const slots = [
      { key: '1', label: 'Berry', count: state.inventory.berry + state.inventory.roastBerry, icon: 'berry' },
      { key: '2', label: 'Wood', count: state.inventory.wood, icon: 'wood' },
      { key: '3', label: 'Stone', count: state.inventory.stone, icon: 'stone' },
      { key: '4', label: 'Torch', count: state.inventory.torch, icon: 'torch' },
      { key: '5', label: 'Spear', count: state.inventory.spear, icon: 'spear' },
    ];
    const slotW = 64;
    const gap = 8;
    const total = slots.length * slotW + (slots.length - 1) * gap;
    const startX = (width - total) / 2;
    const y = height - 76;
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      const x = startX + i * (slotW + gap);
      const selected = state.selectedSlot === i + 1;
      ctx.fillStyle = selected ? 'rgba(232,161,60,0.28)' : PALETTE.hudPanel;
      ctx.beginPath();
      ctx.roundRect(x, y, slotW, slotW, 8);
      ctx.fill();
      ctx.strokeStyle = selected ? '#e8a13c' : PALETTE.hudPanelBorder;
      ctx.lineWidth = selected ? 2.5 : 1.5;
      ctx.stroke();
      drawSlotIcon(slot.icon, x + slotW / 2, y + 26, state);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `600 12px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText(slot.label, x + slotW / 2, y + 50);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `11px ${FONT_UI}`;
      ctx.textAlign = 'left';
      ctx.fillText(slot.key, x + 7, y + 13);
      if (slot.count > 0) {
        ctx.fillStyle = PALETTE.hudText;
        ctx.font = `700 13px ${FONT_UI}`;
        ctx.textAlign = 'right';
        ctx.fillText(`×${slot.count}`, x + slotW - 7, y + 13);
      }
      ctx.textAlign = 'left';
    }
    // What the selected slot does, in one line under the bar.
    const hints = {
      1: 'E — eat a berry (roast ones fill you more)',
      2: 'Wood — chop pines, feed the fire, build',
      3: 'Stone — mine rocks, raise a campfire',
      4: 'Torch — light you carry (already lit)',
      5: 'Spear — Space drives wolves off',
    };
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `12px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText(hints[state.selectedSlot] || '', width / 2, y + slotW + 18);
    ctx.textAlign = 'left';
  }

  function drawSlotIcon(icon, x, y, state) {
    if (icon === 'berry') {
      ctx.fillStyle = '#c73e4e';
      ctx.beginPath(); ctx.arc(x - 4, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 4, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8a13c';
      ctx.beginPath(); ctx.arc(x, y - 4, 3, 0, Math.PI * 2); ctx.fill();
    } else if (icon === 'wood') {
      ctx.fillStyle = '#8a6b3f';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.5);
      ctx.beginPath();
      ctx.roundRect(-11, -4, 22, 8, 4);
      ctx.fill();
      ctx.restore();
    } else if (icon === 'stone') {
      ctx.fillStyle = '#8a8d90';
      ctx.beginPath();
      ctx.moveTo(x - 9, y + 5);
      ctx.lineTo(x - 5, y - 7);
      ctx.lineTo(x + 6, y - 6);
      ctx.lineTo(x + 10, y + 5);
      ctx.closePath();
      ctx.fill();
    } else if (icon === 'torch') {
      ctx.strokeStyle = '#8a6b3f';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x, y - 2); ctx.stroke();
      ctx.fillStyle = state.player.torchLit ? PALETTE.fireMid : '#5a5348';
      ctx.beginPath(); ctx.arc(x, y - 6, 5, 0, Math.PI * 2); ctx.fill();
    } else if (icon === 'spear') {
      ctx.strokeStyle = '#8a6b3f';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 10, y + 8); ctx.lineTo(x + 8, y - 8); ctx.stroke();
      ctx.fillStyle = '#c9ccd2';
      ctx.beginPath(); ctx.moveTo(x + 8, y - 8); ctx.lineTo(x + 13, y - 5); ctx.lineTo(x + 11, y - 2); ctx.closePath(); ctx.fill();
    }
  }

  function drawMessages(state) {
    ctx.font = `13px ${FONT_UI}`;
    ctx.textAlign = 'left';
    let y = height - 150;
    for (const m of state.messages) {
      ctx.globalAlpha = Math.min(1, m.life);
      ctx.fillStyle = PALETTE.hudText;
      ctx.fillText(m.text, 18, y);
      y -= 20;
    }
    ctx.globalAlpha = 1;
  }

  function drawObjective(state) {
    let text = '';
    const inv = state.inventory;
    const hasFire = state.structures.some((s) => s.kind === 'campfire' && s.fuel > 0);
    if (state.gameOver) return;
    if (!hasFire && inv.wood < 5) text = 'Chop pines for wood — a campfire needs 5 wood and 3 stone';
    else if (!hasFire && inv.stone < 3) text = 'Mine rocks for stone — a campfire needs 5 wood and 3 stone';
    else if (!hasFire) text = 'Press C and craft a campfire before night falls';
    else if (isNight(state.timeOfDay)) text = 'Night — stay in the firelight, spear ready';
    else text = 'Gather, craft, eat — night comes again';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `italic 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.9;
    ctx.fillText(text, width / 2, 34);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawCraftMenu(state) {
    if (!state.craftOpen) return;
    const rows = craftMenuRows(state);
    const w = 460;
    const h = 92 + rows.length * 62;
    const x = (width - w) / 2;
    const y = (height - h) / 2;
    ctx.fillStyle = 'rgba(10,8,6,0.55)';
    ctx.fillRect(0, 0, width, height);
    panel(x, y, w, h);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 22px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Craft', width / 2, y + 36);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `13px ${FONT_UI}`;
    ctx.fillText('Press 1–4 to craft · C to close', width / 2, y + 58);
    ctx.textAlign = 'left';
    rows.forEach((row, i) => {
      const ry = y + 76 + i * 62;
      ctx.fillStyle = row.affordable ? 'rgba(232,161,60,0.14)' : 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.roundRect(x + 14, ry, w - 28, 52, 6);
      ctx.fill();
      ctx.fillStyle = row.affordable ? PALETTE.hudText : PALETTE.hudMuted;
      ctx.font = `700 15px ${FONT_UI}`;
      ctx.fillText(`${row.key}. ${row.label}`, x + 28, ry + 20);
      ctx.font = `12px ${FONT_UI}`;
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.fillText(row.blurb, x + 28, ry + 40);
      ctx.textAlign = 'right';
      ctx.fillStyle = row.affordable ? '#e8a13c' : PALETTE.hudMuted;
      ctx.font = `600 13px ${FONT_UI}`;
      const cost = `${row.wood} wood${row.stone ? ` · ${row.stone} stone` : ''}`;
      ctx.fillText(cost, x + w - 28, ry + 20);
      ctx.fillText(`have ${state.inventory.wood} / ${state.inventory.stone}`, x + w - 28, ry + 40);
      ctx.textAlign = 'left';
    });
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(12,10,8,0.62)';
    ctx.fillRect(0, 0, width, height);
    const cx = width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8a13c';
    ctx.font = `italic 20px ${FONT}`;
    ctx.fillText('A lone keeper. A pine valley. One long night.', cx, height * 0.3);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 64px ${FONT}`;
    ctx.fillText('EMBERFALL', cx, height * 0.3 + 78);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `15px ${FONT_UI}`;
    ctx.fillText('Chop wood. Mine stone. Pick berries. Craft a campfire — and keep it lit.', cx, height * 0.3 + 112);
    ctx.fillText('When the ember-wolves come, firelight holds them back. A spear drives them off.', cx, height * 0.3 + 136);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `14px ${FONT_UI}`;
    const lines = [
      'WASD / arrows — move      Space or click — gather · chop · attack',
      'E — eat · cook and feed the fire      C — craft      1–5 — hotbar      M — mute',
    ];
    ctx.fillText(lines[0], cx, height * 0.3 + 186);
    ctx.fillText(lines[1], cx, height * 0.3 + 210);
    ctx.fillStyle = '#ffd27a';
    ctx.font = `600 17px ${FONT_UI}`;
    ctx.fillText('Press Space or click to begin', cx, height * 0.3 + 258);
    if (best > 0) {
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `13px ${FONT_UI}`;
      ctx.fillText(`Longest survival so far: ${best} day${best === 1 ? '' : 's'}`, cx, height * 0.3 + 288);
    }
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(12,10,8,0.6)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText('Paused', width / 2, height / 2 - 10);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `15px ${FONT_UI}`;
    ctx.fillText('Esc or P to keep going', width / 2, height / 2 + 26);
    ctx.textAlign = 'left';
  }

  function drawGameOver(state, best) {
    ctx.fillStyle = 'rgba(12,8,6,0.72)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff6b5e';
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText('The valley keeps you', width / 2, height / 2 - 40);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `16px ${FONT_UI}`;
    ctx.fillText(`You survived ${state.day} day${state.day === 1 ? '' : 's'} · gathered ${state.gatheredTotal} things · built ${state.builtTotal} · drove off ${state.wolvesDrivenOff} wolves`, width / 2, height / 2 + 4);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `14px ${FONT_UI}`;
    ctx.fillText(`Longest survival: ${Math.max(best, state.day)} day${Math.max(best, state.day) === 1 ? '' : 's'}`, width / 2, height / 2 + 32);
    ctx.fillStyle = '#ffd27a';
    ctx.font = `600 17px ${FONT_UI}`;
    ctx.fillText('Press R to try again', width / 2, height / 2 + 72);
    ctx.textAlign = 'left';
  }

  return {
    resize,
    drawPlay(state) {
      drawMeters(state);
      drawClock(state);
      drawHotbar(state);
      drawMessages(state);
      drawObjective(state);
      drawCraftMenu(state);
    },
    drawTitle,
    drawPaused,
    drawGameOver,
  };
}
