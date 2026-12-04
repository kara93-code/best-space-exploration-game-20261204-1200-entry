// Kitewake Salvage — campaign tuning and world constants.
// One job: every number the game balances on lives here, so a balance
// change never touches physics, rendering or HUD code.

export const CAMPAIGN = {
  title: 'KITEWAKE SALVAGE',
  titleLine: '6 SITES · 1 CARRIER · 720 ALLOY · 6 ORIGINS',
  targetAlloy: 720,
  siteCount: 6,
  missionSeconds: 300,
  fuelMax: 100,
  fuelThrustDrain: 1.1,
  fuelTowDrain: 0.6,
  fuelRefuelRate: 7,
  refuelRadius: 70,
  carrierRadius: 46,
  dockRadius: 42,
  towRange: 150,
  tetherLength: 30,
  tetherMaxStretch: 52,
  scanRadius: 320,
  scanCooldown: 6,
};

// Six named wreck sites. Each site owns one marked module; logging its
// origin unlocks the next site. Angles are degrees around the carrier.
export const SITES = [
  { name: 'HELIX FOUNDRY', origin: 'Foundry Hull', base: 48, angle: -160, radius: 210, tint: 0xffb347 },
  { name: 'ORPHEUS ARRAY', origin: 'Array Dish', base: 52, angle: -110, radius: 310, tint: 0x7fd4ff },
  { name: 'VESTA DOCK', origin: 'Dock Crane', base: 44, angle: -55, radius: 265, tint: 0xff8fa3 },
  { name: 'KITEWAKE RELIC', origin: 'Relic Core', base: 60, angle: -8, radius: 390, tint: 0xc9a7ff },
  { name: 'HALCYON SPINE', origin: 'Spine Girder', base: 56, angle: 52, radius: 340, tint: 0x9dff8a },
  { name: 'NADIR VAULT', origin: 'Vault Cell', base: 64, angle: 122, radius: 480, tint: 0xffd166 },
];

export const SHIP = {
  thrustAccel: 62,
  towAccelFactor: 0.62,
  drag: 0.35,
  turnRate: 2.6,
  maxSpeed: 95,
  length: 15,
};

export const WORLD = {
  seed: 1,
  debrisCount: 150,
  fieldRadius: 620,
  moonPosition: [-680, 130, -780],
  moonRadius: 150,
  starCount: 1600,
  carrierPosition: [0, 0, 0],
};

// Delivery scoring: module value x tension bonus x origin bonus.
// Tension bonus grows with tether tension at the moment of delivery;
// a first-time origin pays 1.4x, a repeat 1.0x; a slingshot release
// that coasts into the net pays an extra 1.5x.
export function deliveryFactors(base, tension, firstOrigin, slingshot) {
  const tensionBonus = 1 + tension * 0.8;
  const originBonus = firstOrigin ? 1.4 : 1.0;
  const slingBonus = slingshot ? 1.5 : 1.0;
  const total = Math.round(base * tensionBonus * originBonus * slingBonus);
  return { base, tensionBonus, originBonus, slingBonus, total };
}
