import { NearestHit, Terrain } from './terrain';
import { BikeStats, InputState, LevelDef } from './types';

export interface Pt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  px: number;
  py: number;
  /** inverse mass */
  w: number;
  r: number;
}

interface Spring {
  a: Pt;
  b: Pt;
  rest: number;
  k: number;
  c: number;
  rider: boolean;
}

interface Rod {
  a: Pt;
  b: Pt;
  rest: number;
}

export interface Contact {
  nx: number;
  ny: number;
}

export type WorldState = 'running' | 'crashed' | 'finished' | 'nofuel';

export type GameEvent =
  | { type: 'coin'; x: number; y: number }
  | { type: 'fuel'; x: number; y: number }
  | { type: 'checkpoint'; index: number }
  | { type: 'trick'; label: string; points: number }
  | { type: 'crash'; reason: 'head' | 'hazard' | 'fall'; x: number; y: number }
  | { type: 'land'; impact: number; x: number; y: number }
  | { type: 'finish' }
  | { type: 'nofuel' };

export const WHEEL_R = 17;
const WHEELBASE = 72;
/** Local bike layout: u along the wheelbase, v up from the axle line. */
const LAYOUT = { R: [-36, 0], F: [36, 0], B: [-8, 40], H: [4, 78] } as const;

function mkPt(x: number, y: number, mass: number, r: number): Pt {
  return { x, y, vx: 0, vy: 0, px: x, py: y, w: 1 / mass, r };
}

export function bikeStatsFor(up: { engine: number; tires: number; suspension: number; fuel: number }): BikeStats {
  return {
    accel: 820 + 110 * up.engine,
    maxSpeed: 780 + 75 * up.engine,
    grip: 1 + 0.12 * up.tires,
    suspK: 2600 + 300 * up.suspension,
    suspC: 38 + 9 * up.suspension,
    fuelCapacity: 24 + 7 * up.fuel,
    leanPower: 11 + 0.7 * up.suspension,
  };
}

export class Bike {
  readonly R: Pt;
  readonly F: Pt;
  readonly B: Pt;
  readonly H: Pt;
  readonly pts: Pt[];
  springs: Spring[] = [];
  rods: Rod[] = [];
  crashed = false;
  rearC: Contact | null = null;
  frontC: Contact | null = null;
  wheelAngR = 0;
  wheelAngF = 0;
  /** Rear wheel spin speed in rad/s (kept when airborne for visuals). */
  spinR = 0;
  spinF = 0;
  readonly restBV: number;

  constructor(x: number, terrain: Terrain, stats: BikeStats) {
    const ang = terrain.avgSlope(x, 40);
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const vx = uy;
    const vy = -ux;
    const ground = Math.min(terrain.heightAt(x - 36), terrain.heightAt(x + 36), terrain.heightAt(x));
    const mx = x;
    const my = ground - WHEEL_R - 3;
    const at = (l: readonly number[]) => [mx + ux * l[0] + vx * l[1], my + uy * l[0] + vy * l[1]];
    const [rx, ry] = at(LAYOUT.R);
    const [fx, fy] = at(LAYOUT.F);
    const [bx, by] = at(LAYOUT.B);
    const [hx, hy] = at(LAYOUT.H);
    this.R = mkPt(rx, ry, 1, WHEEL_R);
    this.F = mkPt(fx, fy, 1, WHEEL_R);
    this.B = mkPt(bx, by, 1.6, 9);
    this.H = mkPt(hx, hy, 0.8, 11);
    this.pts = [this.R, this.F, this.B, this.H];
    this.restBV = LAYOUT.B[1];
    const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
    this.rods.push({ a: this.R, b: this.F, rest: WHEELBASE });
    this.rods.push({ a: this.B, b: this.H, rest: dist(this.B, this.H) });
    const s = (a: Pt, b: Pt, k: number, c: number, rider: boolean) =>
      this.springs.push({ a, b, rest: dist(a, b), k, c, rider });
    s(this.R, this.B, stats.suspK, stats.suspC, true);
    s(this.F, this.B, stats.suspK, stats.suspC, true);
    s(this.R, this.H, 5200, 55, true);
    s(this.F, this.H, 5200, 55, true);
  }

