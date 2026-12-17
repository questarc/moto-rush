import { Rng } from './rng';
import { FeatureKind, LevelDef } from './types';

export interface Pit {
  x1: number;
  x2: number;
  surfaceY: number;
  floorY: number;
}

export interface Pickup {
  x: number;
  y: number;
  kind: 'coin' | 'fuel';
  taken: boolean;
  /** Animation phase offset. */
  phase: number;
}

export interface Checkpoint {
  x: number;
  y: number;
  reached: boolean;
}

export interface NearestHit {
  /** Distance from point to surface (positive in air, negative inside ground). */
  dist: number;
  /** Surface normal pointing out of the ground, toward the point. */
  nx: number;
  ny: number;
}

const STEP = 16;
const X0 = -800;

export class Terrain {
  readonly step = STEP;
  readonly x0 = X0;
  readonly ys: number[];
  readonly pits: Pit[];
  readonly pickups: Pickup[];
  readonly checkpoints: Checkpoint[];
  readonly startX: number;
  readonly finishX: number;
  readonly endX: number;

  constructor(data: {
    ys: number[];
    pits: Pit[];
    pickups: Pickup[];
    checkpoints: Checkpoint[];
    startX: number;
    finishX: number;
  }) {
    this.ys = data.ys;
    this.pits = data.pits;
    this.pickups = data.pickups;
    this.checkpoints = data.checkpoints;
    this.startX = data.startX;
    this.finishX = data.finishX;
    this.endX = X0 + (data.ys.length - 1) * STEP;
  }

  xAt(i: number): number {
    return X0 + i * STEP;
  }

  heightAt(x: number): number {
    const f = (x - X0) / STEP;
    const n = this.ys.length - 1;
    if (f <= 0) return this.ys[0];
    if (f >= n) return this.ys[n];
    const i = Math.floor(f);
    const t = f - i;
    return this.ys[i] * (1 - t) + this.ys[i + 1] * t;
  }

  slopeAt(x: number): number {
    const f = (x - X0) / STEP;
    const i = Math.max(0, Math.min(this.ys.length - 2, Math.floor(f)));
    return Math.atan2(this.ys[i + 1] - this.ys[i], STEP);
  }

  /** Smoothed slope over a window, for AI / camera hints. */
  avgSlope(x: number, span = 48): number {
    return Math.atan2(this.heightAt(x + span) - this.heightAt(x - span), span * 2);
  }

  pitAt(x: number): Pit | null {
    for (const p of this.pits) if (x > p.x1 && x < p.x2) return p;
    return null;
  }

  /**
   * Signed distance from (cx, cy) to the terrain polyline. Inside-ness is
   * decided by the side of the nearest segment, so cliffs and pit walls work.
   */
  nearest(cx: number, cy: number, out: NearestHit): NearestHit {
    const n = this.ys.length;
    const i0 = Math.floor((cx - X0) / STEP);
    let best = Infinity;
    let bx = 0;
    let by = 0;
    let bsnx = 0;
    let bsny = -1;
    let bside = 1;
    const lo = Math.max(0, i0 - 3);
    const hi = Math.min(n - 2, i0 + 3);
    for (let i = lo; i <= hi; i++) {
      const ax = X0 + i * STEP;
      const ay = this.ys[i];
      const dx = STEP;
      const dy = this.ys[i + 1] - ay;
      const len2 = dx * dx + dy * dy;
      let t = ((cx - ax) * dx + (cy - ay) * dy) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t;
      const qy = ay + dy * t;
      const ex = cx - qx;
      const ey = cy - qy;
      const d2 = ex * ex + ey * ey;
      if (d2 < best) {
        best = d2;
        bx = qx;
        by = qy;
        const len = Math.sqrt(len2);
        bsnx = dy / len;
        bsny = -dx / len;
        bside = (cx - ax) * bsnx + (cy - ay) * bsny;
      }
    }
    if (best === Infinity) {
      const h = this.heightAt(cx);
      out.dist = h - cy;
      out.nx = 0;
      out.ny = -1;
      return out;
    }
    const d = Math.sqrt(best);
    if (d < 1e-6) {
      out.dist = 0;
      out.nx = bsnx;
      out.ny = bsny;
      return out;
    }
    let nx = (cx - bx) / d;
    let ny = (cy - by) / d;
    if (bside < 0) {
      nx = -nx;
      ny = -ny;
      out.dist = -d;
    } else {
      out.dist = d;
    }
    out.nx = nx;
    out.ny = ny;
    return out;
  }
}

