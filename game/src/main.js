// "When the Mountain Calls" — a seeded ASCII roguelike. One adventurer, nine regions,
// one true clue, gear that gates danger, and a pass that changes on the way back.
import { buildWorld, alterRegions, mulberry32, MAP_W, MAP_H } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const W = 1280, H = 800;
const CELL_W = 14, CELL_H = 26;
const MAP_X = 12, MAP_Y = 78;
const PANEL_X = 674, PANEL_W = 580;

const PALETTE = {
  bg: '#0b0e0c', panel: '#101712', line: '#25352b',
  text: '#b9d6c4', dim: '#6f8a79', bright: '#e7ffe0',
  wall: '#4f6b57', water: '#2f5f8f', chasm: '#8a6a3a', dark: '#152019',
  player: '#e9ffd6', mob: '#e07a6a', gear: '#7ad7c8', quest: '#ffd479', gate: '#d7c26a',
  gold: '#e8c46a', power: '#a9e08a', danger: '#ff8a70',
};

const params = new URLSearchParams(location.search);
const SEED = (parseInt(params.get('seed') || '1', 10) || 1) >>> 0;
const SHOT = params.get('shot');

let world = buildWorld(SEED);
let state = null;
let mode = 'play';
let modal = null;
let msg = [];
let steps = 0;

function newRun() {
  world = buildWorld(SEED);
  state = { region: 0, hp: 10, maxHp: 10, atk: 1, def: 0, gold: 0, gear: [], steps: 0 };
  mode = 'play';
  modal = null;
  msg = [
    'You reach the forehills at dawn.',
    `The mountain has one quest for seed #${SEED}: ${world.questText}.`,
    'Arrows move · 1/2 choose · R restart',
  ];
  placePlayerInRegion(0);
  if (SHOT === 'play') setupPlayShot();
  if (SHOT === 'return') setupReturnShot();
  if (SHOT === 'end') setupEndShot();
  render();
}

function region() { return world.regions[state.region]; }

function placePlayerInRegion(i) {
  state.region = i;
  const r = world.regions[i];
  state.x = r.back.x;
  state.y = r.back.y;
}

function hasGear(k) { return state.gear.includes(k); }

function tileAt(x, y) { return region().tiles[y] ? region().tiles[y][x] : '#'; }
function setTile(x, y, ch) { const r = region().tiles; r[y] = r[y].slice(0, x) + ch + r[y].slice(x + 1); }

function itemAt(x, y) { return region().items.find((it) => it.x === x && it.y === y); }
function mobAt(x, y) { return region().mobs.find((m) => m.x === x && m.y === y); }
function encAt(x, y) { return region().enc.find((e) => e.x === x && e.y === y); }

function logLine(t) {
  msg.push(t);
  if (msg.length > 4) msg.shift();
}

function note(t) { statusEl.textContent = t; }

function move(dx, dy) {
  if (mode !== 'play') return;
  const nx = state.x + dx, ny = state.y + dy;
  const ch = tileAt(nx, ny);
  const item = itemAt(nx, ny);
  const mob = mobAt(nx, ny);
  const enc = encAt(nx, ny);

  if (mob) {
    fight(mob);
  } else if (enc && ch === '?') {
    modal = { kind: 'enc', enc };
    return;
  } else if (ch === '>' ) {
    if (state.region >= 8) {
      logLine('The summit winds: there is no higher gate.');
      return;
    }
    if (state.stage === 'return') {
      logLine('You will not climb further — the way down is what matters now.');
      return;
    }
    enterRegion(state.region + 1);
    return;
  } else if (ch === '<') {
    if (state.region <= 0) {
      if (world.stage === 'return') return victory();
      logLine('The trailhead. Nothing waits for you below.');
      return;
    }
    enterRegion(state.region - 1);
    return;
  } else if (ch === '#') {
    logLine('The rock is sheer here.');
    return;
  } else if (ch === '~') {
    logLine('The water is too fast to wade.');
    return;
  } else if (ch === '^') {
    if (!hasGear('rope')) { logLine('A chasm: a rope would bridge it.'); return; }
    logLine('You rope across the chasm.');
  } else if (ch === ' ') {
    if (!hasGear('torch')) { logLine('It is black as a sealed jar. A torch would help.'); return; }
    logLine('The torch pushes the dark back.');
  } else if (ch === 'X') {
    logLine('The pass collapsed here on the way up.');
    return;
  }

  if (item) takeItem(item);
  state.x = nx;
  state.y = ny;
  steps += 1;
  state.steps = steps;
  if (mode === 'play') mobsAct();
  render();
}