  /** Bike pitch angle; positive = nose down (y axis points down). */
  angle(): number {
    return Math.atan2(this.F.y - this.R.y, this.F.x - this.R.x);
  }

  com(): { x: number; y: number; vx: number; vy: number } {
    let m = 0, x = 0, y = 0, vx = 0, vy = 0;
    for (const p of this.pts) {
      const mass = 1 / p.w;
      m += mass;
      x += p.x * mass;
      y += p.y * mass;
      vx += p.vx * mass;
      vy += p.vy * mass;
    }
    return { x: x / m, y: y / m, vx: vx / m, vy: vy / m };
  }

  angularVelocity(): number {
    const c = this.com();
    let num = 0, den = 0;
    for (const p of this.bodyPts()) {
      const mass = 1 / p.w;
      const rx = p.x - c.x, ry = p.y - c.y;
      num += mass * (rx * (p.vy - c.vy) - ry * (p.vx - c.vx));
      den += mass * (rx * rx + ry * ry);
    }
    return den > 0 ? num / den : 0;
  }

  /** Points that rotate together (bike only, once the rider is thrown off). */
  bodyPts(): Pt[] {
    return this.crashed ? [this.R, this.F] : this.pts;
  }

  addSpin(dw: number) {
    const pts = this.bodyPts();
    let m = 0, cx = 0, cy = 0;
    for (const p of pts) {
      const mass = 1 / p.w;
      m += mass;
      cx += p.x * mass;
      cy += p.y * mass;
    }
    cx /= m;
    cy /= m;
    for (const p of pts) {
      p.vx += -dw * (p.y - cy);
      p.vy += dw * (p.x - cx);
    }
  }

  /** Suspension compression in px relative to rest (positive = compressed). */
  compression(): number {
    const ux = (this.F.x - this.R.x) / WHEELBASE;
    const uy = (this.F.y - this.R.y) / WHEELBASE;
    const mx = (this.R.x + this.F.x) / 2, my = (this.R.y + this.F.y) / 2;
    const v = (this.B.x - mx) * uy + (this.B.y - my) * -ux;
    return this.restBV - v;
  }

  throwRider() {
    this.crashed = true;
    this.springs = this.springs.filter((s) => !s.rider);
  }
}

export class World {
  bike: Bike;
  time = 0;
  fuel: number;
  state: WorldState = 'running';
  stateTime = 0;
  coins = 0;
  flips = 0;
  trickPoints = 0;
  crashes = 0;
  checkpointIndex = -1;
  readonly events: GameEvent[] = [];

  private airTime = 0;
  private airRot = 0;
  private lastAng = 0;
  private wasAirborne = false;
  private wheelieTime = 0;
  private reverseHold = 0;
  private lowSpeedTime = 0;
  private pending: { label: string; points: number; flips: number; t: number } | null = null;
  private readonly hit: NearestHit = { dist: 0, nx: 0, ny: -1 };

  constructor(
    readonly level: LevelDef,
    readonly terrain: Terrain,
    readonly stats: BikeStats,
  ) {
    this.fuel = stats.fuelCapacity;
    this.bike = new Bike(terrain.startX + 120, terrain, stats);
    this.lastAng = this.bike.angle();
  }

  get grounded(): boolean {
    return !!(this.bike.rearC || this.bike.frontC);
  }

  get speed(): number {
    const b = this.bike;
    return Math.hypot((b.R.vx + b.F.vx) / 2, (b.R.vy + b.F.vy) / 2);
  }

  get progress(): number {
    const t = this.terrain;
    return Math.max(0, Math.min(1, (this.bike.R.x - t.startX) / (t.finishX - t.startX)));
  }

  respawn() {
    const cp = this.checkpointIndex >= 0 ? this.terrain.checkpoints[this.checkpointIndex] : null;
    const x = cp ? cp.x : this.terrain.startX + 120;
    this.bike = new Bike(x, this.terrain, this.stats);
    this.state = 'running';
    this.stateTime = 0;
    this.fuel = Math.max(this.fuel, this.stats.fuelCapacity * 0.6);
    this.airTime = 0;
    this.airRot = 0;
    this.wasAirborne = false;
    this.pending = null;
    this.wheelieTime = 0;
    this.lowSpeedTime = 0;
    this.lastAng = this.bike.angle();
  }

