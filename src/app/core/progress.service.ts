import { Injectable, computed, signal } from '@angular/core';
import { LEVELS, parTime, starsFor } from '../game/levels';
import { RunResult, UpgradeKey, Upgrades } from '../game/types';

export interface LevelRecord {
  time: number;
  stars: number;
  score: number;
}

export interface Settings {
  sfx: boolean;
  music: boolean;
  touchControls: 'auto' | 'on' | 'off';
}

interface SaveData {
  version: 1;
  unlocked: number;
  coins: number;
  records: Record<number, LevelRecord>;
  upgrades: Upgrades;
  settings: Settings;
  stats: { flips: number; crashes: number; coinsCollected: number; runs: number };
}

const KEY = 'motorush.save.v1';
export const MAX_UPGRADE = 5;
export const UPGRADE_COSTS = [120, 260, 480, 800, 1250];

export const UPGRADE_INFO: Record<UpgradeKey, { name: string; desc: string; icon: string }> = {
  engine: { name: 'Engine', desc: 'More acceleration and top speed.', icon: '⚙️' },
  tires: { name: 'Tires', desc: 'Better grip on climbs, ice and sand.', icon: '🛞' },
  suspension: { name: 'Suspension', desc: 'Softer landings, sharper air control.', icon: '🔧' },
  fuel: { name: 'Fuel Tank', desc: 'Ride longer between fuel cans.', icon: '⛽' },
};

function defaults(): SaveData {
  return {
    version: 1,
    unlocked: 1,
    coins: 0,
    records: {},
    upgrades: { engine: 0, tires: 0, suspension: 0, fuel: 0 },
    settings: { sfx: true, music: true, touchControls: 'auto' },
    stats: { flips: 0, crashes: 0, coinsCollected: 0, runs: 0 },
  };
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const d = defaults();
    return {
      ...d,
      ...parsed,
      upgrades: { ...d.upgrades, ...parsed.upgrades },
      settings: { ...d.settings, ...parsed.settings },
      stats: { ...d.stats, ...parsed.stats },
      records: parsed.records ?? {},
    };
  } catch {
    return defaults();
  }
}

/** Persistent player progress (levels, coins, upgrades, settings) in localStorage. */
@Injectable({ providedIn: 'root' })
export class ProgressService {
  private readonly data = signal<SaveData>(load());

  readonly coins = computed(() => this.data().coins);
  readonly unlocked = computed(() => this.data().unlocked);
  readonly upgrades = computed(() => this.data().upgrades);
  readonly settings = computed(() => this.data().settings);
  readonly stats = computed(() => this.data().stats);
  readonly records = computed(() => this.data().records);
  readonly totalStars = computed(() => Object.values(this.data().records).reduce((s, r) => s + r.stars, 0));
  readonly maxStars = LEVELS.length * 3;

  record(levelId: number): LevelRecord | undefined {
    return this.data().records[levelId];
  }

  isUnlocked(levelId: number): boolean {
    return levelId <= this.data().unlocked;
  }

  upgradeCost(key: UpgradeKey): number | null {
    const lvl = this.data().upgrades[key];
    return lvl >= MAX_UPGRADE ? null : UPGRADE_COSTS[lvl];
  }

  buyUpgrade(key: UpgradeKey): boolean {
    const cost = this.upgradeCost(key);
    if (cost === null || this.data().coins < cost) return false;
    this.update((d) => {
      d.coins -= cost;
      d.upgrades[key]++;
    });
    return true;
  }

  updateSettings(patch: Partial<Settings>) {
    this.update((d) => Object.assign(d.settings, patch));
  }

  noteCrash() {
    this.update((d) => d.stats.crashes++);
  }

  /** Records a finished run and returns the full result with rewards. */
  completeRun(run: { levelId: number; time: number; coins: number; flips: number; trickPoints: number; crashes: number }): RunResult {
    const level = LEVELS.find((l) => l.id === run.levelId)!;
    const stars = starsFor(level, run.time);
    const par = parTime(level);
    const timeBonus = Math.max(0, Math.round((par * 1.6 - run.time) * 25));
    const score = run.coins * 10 + run.trickPoints + timeBonus + stars * 250;
    const prev = this.data().records[run.levelId];
    const firstClear = !prev;
    const newBest = !prev || run.time < prev.time;
    const prevStars = prev?.stars ?? 0;
    const coinsEarned = run.coins + Math.floor(run.trickPoints / 20) + Math.max(0, stars - prevStars) * 40 + (firstClear ? 50 : 0);
    this.update((d) => {
      d.coins += coinsEarned;
      d.records[run.levelId] = {
        time: Math.min(run.time, prev?.time ?? Infinity),
        stars: Math.max(stars, prevStars),
        score: Math.max(score, prev?.score ?? 0),
      };
      d.unlocked = Math.max(d.unlocked, Math.min(LEVELS.length, run.levelId + 1));
      d.stats.flips += run.flips;
      d.stats.coinsCollected += run.coins;
      d.stats.runs++;
    });
    return { ...run, stars, score, coinsEarned, newBest, firstClear };
  }

  reset() {
    const settings = this.data().settings;
    const fresh = defaults();
    fresh.settings = settings;
    this.data.set(fresh);
    this.save();
  }

  private update(fn: (d: SaveData) => void) {
    const copy = structuredClone(this.data());
    fn(copy);
    this.data.set(copy);
    this.save();
  }

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data()));
    } catch {
      /* storage may be unavailable (private mode); progress stays in memory */
    }
  }
}
