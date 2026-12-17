import { LevelDef, Theme } from './types';

const THEMES = {
  meadow: {
    skyTop: '#4fa3e8', skyBottom: '#bfe6ff', sunColor: '#fff6c2', sunX: 0.78, sunY: 0.18, sunR: 46,
    far: '#8fbfd9', mid: '#6fae6a', groundTop: '#5cc04a', groundA: '#7a5232', groundB: '#5e3e25', groundC: '#4a301c',
    dust: '#b89772', decor: 'trees', weather: 'none', hazard: 'water', night: false,
  },
  farm: {
    skyTop: '#f09a5a', skyBottom: '#ffe2b0', sunColor: '#fff0c8', sunX: 0.25, sunY: 0.3, sunR: 60,
    far: '#d7a57a', mid: '#b9a24f', groundTop: '#9ccc3c', groundA: '#8a5a32', groundB: '#704626', groundC: '#57351b',
    dust: '#c7a175', decor: 'farm', weather: 'leaves', hazard: 'water', night: false,
  },
  desert: {
    skyTop: '#2f8fd6', skyBottom: '#ffe4a8', sunColor: '#fffbe0', sunX: 0.7, sunY: 0.14, sunR: 54,
    far: '#e0b27a', mid: '#d49a55', groundTop: '#f2c57c', groundA: '#d99a55', groundB: '#c07f3e', groundC: '#a3652d',
    dust: '#e8c48f', decor: 'cactus', weather: 'dust', hazard: 'void', night: false,
  },
  canyon: {
    skyTop: '#5a7fc0', skyBottom: '#f6c79a', sunColor: '#ffe6b8', sunX: 0.3, sunY: 0.22, sunR: 50,
    far: '#b5654a', mid: '#9c4a34', groundTop: '#d9784a', groundA: '#a8492e', groundB: '#8a3a25', groundC: '#6c2c1c',
    dust: '#d18a66', decor: 'rocks', weather: 'none', hazard: 'water', night: false,
  },
  forest: {
    skyTop: '#3f7fa8', skyBottom: '#cfe9df', sunColor: '#fff6d8', sunX: 0.62, sunY: 0.16, sunR: 40,
    far: '#5d8f86', mid: '#2f6b4e', groundTop: '#3e9b3a', groundA: '#5a3d26', groundB: '#46301e', groundC: '#352416',
    dust: '#8b6c4c', decor: 'pines', weather: 'leaves', hazard: 'water', night: false,
  },
  snow: {
    skyTop: '#6d9bd1', skyBottom: '#e8f3ff', sunColor: '#ffffff', sunX: 0.82, sunY: 0.2, sunR: 36,
    far: '#c3d6ec', mid: '#9fb9d6', groundTop: '#ffffff', groundA: '#b9cde3', groundB: '#93abc6', groundC: '#7189a6',
    dust: '#ffffff', decor: 'snowpines', weather: 'snow', hazard: 'water', night: false,
  },
  swamp: {
    skyTop: '#3d5a4a', skyBottom: '#b7c9a0', sunColor: '#e9f0c8', sunX: 0.4, sunY: 0.25, sunR: 44,
    far: '#6f8a6a', mid: '#4b6a48', groundTop: '#6b8f2e', groundA: '#4c4127', groundB: '#3c331f', groundC: '#2d2616',
    dust: '#7d7552', decor: 'reeds', weather: 'rain', hazard: 'acid', night: false,
  },
  city: {
    skyTop: '#0b1030', skyBottom: '#3b2a6b', sunColor: '#f4f1ff', sunX: 0.8, sunY: 0.16, sunR: 30,
    far: '#241d4d', mid: '#18143a', groundTop: '#ff3fb3', groundA: '#2b2b3a', groundB: '#22222f', groundC: '#1a1a24',
    dust: '#8a7cc8', decor: 'buildings', weather: 'stars', hazard: 'void', night: true,
  },
  coast: {
    skyTop: '#2c3e57', skyBottom: '#8fa3b5', sunColor: '#dfe8f0', sunX: 0.2, sunY: 0.2, sunR: 38,
    far: '#566d82', mid: '#3e566b', groundTop: '#c9b98a', groundA: '#7d6e55', groundB: '#665a45', groundC: '#4f4535',
    dust: '#cdbf98', decor: 'palms', weather: 'rain', hazard: 'water', night: false,
  },
  volcano: {
    skyTop: '#1a0a0a', skyBottom: '#7a2412', sunColor: '#ff8a3a', sunX: 0.75, sunY: 0.3, sunR: 70,
    far: '#3a1712', mid: '#2a100c', groundTop: '#ff6a1f', groundA: '#3a2620', groundB: '#2c1d18', groundC: '#1f1411',
    dust: '#5a4038', decor: 'deadtrees', weather: 'embers', hazard: 'lava', night: true,
  },
  moon: {
    skyTop: '#000006', skyBottom: '#141a33', sunColor: '#7ab8ff', sunX: 0.8, sunY: 0.2, sunR: 56,
    far: '#2a2e3c', mid: '#3a3f4f', groundTop: '#d6d8e0', groundA: '#8b8e99', groundB: '#73767f', groundC: '#5c5f67',
    dust: '#c9ccd6', decor: 'craters', weather: 'stars', hazard: 'void', night: false,
  },
  crystal: {
    skyTop: '#150a2e', skyBottom: '#5d2a7a', sunColor: '#ff9be6', sunX: 0.5, sunY: 0.18, sunR: 40,
    far: '#3a1f5c', mid: '#2a1446', groundTop: '#5ef0ff', groundA: '#3b2b5a', groundB: '#2e2148', groundC: '#221838',
    dust: '#a88bd6', decor: 'crystals', weather: 'stars', hazard: 'acid', night: true,
  },
} satisfies Record<string, Theme>;

