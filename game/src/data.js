// Brasswind Tactics — static data: warden classes, storm-raider types,
// terrain rules and the two dock maps. Pure data, no logic lives here.

export const BOARD_W = 10;
export const BOARD_H = 8;

// Terrain glyphs used by the map strings below.
//   .  dock planks        C  cargo crates (blocked, cover for neighbours)
//   H  crane platform     V  updraft vent (shoves you east)
//   S  sail shade (cover) B  rope bridge over the clouds
//   G  open sky gap (impassable — knock raiders toward it)
export const TERRAIN = {
  '.': { name: 'Dock planks', passable: true, cover: 0, blurb: 'Open decking. No bonus.' },
  C: { name: 'Cargo crates', passable: false, cover: 0, blurb: 'Blocked. Stand beside crates for cover vs shots.' },
  H: { name: 'Crane platform', passable: true, cover: 0, blurb: 'High ground: +1 range, +10% to hit.' },
  V: { name: 'Updraft vent', passable: true, cover: 0, blurb: 'End a move here and the updraft shoves you east.' },
  S: { name: 'Sail shade', passable: true, cover: 25, blurb: 'Cover: shots against you lose 25% to hit.' },
  B: { name: 'Rope bridge', passable: true, cover: 0, blurb: 'Narrow bridge over the cloud sea.' },
  G: { name: 'Open sky', passable: false, cover: 0, blurb: 'A gap in the dock. Nobody can stand here.' },
};

// The five Brasswind wardens. dmg is [min, max]; range is [min, max] in tiles
// (Manhattan). Every class carries one signature ability on a cooldown.
export const WARDENS = [
  {
    id: 'harpooner', name: 'Mira', title: 'Harpooner', glyph: 'H', color: '#2e7fb8', trim: '#bfe6ff',
    hp: 22, move: 4, range: [2, 4], dmg: [6, 9], hit: 78, speed: 7,
    weapon: 'Brass harpoon',
    ability: { id: 'reel', name: 'Reel In', cd: 3, range: [2, 5], blurb: 'Harpoon a raider: 4 dmg and drag them 2 tiles toward Mira.' },
    bio: 'Fishes raiders off gangplanks for a living.',
  },
  {
    id: 'shieldbearer', name: 'Bram', title: 'Shieldbearer', glyph: 'B', color: '#b8862e', trim: '#ffe9b0',
    hp: 34, move: 3, range: [1, 1], dmg: [7, 10], hit: 88, speed: 4,
    weapon: 'Dock-door shield',
    ability: { id: 'bulwark', name: 'Bulwark', cd: 3, range: [0, 0], blurb: 'Brace: +8 shield, taunt raiders, adjacent allies gain +4 shield.' },
    bio: 'Once held a gangplank alone for an hour. Twice, actually.',
  },
  {
    id: 'gustmage', name: 'Sef', title: 'Gust-Mage', glyph: 'G', color: '#7a4fb0', trim: '#e3ccff',
    hp: 18, move: 4, range: [1, 3], dmg: [5, 8], hit: 80, speed: 8,
    weapon: 'Bottled squall',
    ability: { id: 'cyclone', name: 'Cyclone', cd: 3, range: [1, 3], blurb: 'Blast a raider 2 tiles back. Slamming cargo or sky hurts extra.' },
    bio: 'Keeps a storm in a jar. The jar has opinions.',
  },
  {
    id: 'tinker', name: 'Pip', title: 'Tinker-Medic', glyph: 'P', color: '#3f9e63', trim: '#c9f5d6',
    hp: 20, move: 5, range: [1, 2], dmg: [4, 6], hit: 82, speed: 9,
    weapon: 'Rivet pistol',
    ability: { id: 'patch', name: 'Patch Up', cd: 2, range: [0, 3], blurb: 'Heal an ally (or Pip) for 9 HP and clear their cooldowns by 1.' },
    bio: 'Can fix a winch, a wing, or a warden. In that order.',
  },
  {
    id: 'duelist', name: 'Vale', title: 'Sky Duelist', glyph: 'V', color: '#c04a5e', trim: '#ffd3da',
    hp: 24, move: 5, range: [1, 1], dmg: [8, 11], hit: 90, speed: 10,
    weapon: 'Twin cutlasses',
    ability: { id: 'flourish', name: 'Flourish', cd: 2, range: [1, 1], blurb: 'Strike for +4 dmg; +6 more if an ally stands beside the target.' },
    bio: 'Duels at altitude. Losers get a long time to think.',
  },
];