  step(h: number, rawInput: InputState) {
    const bike = this.bike;
    const terrain = this.terrain;
    const g = this.level.gravity;
    const running = this.state === 'running';
    const input: InputState =
      this.state === 'running'
        ? rawInput
        : { throttle: false, brake: this.state === 'finished', leanBack: false, leanFwd: false };
    const hasFuel = this.fuel > 0;

    if (running) this.time += h;
    this.stateTime += h;

    // --- forces -------------------------------------------------------
    for (const p of bike.pts) {
      p.vy += g * h;
      const drag = 1 - 0.04 * h;
      p.vx *= drag;
      p.vy *= drag;
    }
    for (const s of bike.springs) {
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      const L = Math.hypot(dx, dy);
      if (L < 1e-6) continue;
      const nx = dx / L, ny = dy / L;
      const rel = (s.b.vx - s.a.vx) * nx + (s.b.vy - s.a.vy) * ny;
      const f = s.k * (L - s.rest) + s.c * rel;
      s.a.vx += f * nx * s.a.w * h;
      s.a.vy += f * ny * s.a.w * h;
      s.b.vx -= f * nx * s.b.w * h;
      s.b.vy -= f * ny * s.b.w * h;
    }

    // --- drive, brake & lean -------------------------------------------
    const grip = this.level.grip * this.stats.grip;
    const contact = bike.rearC ?? bike.frontC;
    const angle = bike.angle();
    let throttling = false;
    if (contact && !bike.crashed) {
      const tx = -contact.ny, ty = contact.nx;
      let vt = 0;
      for (const p of bike.pts) vt += p.vx * tx + p.vy * ty;
      vt /= bike.pts.length;
      let dv = 0;
      if (input.throttle && hasFuel && bike.rearC) {
        throttling = true;
        if (vt < this.stats.maxSpeed) dv = Math.min(this.stats.accel * grip * h, this.stats.maxSpeed - vt);
        this.reverseHold = 0;
      } else if (input.brake) {
        if (vt > 25) {
          dv = -Math.min(1900 * grip * h, vt);
          this.reverseHold = 0;
        } else if (vt < -25) {
          dv = Math.min(1900 * grip * h, -vt);
          this.reverseHold = 0;
        } else {
          this.reverseHold += h;
          if (this.reverseHold > 0.35 && hasFuel && bike.rearC) {
            if (vt > -170) dv = -360 * grip * h;
          } else {
            dv = -vt;
          }
        }
      } else {
        dv = -vt * 0.25 * h;
      }
      for (const p of bike.pts) {
        p.vx += tx * dv;
        p.vy += ty * dv;
      }
    } else if (input.throttle && hasFuel && !bike.crashed) {
      throttling = true;
    }

    if (!bike.crashed) {
      const lean = (input.leanBack ? -1 : 0) + (input.leanFwd ? 1 : 0);
      const omega = bike.angularVelocity();
      if (contact) {
        let dw = lean * this.stats.leanPower * 0.55 * h;
        if (throttling && bike.rearC && running) dw -= 1.2 * h;
        if (lean === 0) dw -= omega * 1.6 * h;
        bike.addSpin(dw);
      } else {
        const maxOmega = 7.5;
        let dw = lean * this.stats.leanPower * h;
        if ((omega > maxOmega && dw > 0) || (omega < -maxOmega && dw < 0)) dw = 0;
        if (lean === 0) dw -= omega * 0.9 * h;
        bike.addSpin(dw);
      }
    }

    // --- integrate & project ------------------------------------------
    for (const p of bike.pts) {
      p.px = p.x;
      p.py = p.y;
      p.x += p.vx * h;
      p.y += p.vy * h;
    }

    let rearHit: Contact | null = null;
    let frontHit: Contact | null = null;
    let riderHit = false;
    const hit = this.hit;
    for (let iter = 0; iter < 4; iter++) {
      for (const r of bike.rods) {
        const dx = r.b.x - r.a.x, dy = r.b.y - r.a.y;
        const L = Math.hypot(dx, dy);
        if (L < 1e-6) continue;
        const k = (L - r.rest) / (L * (r.a.w + r.b.w));
        r.a.x += dx * k * r.a.w;
        r.a.y += dy * k * r.a.w;
        r.b.x -= dx * k * r.b.w;
        r.b.y -= dy * k * r.b.w;
      }
      for (const p of bike.pts) {
        const isWheel = p === bike.R || p === bike.F;
        terrain.nearest(p.x, p.y, hit);
        if (hit.dist < p.r) {
          if (!isWheel && !bike.crashed) {
            riderHit = true;
            continue;
          }
          const pen = p.r - hit.dist;
          p.x += hit.nx * pen;
          p.y += hit.ny * pen;
          if (p === bike.R) rearHit = { nx: hit.nx, ny: hit.ny };
          else if (p === bike.F) frontHit = { nx: hit.nx, ny: hit.ny };
        }
      }
    }

    for (const p of bike.pts) {
      p.vx = (p.x - p.px) / h;
      p.vy = (p.y - p.py) / h;
    }

    // --- contact velocity response --------------------------------------
    const landingImpact = this.wasAirborne && (rearHit || frontHit);
    let impact = 0;
    const respond = (p: Pt, c: Contact, friction: number, bounce: number) => {
      const vn = p.vx * c.nx + p.vy * c.ny;
      if (vn < 0) {
        impact = Math.max(impact, -vn);
        p.vx -= c.nx * vn * (1 + bounce);
        p.vy -= c.ny * vn * (1 + bounce);
      }
      if (friction > 0) {
        const tx = -c.ny, ty = c.nx;
        const vt = p.vx * tx + p.vy * ty;
        const f = Math.min(1, friction * h);
        p.vx -= tx * vt * f;
        p.vy -= ty * vt * f;
      }
    };
    if (rearHit) respond(bike.R, rearHit, bike.crashed ? 1.5 : 0, 0.05);
    if (frontHit) respond(bike.F, frontHit, bike.crashed ? 1.5 : 0, 0.05);
    if (bike.crashed) {
      for (const p of [bike.B, bike.H]) {
        terrain.nearest(p.x, p.y, hit);
        if (hit.dist < p.r + 0.5) respond(p, { nx: hit.nx, ny: hit.ny }, 6, 0.25);
      }
    }
    bike.rearC = rearHit;
    bike.frontC = frontHit;

    // --- wheel spin visuals ---------------------------------------------
    const wheelSpin = (p: Pt, c: Contact | null, cur: number, driven: boolean) => {
      if (c) {
        const tx = -c.ny, ty = c.nx;
        return (p.vx * tx + p.vy * ty) / WHEEL_R;
      }
      if (driven && throttling) return Math.min(cur + 60 * h, this.stats.maxSpeed / WHEEL_R);
      return cur * (1 - 0.6 * h);
    };
    bike.spinR = wheelSpin(bike.R, rearHit, bike.spinR, true);
    bike.spinF = wheelSpin(bike.F, frontHit, bike.spinF, false);
    bike.wheelAngR += bike.spinR * h;
    bike.wheelAngF += bike.spinF * h;

    if (landingImpact && impact > 260) {
      this.events.push({ type: 'land', impact, x: bike.R.x, y: bike.R.y + WHEEL_R });
    }

    // --- crashes ---------------------------------------------------------
    if (!bike.crashed && this.state !== 'finished') {
      if (riderHit) this.crash('head');
      else {
        for (const p of bike.pts) {
          const pit = terrain.pitAt(p.x);
          if (pit && p.y > pit.surfaceY) {
            this.crash('hazard', p.x, pit.surfaceY);
            break;
          }
        }
        if (!bike.crashed && bike.R.y > terrain.heightAt(bike.R.x) + 1200) this.crash('fall');
      }
    }

    if (bike.crashed || this.state !== 'running') {
      this.wasAirborne = !(rearHit || frontHit);
      return;
    }

    // --- tricks ------------------------------------------------------------
    const airborne = !rearHit && !frontHit;
    let da = angle - this.lastAng;
    if (da > Math.PI) da -= Math.PI * 2;
    if (da < -Math.PI) da += Math.PI * 2;
    this.lastAng = angle;
    if (airborne) {
      this.airTime += h;
      this.airRot += da;
    } else if (this.wasAirborne || this.airTime > 0) {
      this.onLanded();
    }
    this.wasAirborne = airborne;

    if (this.pending) {
      this.pending.t -= h;
      if (this.pending.t <= 0) {
        this.trickPoints += this.pending.points;
        this.flips += this.pending.flips;
        this.events.push({ type: 'trick', label: this.pending.label, points: this.pending.points });
        this.pending = null;
      }
    }

    // wheelie: rear on the ground, front up, nose raised relative to slope
    const rel = angle - terrain.avgSlope(bike.R.x + 36);
    if (rearHit && !frontHit && rel < -0.22) {
      this.wheelieTime += h;
    } else if (this.wheelieTime > 0) {
      if (this.wheelieTime >= 1.2) {
        const pts = Math.round(this.wheelieTime * 30);
        this.trickPoints += pts;
        this.events.push({ type: 'trick', label: `Wheelie ${this.wheelieTime.toFixed(1)}s`, points: pts });
      }
      this.wheelieTime = 0;
    }

    // --- fuel ----------------------------------------------------------------
    this.fuel = Math.max(0, this.fuel - h * (throttling ? 1 : 0.3));
    if (this.fuel <= 0 && this.speed < 25) {
      this.lowSpeedTime += h;
      if (this.lowSpeedTime > 1.8) {
        this.state = 'nofuel';
        this.stateTime = 0;
        this.events.push({ type: 'nofuel' });
      }
    } else {
      this.lowSpeedTime = 0;
    }

    // --- pickups & checkpoints ------------------------------------------------
    const cx = (bike.R.x + bike.F.x) / 2;
    for (const p of terrain.pickups) {
      if (p.taken) continue;
      if (p.x < cx - 140) continue;
      if (p.x > cx + 140) break;
      for (const q of bike.pts) {
        const dx = q.x - p.x, dy = q.y - p.y;
        if (dx * dx + dy * dy < (p.kind === 'coin' ? 32 * 32 : 36 * 36)) {
          p.taken = true;
          if (p.kind === 'coin') {
            this.coins++;
            this.events.push({ type: 'coin', x: p.x, y: p.y });
          } else {
            this.fuel = this.stats.fuelCapacity;
            this.events.push({ type: 'fuel', x: p.x, y: p.y });
          }
          break;
        }
      }
    }
    terrain.checkpoints.forEach((c, i) => {
      if (!c.reached && cx > c.x) {
        c.reached = true;
        this.checkpointIndex = Math.max(this.checkpointIndex, i);
        this.events.push({ type: 'checkpoint', index: i });
      }
    });

    if (bike.R.x > terrain.finishX && bike.F.x > terrain.finishX) {
      if (this.pending) {
        this.trickPoints += this.pending.points;
        this.flips += this.pending.flips;
        this.events.push({ type: 'trick', label: this.pending.label, points: this.pending.points });
        this.pending = null;
      }
      this.state = 'finished';
      this.stateTime = 0;
      this.events.push({ type: 'finish' });
    }
  }