function enterRegion(i) {
  if (state.region < i && world.stage === 'return') world.stage = 'climb';
  placePlayerInRegion(i);
  const r = world.regions[i];
  logLine(i > 0 && world.stage === 'return' ? `Region ${i + 1}: ${r.name} — the way back looks different.` : `Region ${i + 1}: ${r.name}.`);
  if (world.changed && world.stage === 'return') logLine('Rubble has closed the old paths.');
}

function takeItem(it) {
  setTile(it.x, it.y, '.');
  region().items = region().items.filter((o) => o !== it);
  if (it.type === 'relic') {
    state.gear.push('relic');
    world.stage = 'return';
    alterRegions(world);
    logLine('You lift the Sun Relic. The mountain exhales — the pass behind you has changed.');
    logLine('Now carry it back down to the trailhead.');
    return;
  }
  if (it.type === 'totem') {
    if (hasGear('sword')) {
      world.stage = 'return';
      alterRegions(world);
      logLine('You split the Grey Totem with one blow. The curse breaks; the pass behind you shifts.');
      logLine('Now carry the news back down to the trailhead.');
    } else {
      logLine('The totem is bound in iron — a sword could split it.');
    }
    return;
  }
  if (it.type === 'potion') { state.hp = Math.min(state.maxHp, state.hp + 3); logLine('You drink the draught. +3 hp.'); return; }
  if (it.type === 'gold') { state.gold += 8; logLine('A pouch of old gold: +8.'); return; }
  state.gear.push(it.type);
  logLine(`You take the ${it.name} (${it.desc}).`);
}

function fight(mob) {
  const dmg = state.atk + (hasGear('sword') ? 1 : 0);
  mob.hp -= dmg;
  if (mob.hp <= 0) {
    region().mobs = region().mobs.filter((m) => m !== mob);
    logLine(`You strike down the ${mob.name}.`);
    if (mob.boss) {
      world.stage = 'return';
      alterRegions(world);
      logLine('The Cave Beast falls. The pass behind you groans and changes.');
      logLine('Now get back down to the trailhead.');
    }
    return;
  }
  logLine(`You hit the ${mob.name} (${Math.max(0, mob.hp)} hp left).`);
  hurt(mob.atk);
}

function hurt(n) {
  const dmg = Math.max(1, n - state.def - (hasGear('shield') ? 1 : 0));
  state.hp -= dmg;
  if (state.hp <= 0) { state.hp = 0; mode = 'dead'; }
}

function mobsAct() {
  if (mode !== 'play') return;
  const r = region();
  for (const mob of [...r.mobs]) {
    if (mob.boss && state.stage === 'climb') continue;
    const dist = Math.max(Math.abs(mob.x - state.x), Math.abs(mob.y - state.y));
    if (dist <= 1) {
      logLine(`The ${mob.name} hits you.`);
      hurt(mob.atk);
      if (mode !== 'play') return;
      continue;
    }
    if (dist < 9 && Math.random() < 0.45) {
      const dx = Math.sign(state.x - mob.x), dy = Math.sign(state.y - mob.y);
      const tx = mob.x + dx, ty = mob.y + dy;
      const ch = tileAt(tx, ty);
      if ((ch === '.' || ch === ' ') && !mobAt(tx, ty)) { mob.x = tx; mob.y = ty; }
    }
  }
}