interface CoinRequest {
  x: number;
  count: number;
  spacing: number;
  lift: number;
  arc: number;
}

/** Procedurally builds a deterministic course from the level definition. */
export function buildTerrain(level: LevelDef): Terrain {
  const rng = new Rng(level.seed);
  const d = level.difficulty;
  const ys: number[] = [];
  const pits: Pit[] = [];
  const pickups: Pickup[] = [];
  const checkpoints: Checkpoint[] = [];
  const coinReqs: CoinRequest[] = [];
  const arcCoins: { x: number; y: number }[] = [];
  let y = 0;

  const curX = () => X0 + ys.length * STEP;
  const lastX = () => X0 + (ys.length - 1) * STEP;
  const push = (v: number) => ys.push(v);
  const flat = (len: number) => {
    const n = Math.max(1, Math.round(len / STEP));
    for (let i = 0; i < n; i++) push(y);
  };
  const ease = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;
  const curve = (len: number, dy: number, fn: (t: number) => number = ease) => {
    const n = Math.max(1, Math.round(len / STEP));
    const y0 = y;
    for (let i = 1; i <= n; i++) push(y0 + dy * fn(i / n));
    y = y0 + dy;
  };
  /** Pick a vertical direction that keeps the course within a sane band. */
  const dir = () => {
    if (y < -1400) return 1;
    if (y > 1400) return -1;
    return rng.chance(0.5) ? -1 : 1;
  };

  flat(800 + 900);
  const startX = 0;
  const segLen = level.length / (level.checkpoints + 1);
  let nextCp = segLen;
  let guard = 0;

  while (curX() < level.length && guard++ < 500) {
    if (curX() > nextCp && checkpoints.length < level.checkpoints) {
      flat(220);
      checkpoints.push({ x: curX(), y, reached: false });
      flat(260);
      nextCp += segLen;
      continue;
    }

    const kind = rng.pick<FeatureKind>(level.features);
    const startFeatureX = curX();
    switch (kind) {
      case 'hills': {
        const n = rng.int(2, 4);
        const w = rng.range(420, 700) * (1 - 0.25 * d);
        const a = 40 + 130 * d * rng.range(0.5, 1);
        const climb = rng.range(60, 220) * dir();
        const total = n * w;
        const steps = Math.round(total / STEP);
        const y0 = y;
        for (let i = 1; i <= steps; i++) {
          const t = i * STEP;
          push(y0 - (a * (1 - Math.cos((2 * Math.PI * t) / w))) / 2 + climb * ease(i / steps));
        }
        y = y0 + climb;
        for (let k = 0; k < n; k++) {
          if (rng.chance(0.7)) coinReqs.push({ x: startFeatureX + w * (k + 0.5) - 60, count: 4, spacing: 40, lift: 46, arc: 0 });
        }
        break;
      }
      case 'bumps':
      case 'whoops': {
        const whoops = kind === 'whoops';
        const n = rng.int(4, whoops ? 7 : 9);
        const w = whoops ? rng.range(125, 165) : rng.range(130, 190);
        const a = whoops ? 10 + 16 * d : 6 + 12 * d;
        const steps = Math.round((n * w) / STEP);
        const y0 = y;
        for (let i = 1; i <= steps; i++) {
          const t = i * STEP;
          push(y0 - (a * (1 - Math.cos((2 * Math.PI * t) / w))) / 2);
        }
        y = y0;
        if (rng.chance(0.6)) coinReqs.push({ x: startFeatureX + 40, count: 6, spacing: (n * w - 80) / 5, lift: 60, arc: 0 });
        break;
      }
      case 'bigHill': {
        const h = 160 + 320 * d * rng.range(0.6, 1);
        const up = rng.range(650, 1000);
        curve(up, -h);
        coinReqs.push({ x: curX() - 80, count: 5, spacing: 40, lift: 50, arc: 0 });
        flat(rng.range(32, 120));
        curve(rng.range(600, 950), h * rng.range(0.7, 1.3));
        break;
      }
      case 'climb': {
        const h = 170 + 300 * d;
        curve(rng.range(650, 950), y < -1000 ? h * 0.6 : -h);
        coinReqs.push({ x: startFeatureX + 200, count: 5, spacing: 70, lift: 44, arc: 0 });
        break;
      }
      case 'descent': {
        const h = 170 + 320 * d;
        curve(rng.range(600, 900), y > 1000 ? -h * 0.6 : h);
        coinReqs.push({ x: startFeatureX + 150, count: 5, spacing: 70, lift: 44, arc: 0 });
        break;
      }
      case 'ramp': {
        flat(160);
        const h = 55 + 80 * d * rng.range(0.6, 1);
        curve(rng.range(200, 260), -h, (t) => t * t);
        const lipX = curX();
        flat(32);
        const drop = h + rng.range(20, 110);
        curve(rng.range(380, 520), drop, (t) => 1 - (1 - t) * (1 - t));
        for (let i = 0; i < 5; i++) arcCoins.push({ x: lipX + 70 + i * 55, y: y - drop - 70 - Math.sin((Math.PI * i) / 4) * 60 });
        break;
      }
      case 'gap': {
        flat(300);
        const h = 55 + 45 * d;
        curve(rng.range(190, 230), -h, (t) => Math.pow(t, 1.7));
        const lipY = y;
        const x1 = lastX();
        const gap = 110 + 150 * d * rng.range(0.7, 1);
        const n = Math.max(3, Math.round(gap / STEP));
        const floorY = lipY + 320;
        for (let i = 0; i < n; i++) push(floorY);
        const x2 = curX();
        pits.push({ x1, x2, surfaceY: lipY + 100, floorY });
        y = lipY + rng.range(15, 40);
        for (let i = 0; i < 5; i++) {
          const t = i / 4;
          arcCoins.push({ x: x1 - 10 + (x2 - x1 + 60) * t, y: lipY - 50 - Math.sin(Math.PI * t) * 70 });
        }
        flat(140);
        curve(320, rng.range(40, 120));
        break;
      }
      case 'stepDown': {
        flat(140);
        const drop = 40 + 85 * d;
        y += drop;
        push(y);
        flat(220);
        coinReqs.push({ x: startFeatureX + 60, count: 3, spacing: 40, lift: 40, arc: 0 });
        break;
      }
      case 'stairs': {
        const n = rng.int(3, 5);
        for (let i = 0; i < n; i++) {
          flat(rng.range(130, 190));
          y += 20 + 22 * d;
          push(y);
        }
        flat(180);
        break;
      }
    }

    if (rng.chance(0.5)) {
      const len = rng.range(80, 260);
      if (len > 200 && rng.chance(0.5)) coinReqs.push({ x: curX() + 20, count: 3, spacing: 40, lift: 36, arc: 0 });
      flat(len);
    } else {
      flat(32);
    }
  }

  flat(500);
  const finishX = curX();
  flat(2200);

  const terrain = new Terrain({ ys, pits, pickups, checkpoints, startX, finishX });

  const blocked = (x: number) =>
    terrain.pitAt(x) !== null || terrain.pitAt(x - 30) !== null || terrain.pitAt(x + 30) !== null || x >= finishX - 40;

  let phase = 0;
  for (const r of coinReqs) {
    for (let i = 0; i < r.count; i++) {
      const x = r.x + i * r.spacing;
      if (blocked(x) || x < 300) continue;
      pickups.push({ x, y: terrain.heightAt(x) - r.lift, kind: 'coin', taken: false, phase: (phase += 0.7) });
    }
  }
  for (const c of arcCoins) {
    if (c.x >= finishX - 40) continue;
    const ground = terrain.heightAt(c.x);
    const cy = terrain.pitAt(c.x) ? c.y : Math.min(c.y, ground - 36);
    pickups.push({ x: c.x, y: cy, kind: 'coin', taken: false, phase: (phase += 0.7) });
  }
  for (let x = level.fuelSpacing; x < finishX - 600; x += level.fuelSpacing) {
    let fx = x;
    while (blocked(fx) && fx < finishX) fx += 60;
    pickups.push({ x: fx, y: terrain.heightAt(fx) - 30, kind: 'fuel', taken: false, phase: 0 });
  }
  pickups.sort((a, b) => a.x - b.x);
  return terrain;
}