  private onLanded() {
    const rot = Math.abs(this.airRot);
    const flips = Math.floor((rot + Math.PI / 5) / (Math.PI * 2));
    const parts: string[] = [];
    let points = 0;
    if (flips > 0) {
      const kind = this.airRot < 0 ? 'Backflip' : 'Frontflip';
      parts.push(flips > 1 ? `${flips}x ${kind}` : kind);
      points += flips * (this.airRot < 0 ? 100 : 130) * flips;
    }
    if (this.airTime >= 1.1) {
      parts.push('Big Air');
      points += Math.round(this.airTime * 40);
    }
    if (points > 0) {
      this.pending = { label: parts.join(' + '), points, flips, t: 0.35 };
    }
    this.airTime = 0;
    this.airRot = 0;
  }

  private crash(reason: 'head' | 'hazard' | 'fall', x = this.bike.H.x, y = this.bike.H.y) {
    if (this.bike.crashed) return;
    this.bike.throwRider();
    const cv = this.bike.com();
    this.bike.H.vx += cv.vx * 0.15;
    this.bike.H.vy -= 220;
    this.state = 'crashed';
    this.stateTime = 0;
    this.crashes++;
    this.pending = null;
    this.wheelieTime = 0;
    this.events.push({ type: 'crash', reason, x, y });
  }
}
