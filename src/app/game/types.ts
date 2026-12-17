export interface InputState {
  throttle: boolean;
  brake: boolean;
  leanBack: boolean;
  leanFwd: boolean;
}

export const emptyInput = (): InputState => ({ throttle: false, brake: false, leanBack: false, leanFwd: false });

export type Weather = 'none' | 'snow' | 'rain' | 'embers' | 'dust' | 'leaves' | 'stars';
export type DecorKind = 'trees' | 'farm' | 'cactus' | 'rocks' | 'pines' | 'snowpines' | 'reeds' | 'buildings' | 'deadtrees' | 'craters' | 'palms' | 'crystals';
export type HazardKind = 'water' | 'lava' | 'acid' | 'void';

export interface Theme {
  skyTop: string;
  skyBottom: string;
  sunColor: string;
  sunX: number;
  sunY: number;
  sunR: number;
  far: string;
  mid: string;
  groundTop: string;
  groundA: string;
  groundB: string;
  groundC: string;
  dust: string;
  decor: DecorKind;
  weather: Weather;
  hazard: HazardKind;
  night: boolean;
}

export type FeatureKind =
  | 'hills'
  | 'bumps'
  | 'whoops'
  | 'bigHill'
  | 'ramp'
  | 'gap'
  | 'stepDown'
  | 'climb'
  | 'descent'
  | 'stairs';

export interface LevelDef {
  id: number;
  name: string;
  tagline: string;
  theme: Theme;
  length: number;
  seed: number;
  gravity: number;
  grip: number;
  difficulty: number;
  features: Partial<Record<FeatureKind, number>>;
  checkpoints: number;
  parTime: number;
  fuelSpacing: number;
}

export interface Upgrades {
  engine: number;
  tires: number;
  suspension: number;
  fuel: number;
}

export type UpgradeKey = keyof Upgrades;

export interface BikeStats {
  accel: number;
  maxSpeed: number;
  grip: number;
  suspK: number;
  suspC: number;
  fuelCapacity: number;
  leanPower: number;
}

export interface HudState {
  time: number;
  speed: number;
  fuel: number;
  coins: number;
  progress: number;
  score: number;
}

export interface RunResult {
  levelId: number;
  time: number;
  coins: number;
  flips: number;
  trickPoints: number;
  crashes: number;
  stars: number;
  score: number;
  coinsEarned: number;
  newBest: boolean;
  firstClear: boolean;
}