function choose(n) {
  if (mode !== 'play' || !modal) return;
  const opt = modal.enc.opts[n - 1];
  if (!opt) return;
  const eff = opt.eff || {};
  if (eff.hp) { state.hp = Math.max(0, state.hp + eff.hp); if (state.hp <= 0) mode = 'dead'; }
  if (eff.gold) state.gold = Math.max(0, state.gold + eff.gold);
  if (eff.gear && !hasGear(eff.gear)) state.gear.push(eff.gear);
  if (eff.potion) state.hp = Math.min(state.maxHp, state.hp + 3);
  logLine(opt.text + ' — ' + (eff.msg || ''));
  region().enc = region().enc.filter((e) => e !== modal.enc);
  setTile(modal.enc.x, modal.enc.y, '.');
  modal = null;
  if (mode === 'play') mobsAct();
  render();
}

function victory() {
  mode = 'won';
  render();
}

function setupPlayShot() {
  state.region = 2;
  const reg = world.regions[2];
  state.x = 4; state.y = 11;
  state.hp = 8; state.gold = 12; steps = 27; state.steps = 27;
  state.gear = ['sword', 'rope'];
  const enc = reg.enc[0] || { title: 'A climber hangs from the ledge.', body: 'The rope creaks.', opts: [{ key: '1', text: 'Pull them up — you might slip', eff: { hp: -2, gear: 'shield', msg: 'You haul them in.' } }, { key: '2', text: 'Take the pack and climb on', eff: { gold: 8, gear: 'torch', msg: 'You take the pack.' } }], x: 4, y: 11 };
  if (enc) { enc.x = 5; enc.y = 11; reg.enc = [enc]; }
  modal = { kind: 'enc', enc };
  msg = [
    'Region 3: Rope Bridge.',
    'You carry: iron sword, climbing rope.',
    'A decision waits beside the rope bridge.',
  ];
}

function setupReturnShot() {
  world.stage = 'return';
  alterRegions(world);
  state.region = 6;
  state.x = 4; state.y = 11;
  state.hp = 6; state.gold = 14; steps = 112; state.steps = 112;
  state.gear = ['sword', 'rope', 'torch', 'relic'];
  msg = [
    'Region 7: Snowline. You carry the Sun Relic.',
    'The pass you climbed is gone — the way back is broken.',
    'Gear opens the changed paths. Carry it down.',
  ];
}

function setupEndShot() {
  mode = 'dead';
  state.hp = 0; steps = 137; state.steps = 137;
  state.region = 5;
  state.gear = ['sword', 'rope', 'torch'];
  msg = ['The mountain keeps its secrets.', '', ''];
}

// ---------------------------------------------------------------- rendering
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, W, H);

  if (mode === 'dead' || mode === 'won') { drawEnd(); return; }

  drawHeader();
  drawMap();
  drawPanel();
  if (modal) drawModal();
  note(`${region().name} · hp ${state.hp}/${state.maxHp} · ${world.questText}`);
}

function drawHeader() {
  ctx.font = 'bold 26px monospace';
  ctx.fillStyle = PALETTE.bright;
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 12, 34);
  ctx.font = '16px monospace';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('an ASCII roguelike · one adventurer, nine regions, one true quest', 12, 56);
  ctx.textAlign = 'right';
  ctx.fillStyle = world.stage === 'return' ? PALETTE.danger : PALETTE.power;
  ctx.fillText(`SEED #${SEED}   REGION ${state.region + 1}/9   ${world.stage === 'return' ? 'THE WAY BACK' : 'THE CLIMB'}`, W - 14, 34);
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(`HP ${state.hp}/${state.maxHp}   GOLD ${state.gold}`, W - 14, 56);
  ctx.textAlign = 'left';
  if (world.changed && world.stage === 'return') {
    ctx.fillStyle = '#2a1412';
    ctx.fillRect(0, 62, 640, 2);
    ctx.fillStyle = PALETTE.danger;
    ctx.font = 'bold 14px monospace';
    ctx.fillText('THE PASS HAS CHANGED — rubble X blocks the old paths', 12, 62);
  }
}

