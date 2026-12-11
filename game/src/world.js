// World generation for "When the Mountain Calls": a seeded pass of nine regions,
// one quest, gear that gates danger, and a pass that changes on the way back.

export const MAP_W = 46;
export const MAP_H = 22;

const REGION_NAMES = [
  'Forehills', 'Pine Saddle', 'Rope Bridge', 'Echo Shelf', 'Wind Tunnels',
  'The Old Shrine', 'Snowline', 'The Narrows', 'Summit Shoulder',
];

const GEAR = {
  sword: { sym: '(', name: 'iron sword', desc: 'attack +1' },
  rope: { sym: '=', name: 'climbing rope', desc: 'cross chasms ^' },
  torch: { sym: 'i', name: 'pitch torch', desc: 'see the dark' },
  shield: { sym: ')', name: 'round shield', desc: 'damage -1' },
  potion: { sym: '!', name: 'healing draught', desc: 'heal 3 hp' },
  gold: { sym: '$', name: 'gold pouch', desc: '+8 gold' },
};

const REGION_GEAR = ['sword', 'rope', 'torch', 'shield', 'potion', 'sword', 'gold', 'shield', 'potion'];

const MOBS = {
  r: { name: 'rock rat', hp: 1, atk: 1 },
  g: { name: 'goblin', hp: 1, atk: 1 },
  b: { name: 'cave bat', hp: 1, atk: 1 },
  o: { name: 'mountain orc', hp: 2, atk: 2 },
  w: { name: 'wight', hp: 2, atk: 2 },
};

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const at = (rng, arr) => arr[Math.floor(rng() * arr.length)];

function floorAt(tiles, x, y) {
  return tiles[y] && tiles[y][x] === '.';
}

function pickFloor(rng, tiles, avoid, region) {
  for (let i = 0; i < 600; i++) {
    const x = 2 + Math.floor(rng() * (MAP_W - 4));
    const y = 2 + Math.floor(rng() * (MAP_H - 4));
    if (!floorAt(tiles, x, y)) continue;
    if (avoid.some((p) => Math.abs(p.x - x) < 3 && Math.abs(p.y - y) < 3)) continue;
    return { x, y };
  }
  return { x: 8, y: 8 };
}

function rows() {
  const tiles = [];
  for (let y = 0; y < MAP_H; y++) {
    let row = '';
    for (let x = 0; x < MAP_W; x++) {
      row += x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1 ? '#' : '.';
    }
    tiles.push(row);
  }
  return tiles;
}

const set = (tiles, x, y, ch) => {
  const r = tiles[y];
  tiles[y] = r.slice(0, x) + ch + r.slice(x + 1);
};

export function buildWorld(seed) {
  const rng = mulberry32(seed >>> 0);
  const questRoll = rng();
  const qtype = questRoll < 0.34 ? 'relic' : questRoll < 0.67 ? 'curse' : 'beast';
  const regions = [];
  const questRegion = qtype === 'relic' ? 6 : qtype === 'curse' ? 4 : 7;

  for (let i = 0; i < 9; i++) {
    regions.push(makeRegion(rng, i, qtype, questRegion));
  }

  const clue =
    qtype === 'relic'
      ? 'True clue: the Sun Relic rests in Snowline (region 7), on the shelf past the chasm.'
      : qtype === 'curse'
        ? 'True clue: the Grey Totem stands in Wind Tunnels (region 5), where the draft is coldest.'
        : 'True clue: the Beast dens in The Narrows (region 8), beyond the dark gallery.';

  const questText =
    qtype === 'relic' ? 'recover the Sun Relic' : qtype === 'curse' ? 'break the Grey Curse' : 'drive out the Cave Beast';

  return { seed, qtype, questText, clue, questRegion, regions, regionNames: REGION_NAMES, stage: 'climb', changed: false };
}