// Storm-raider boarding parties. ai: 'melee' | 'ranged' | 'brute' | 'sapper' | 'captain'
export const RAIDERS = {
  raider: {
    id: 'raider', name: 'Raider', title: 'Boarding Raider', glyph: 'r', color: '#5a4a42', trim: '#d8c8b8',
    hp: 16, move: 4, range: [1, 1], dmg: [5, 8], hit: 80, speed: 6, ai: 'melee', weapon: 'Boarding axe',
  },
  crossbow: {
    id: 'crossbow', name: 'Skyshot', title: 'Crossbow Raider', glyph: 'x', color: '#4a5a68', trim: '#cfe0ea',
    hp: 13, move: 3, range: [2, 4], dmg: [5, 7], hit: 74, speed: 5, ai: 'ranged', weapon: 'Winch crossbow',
  },
  brute: {
    id: 'brute', name: 'Brute', title: 'Hull Brute', glyph: 'u', color: '#6e3b2e', trim: '#f0c9a8',
    hp: 30, move: 3, range: [1, 1], dmg: [8, 12], hit: 76, speed: 3, ai: 'brute', weapon: 'Anchor maul',
  },
  sapper: {
    id: 'sapper', name: 'Sapper', title: 'Powder Sapper', glyph: 's', color: '#8a6a1e', trim: '#ffe9a8',
    hp: 14, move: 4, range: [2, 3], dmg: [4, 6], hit: 72, speed: 7, ai: 'sapper', weapon: 'Powder pot (splash)',
  },
  captain: {
    id: 'captain', name: 'Captain Rook', title: 'Storm Captain', glyph: 'R', color: '#2e2a4a', trim: '#ffd97a',
    hp: 34, move: 4, range: [1, 2], dmg: [7, 10], hit: 84, speed: 8, ai: 'captain', weapon: 'Storm sabre',
  },
};

// Two maps. Each is a fight that ends: clear the boarding party to advance.
// wardens/raiders list [classId, x, y] spawn tiles.
export const MAPS = [
  {
    name: 'Dawn Mooring',
    objective: 'Drive the boarding party off the Dawn Mooring dock!',
    rows: [
      '..C....C..',
      '.S..HH....',
      '....CC....',
      '..V....S..',
      'GG.BB..C..',
      '....C..V..',
      '.S....HH..',
      '..C....C..',
    ],
    wardens: [
      ['harpooner', 1, 3], ['shieldbearer', 2, 4], ['gustmage', 1, 5],
      ['tinker', 0, 3], ['duelist', 2, 2],
    ],
    raiders: [
      ['raider', 8, 2], ['raider', 8, 5], ['crossbow', 9, 1],
      ['crossbow', 9, 6], ['brute', 7, 4], ['sapper', 8, 3],
    ],
  },
  {
    name: "Rook's Revenge",
    objective: 'Captain Rook boards in person — break the second wave!',
    rows: [
      '.C..GG..C.',
      '....BB....',
      '.S..CC..S.',
      '..H....H..',
      '..V.CC.V..',
      '....BB....',
      '.C..GG..C.',
      '..S....S..',
    ],
    wardens: [
      ['harpooner', 1, 3], ['shieldbearer', 3, 4], ['gustmage', 1, 5],
      ['tinker', 0, 3], ['duelist', 2, 2],
    ],
    raiders: [
      ['captain', 8, 3], ['raider', 7, 2], ['raider', 7, 5],
      ['crossbow', 9, 1], ['crossbow', 9, 6], ['brute', 8, 4], ['sapper', 8, 5],
    ],
  },
];

export const FLAVOR = {
  miss: ['the shot whistles into the clouds', 'a gust takes it wide', 'it clangs off the rigging', 'the dock sways — clean miss'],
  hit: ['a solid hit', 'right on the mark', 'that one stung', 'the deck rings with it'],
  ko: ['goes over the rail!', 'is down and out!', 'crumples onto the planks!'],
};