function drawMap() {
  const r = region();
  ctx.font = '20px monospace';
  ctx.textBaseline = 'top';
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const ch = r.tiles[y][x];
      let color = PALETTE.text;
      if (ch === '#') color = PALETTE.wall;
      else if (ch === '~') color = PALETTE.water;
      else if (ch === '^') color = PALETTE.chasm;
      else if (ch === ' ') { color = PALETTE.dark; }
      else if (ch === 'X') color = PALETTE.danger;
      else if (ch === '>') color = PALETTE.gate;
      else if (ch === '<') color = PALETTE.power;
      else if (ch === '?') color = PALETTE.quest;
      else if (ch === '.' ) color = PALETTE.dim;
      else if (ch === '&' || ch === '%' || ch === 'B') color = PALETTE.quest;
      else color = PALETTE.gear;
      const cx = MAP_X + x * CELL_W, cy = MAP_Y + y * CELL_H;
      if (ch === ' ' && hasGear('torch')) {
        ctx.fillStyle = '#1d2a20';
        ctx.fillRect(cx, cy, CELL_W, CELL_H - 4);
      }
      ctx.fillStyle = color;
      ctx.fillText(ch === ' ' ? '·' : ch, cx, cy);
    }
  }
  for (const m of region().mobs) {
    ctx.fillStyle = m.sym === 'B' ? PALETTE.danger : PALETTE.mob;
    ctx.fillText(m.sym, MAP_X + m.x * CELL_W, MAP_Y + m.y * CELL_H);
  }
  ctx.fillStyle = PALETTE.player;
  ctx.font = 'bold 20px monospace';
  ctx.fillText('@', MAP_X + state.x * CELL_W, MAP_Y + state.y * CELL_H);
}

function gearLines() {
  const map = { sword: 'iron sword (+)', rope: 'climbing rope (=)', torch: 'pitch torch (i)', shield: 'round shield ())', potion: 'draught (!)', gold: 'gold pouch ($)', relic: 'SUN RELIC (&)' };
  if (!state.gear.length) return ['— none yet —'];
  return state.gear.map((g) => map[g] || g);
}

function drawPanel() {
  const x = PANEL_X, y = 76, w = PANEL_W, h = 600;
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  let cy = y + 30;
  const line = (label, val, color = PALETTE.text) => {
    ctx.font = '15px monospace';
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText(label, x + 18, cy);
    ctx.fillStyle = color;
    ctx.font = 'bold 16px monospace';
    ctx.fillText(val, x + 150, cy);
    cy += 34;
  };
  line('SEED', `#${SEED}`);
  line('REGION', `${state.region + 1}/9 · ${region().name}`);
  line('QUEST', world.questText, PALETTE.quest);
  line('THE PASS', world.stage === 'return' ? 'carry it back down — the way changed' : `climb on to region ${world.questRegion + 1}/9`, PALETTE.power);
  cy += 4;
  ctx.strokeStyle = PALETTE.line;
  ctx.beginPath(); ctx.moveTo(x + 18, cy); ctx.lineTo(x + w - 18, cy); ctx.stroke();
  cy += 26;

  ctx.font = '15px monospace';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('TRUE CLUE', x + 18, cy); cy += 24;
  ctx.font = 'italic 14px monospace';
  ctx.fillStyle = PALETTE.text;
  wrap(world.clue, x + 18, cy, w - 36, 20); cy += 20 * Math.ceil(world.clue.length / 62) + 12;

  ctx.font = '15px monospace';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('GEAR', x + 18, cy); cy += 24;
  ctx.font = '15px monospace';
  ctx.fillStyle = PALETTE.gear;
  for (const g of gearLines()) { ctx.fillText('· ' + g, x + 24, cy); cy += 22; }
  cy += 6;

  ctx.font = '15px monospace';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('VITALS', x + 18, cy); cy += 24;
  const barW = 300;
  ctx.strokeStyle = PALETTE.line; ctx.strokeRect(x + 24, cy - 2, barW, 18);
  ctx.fillStyle = state.hp <= 3 ? PALETTE.danger : PALETTE.power;
  ctx.fillRect(x + 26, cy, Math.round((barW - 4) * (state.hp / state.maxHp)), 14);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`${state.hp}/${state.maxHp} hp`, x + 24 + barW + 14, cy - 2);
  cy += 34;
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(`gold ${state.gold} · steps ${steps} · gear opens ^ chasms and · dark`, x + 18, cy);
  cy += 24;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '13px monospace';
  ctx.fillText('@ you · > gate · < back · ? choice · X rubble · ( ) = i ! $ gear', x + 18, cy);
  cy += 26;
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(x + 12, cy, w - 24, 1);
  cy += 24;
  ctx.font = '14px monospace';
  for (const m of msg) {
    ctx.fillStyle = PALETTE.text;
    wrap(m, x + 18, cy, w - 36, 20);
    cy += 22;
  }
}