function makeRegion(rng, i, qtype, questRegion) {
  const tiles = rows();
  const featureDensity = i >= 4 ? 0.16 : 0.1;

  for (let k = 0; k < 170; k++) {
    const x = 2 + Math.floor(rng() * (MAP_W - 4));
    const y = 2 + Math.floor(rng() * (MAP_H - 4));
    const r = rng();
    if (r < featureDensity * 0.45) set(tiles, x, y, '#');
    else if (r < featureDensity * 0.65) set(tiles, x, y, '~');
    else if (r < featureDensity * 0.85 && i >= 2) set(tiles, x, y, '^');
    else if (r < featureDensity && i >= 4) set(tiles, x, y, ' ');
  }

  // keep a clear pocket around the region entrance
  for (let y = 9; y <= 13; y++) for (let x = 3; x <= 7; x++) if (rng() < 0.9) set(tiles, x, y, '.');

  const back = { x: 2, y: 11 + (rng() < 0.5 ? -1 : 1) };
  set(tiles, back.x, back.y, '<');
  const gatePocket = [];
  for (let y = 3; y < MAP_H - 3; y++) for (let x = MAP_W - 8; x < MAP_W - 2; x++) if (floorAt(tiles, x, y)) gatePocket.push({ x, y });
  const gate = gatePocket.length ? gatePocket[Math.floor(rng() * gatePocket.length)] : { x: MAP_W - 4, y: 11 };
  set(tiles, gate.x, gate.y, '>');

  const avoid = [back, gate];
  const items = [];
  const enc = [];
  const mobs = [];

  const gearKey = REGION_GEAR[i];
  const gear = GEAR[gearKey];
  const gp = pickFloor(rng, tiles, avoid, i);
  set(tiles, gp.x, gp.y, gear.sym);
  items.push({ x: gp.x, y: gp.y, type: gearKey, ...gear });
  avoid.push(gp);

  if (qtype === 'relic' && i === questRegion) {
    const p = pickFloor(rng, tiles, avoid, i);
    set(tiles, p.x, p.y, '&');
    items.push({ x: p.x, y: p.y, type: 'relic', sym: '&', name: 'Sun Relic' });
    avoid.push(p);
  }
  if (qtype === 'curse' && i === questRegion) {
    const p = pickFloor(rng, tiles, avoid, i);
    set(tiles, p.x, p.y, '%');
    items.push({ x: p.x, y: p.y, type: 'totem', sym: '%', name: 'Grey Totem' });
    avoid.push(p);
  }
  if (qtype === 'beast' && i === questRegion) {
    const p = pickFloor(rng, tiles, avoid, i);
    mobs.push({ x: p.x, y: p.y, sym: 'B', name: 'Cave Beast', hp: 4, atk: 2, boss: true });
    avoid.push(p);
  }

  const mobCount = 1 + Math.floor(rng() * 2) + (i > 4 ? 1 : 0);
  const mobSym = i < 3 ? at(rng, ['r', 'g', 'b']) : at(rng, ['g', 'b', 'o', 'w']);
  for (let m = 0; m < mobCount; m++) {
    const p = pickFloor(rng, tiles, avoid, i);
    const def = MOBS[mobSym];
    mobs.push({ x: p.x, y: p.y, sym: mobSym, name: def.name, hp: def.hp, atk: def.atk });
    avoid.push(p);
  }

  const encCount = i === 0 ? 0 : 1 + (rng() < 0.4 ? 1 : 0);
  for (let e = 0; e < encCount; e++) {
    const p = pickFloor(rng, tiles, avoid, i);
    set(tiles, p.x, p.y, '?');
    enc.push(makeEncounter(rng, p, i));
    avoid.push(p);
  }

  return { idx: i, name: REGION_NAMES[i], tiles, items, mobs, enc, back, gate };
}

function makeEncounter(rng, pos, region) {
  const table = [
    {
      title: 'A climber hangs from the ledge.',
      body: 'The rope creaks. Their pack is wedged where you cannot reach it without a hand free.',
      opts: [
        { key: '1', text: 'Pull them up — you might slip', eff: { hp: -2, gear: 'shield', msg: 'You haul them in. They leave you a round shield.' } },
        { key: '2', text: 'Take the pack and climb on', eff: { gold: 8, gear: 'torch', msg: 'You take the pack. It holds a torch and coins.' } },
      ],
    },
    {
      title: 'A draft whispers from a crack in the rock.',
      body: 'Something glints inside. It is too narrow for a hand — but a blade could wedge it wider.',
      opts: [
        { key: '1', text: 'Wedge the crack open with your blade', eff: { hp: -1, potion: 1, msg: 'The crack gives. You cut your wrist and find a draught.' } },
        { key: '2', text: 'Leave it — the mountain is listening', eff: { gold: 3, msg: 'You move on. Three coins glitter where you stood.' } },
      ],
    },
    {
      title: 'An old prospector sits by a dead fire.',
      body: '"The pass changes behind you," he says. "Buy the truth, or buy my rope."',
      opts: [
        { key: '1', text: 'Trade 6 gold for his rope', eff: { gold: -6, gear: 'rope', msg: 'He hands you a coiled rope, worn but true.' } },
        { key: '2', text: 'Ask about the quest instead', eff: { gold: 2, hint: true, msg: 'He draws a line in the ash: the relic lies high, past the chasm.' } },
      ],
    },
    {
      title: 'A shrine bell, cracked and silent.',
      body: 'A cold coin rests on the altar. The bell will not ring again unless it is fed.',
      opts: [
        { key: '1', text: 'Ring the bell with the coin', eff: { gear: 'potion', hp: 1, msg: 'The bell hums. Warmth spreads through your ribs: +1 hp and a draught.' } },
        { key: '2', text: 'Pocket the coin', eff: { gold: 5, msg: 'You take the coin. The mountain does not comment.' } },
      ],
    },
  ];
  const pick = table[Math.floor(rng() * table.length)];
  return { ...pick, x: pos.x, y: pos.y, region };
}

export function alterRegions(world) {
  world.changed = true;
  const rng = mulberry32((world.seed * 7919 + 13) >>> 0);
  for (const r of world.regions) {
    for (let k = 0; k < 55; k++) {
      const x = 2 + Math.floor(rng() * (MAP_W - 4));
      const y = 2 + Math.floor(rng() * (MAP_H - 4));
      const ch = r.tiles[y][x];
      if (ch === '.' || ch === '~' || ch === '^' || ch === ' ') {
        if (rng() < 0.55) r.tiles[y] = r.tiles[y].slice(0, x) + 'X' + r.tiles[y].slice(x + 1);
      }
    }
    const extra = 2;
    for (let m = 0; m < extra; m++) {
      const p = pickFloor(rng, r.tiles, [], r.idx);
      if (p) r.mobs.push({ x: p.x, y: p.y, sym: 'w', name: 'pass wight', hp: 2, atk: 2 });
    }
  }
}