export const LEVELS: LevelDef[] = [
  {
    id: 1, name: 'Green Meadows', tagline: 'Learn the ropes on gentle hills.', theme: THEMES.meadow,
    length: 9000, seed: 1101, gravity: 1500, grip: 1, difficulty: 0.05,
    features: { hills: 4, bumps: 2, ramp: 1 }, checkpoints: 1, parTime: 0, fuelSpacing: 3000,
  },
  {
    id: 2, name: 'Sunset Farm', tagline: 'Rolling fields and haybale bumps.', theme: THEMES.farm,
    length: 11250, seed: 2207, gravity: 1500, grip: 1, difficulty: 0.15,
    features: { hills: 3, bumps: 3, whoops: 1, ramp: 2, stepDown: 1 }, checkpoints: 2, parTime: 0, fuelSpacing: 3000,
  },
  {
    id: 3, name: 'Dune Raider', tagline: 'Big dunes. Bigger air.', theme: THEMES.desert,
    length: 12750, seed: 3319, gravity: 1500, grip: 0.92, difficulty: 0.25,
    features: { bigHill: 3, hills: 2, ramp: 3, descent: 1 }, checkpoints: 2, parTime: 0, fuelSpacing: 3200,
  },
  {
    id: 4, name: 'Red Canyon', tagline: 'Mind the gaps over the river.', theme: THEMES.canyon,
    length: 13500, seed: 4423, gravity: 1500, grip: 1, difficulty: 0.32,
    features: { gap: 3, hills: 2, ramp: 2, stepDown: 1, stairs: 1 }, checkpoints: 3, parTime: 0, fuelSpacing: 3200,
  },
  {
    id: 5, name: 'Pine Ridge', tagline: 'Steep forest climbs and drops.', theme: THEMES.forest,
    length: 14250, seed: 5531, gravity: 1500, grip: 1, difficulty: 0.4,
    features: { climb: 3, descent: 2, bigHill: 2, bumps: 2, ramp: 1 }, checkpoints: 3, parTime: 0, fuelSpacing: 3000,
  },
  {
    id: 6, name: 'Frozen Peaks', tagline: 'Ice is slippery. Feather the throttle.', theme: THEMES.snow,
    length: 15000, seed: 6637, gravity: 1500, grip: 0.62, difficulty: 0.45,
    features: { hills: 3, bigHill: 2, ramp: 2, gap: 1, stairs: 1 }, checkpoints: 3, parTime: 0, fuelSpacing: 3000,
  },
  {
    id: 7, name: 'Toxic Bayou', tagline: 'Acid pools. Do not fall in.', theme: THEMES.swamp,
    length: 15750, seed: 7741, gravity: 1500, grip: 0.9, difficulty: 0.5,
    features: { gap: 4, whoops: 2, bumps: 2, hills: 1 }, checkpoints: 4, parTime: 0, fuelSpacing: 2800,
  },
  {
    id: 8, name: 'Neon Nights', tagline: 'Rooftop jumps under city lights.', theme: THEMES.city,
    length: 16500, seed: 8849, gravity: 1500, grip: 1.05, difficulty: 0.58,
    features: { ramp: 3, gap: 3, stepDown: 2, stairs: 2, hills: 1 }, checkpoints: 4, parTime: 0, fuelSpacing: 3000,
  },
  {
    id: 9, name: 'Storm Coast', tagline: 'Wet sand, wild wind, crashing waves.', theme: THEMES.coast,
    length: 17250, seed: 9953, gravity: 1500, grip: 0.8, difficulty: 0.64,
    features: { whoops: 3, gap: 2, bigHill: 2, ramp: 2, climb: 1 }, checkpoints: 4, parTime: 0, fuelSpacing: 2800,
  },
  {
    id: 10, name: 'Moon Base', tagline: 'Low gravity. Go for the triple flip.', theme: THEMES.moon,
    length: 18750, seed: 10061, gravity: 620, grip: 0.85, difficulty: 0.7,
    features: { ramp: 4, gap: 3, bigHill: 2, hills: 2 }, checkpoints: 4, parTime: 0, fuelSpacing: 3200,
  },
  {
    id: 11, name: 'Crystal Caverns', tagline: 'Glowing shards and acid falls.', theme: THEMES.crystal,
    length: 19500, seed: 11173, gravity: 1500, grip: 1, difficulty: 0.8,
    features: { gap: 3, climb: 2, descent: 2, stairs: 2, whoops: 2, ramp: 1 }, checkpoints: 5, parTime: 0, fuelSpacing: 2800,
  },
  {
    id: 12, name: 'Inferno Finale', tagline: 'Everything you learned. Over lava.', theme: THEMES.volcano,
    length: 21750, seed: 12289, gravity: 1500, grip: 0.95, difficulty: 0.92,
    features: { gap: 4, climb: 2, bigHill: 2, whoops: 2, ramp: 2, stairs: 1, stepDown: 1 }, checkpoints: 5, parTime: 0, fuelSpacing: 2800,
  },
];

/** Par times (seconds) for 3 stars, tuned from playtests of each course. */
const PAR_TIMES: Record<number, number> = {
  1: 16, 2: 21, 3: 24, 4: 29, 5: 27, 6: 33, 7: 39, 8: 37, 9: 36, 10: 36, 11: 41, 12: 48,
};

export function parTime(level: LevelDef): number {
  return PAR_TIMES[level.id] ?? level.parTime;
}

export function starsFor(level: LevelDef, time: number): number {
  const par = parTime(level);
  if (time <= par) return 3;
  if (time <= par * 1.35) return 2;
  return 1;
}