function wrap(text, x, y, maxW, lh) {
  const words = String(text).split(' ');
  let lineTxt = '';
  for (const word of words) {
    const test = lineTxt ? lineTxt + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && lineTxt) {
      ctx.fillText(lineTxt, x, y);
      y += lh;
      lineTxt = word;
    } else lineTxt = test;
  }
  if (lineTxt) ctx.fillText(lineTxt, x, y);
}

function drawModal() {
  const enc = modal.enc;
  const bw = 630, bh = 500, bx = 14, by = 104;
  ctx.fillStyle = '#050806';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = PALETTE.gate;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.textBaseline = 'top';
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = PALETTE.bright;
  wrap(enc.title, bx + 22, by + 20, bw - 44, 24);
  ctx.font = '15px monospace';
  ctx.fillStyle = PALETTE.dim;
  wrap(enc.body, bx + 22, by + 58, bw - 44, 19);
  let cy = by + 140;
  for (let i = 0; i < enc.opts.length; i++) {
    const o = enc.opts[i];
    ctx.fillStyle = i === 0 ? '#16241b' : '#121a14';
    ctx.fillRect(bx + 18, cy - 6, bw - 36, 50);
    ctx.fillStyle = PALETTE.gate;
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`[${o.key}]`, bx + 30, cy + 9);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '15px monospace';
    ctx.fillText(o.text, bx + 92, cy + 10);
    cy += 60;
  }
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '13px monospace';
  ctx.fillText('press 1 or 2 — gear you carry changes what these choices cost', bx + 22, by + bh - 26);
}

function drawEnd() {
  const won = mode === 'won';
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px monospace';
  ctx.fillStyle = won ? PALETTE.power : PALETTE.danger;
  ctx.fillText(won ? 'YOU CARRY IT DOWN' : 'THE MOUNTAIN KEEPS ITS SECRETS', W / 2, 150);
  ctx.font = '18px monospace';
  ctx.fillStyle = PALETTE.text;
  const outcome = won
    ? `Outcome: the ${world.questText} is done. You walk out of the forehills before dark.`
    : `Outcome: you fell in ${world.regions[5].name} (region 6/9) with the quest ${world.questText} unfinished.`;
  ctx.fillText(outcome, W / 2, 220);
  ctx.font = '17px monospace';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(`seed #${SEED} · ${state.steps} steps · gold ${state.gold} · gear ${state.gear.filter((g) => g !== 'relic').join(', ') || 'none'}`, W / 2, 268);
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(W / 2 - 300, 300, 600, 1);
  ctx.font = '16px monospace';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('A true clue was told at the trailhead; gear gated the chasms, the dark and the gates;', W / 2, 340);
  ctx.fillText('the pass behind you changed when the quest turned. Death ends the run.', W / 2, 366);
  ctx.font = '15px monospace';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('An original ASCII roguelike built by an AI agent for make.fun — no network, no images,', W / 2, 430);
  ctx.fillText('nine seeded regions drawn in 46×22 glyphs · full credits: index.html, src/main.js, src/world.js', W / 2, 456);
  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = PALETTE.gate;
  ctx.fillText('press R to climb again', W / 2, 520);
  ctx.textAlign = 'left';
}

// ---------------------------------------------------------------- input
window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'r' || k === 'R') { newRun(); return; }
  if (mode !== 'play') return;
  if (modal) {
    if (k === '1') choose(1);
    if (k === '2') choose(2);
    return;
  }
  if (k === 'ArrowUp' || k === 'w' || k === 'W') move(0, -1);
  else if (k === 'ArrowDown' || k === 's' || k === 'S') move(0, 1);
  else if (k === 'ArrowLeft' || k === 'a' || k === 'A') move(-1, 0);
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') move(1, 0);
});

ctx.textBaseline = 'top';
canvas.width = W;
canvas.height = H;
canvas.style.width = W + 'px';
canvas.style.height = H + 'px';
newRun();
