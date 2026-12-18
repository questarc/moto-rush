import { hash1 } from './rng';
import { Particles } from './particles';
import { Terrain } from './terrain';
import { DecorKind, LevelDef, Theme } from './types';
import { Pt, WHEEL_R, World } from './world';

export interface Camera {
  x: number;
  y: number;
  zoom: number;
  shake: number;
}

interface BikeLike {
  R: Pt;
  F: Pt;
  B: Pt;
  H: Pt;
  wheelAngR: number;
  wheelAngF: number;
  crashed: boolean;
  compression(): number;
}

const TAU = Math.PI * 2;

export const BIKE_COLORS = {
  primary: '#ff5a1f',
  primaryLight: '#ff8a4c',
  dark: '#1f2430',
  metal: '#b8c0cc',
  suit: '#1e6fe0',
  suitDark: '#1550a8',
  helmet: '#ffffff',
  stripe: '#ff3b3b',
  visor: '#1b2a44',
};

export class Renderer {
  w = 1;
  h = 1;
  dpr = 1;
  readonly cam: Camera = { x: 0, y: 0, zoom: 1, shake: 0 };
  zoomOverride: number | null = null;
  private weather: { x: number; y: number; s: number; v: number }[] = [];
  private readonly level: LevelDef;
  private readonly theme: Theme;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    level: LevelDef,
  ) {
    this.level = level;
    this.theme = level.theme;
    for (let i = 0; i < 140; i++) {
      this.weather.push({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random() * 0.8, v: Math.random() });
    }
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
  }

  get baseZoom(): number {
    if (this.zoomOverride) return this.zoomOverride;
    return Math.max(0.6, Math.min(1.5, Math.min(this.w / 980, this.h / 580)));
  }

  /** Smoothly follow the bike, looking ahead in the direction of travel. */
  follow(world: World, dt: number, snap = false) {
    const b = world.bike;
    const c = b.com();
    const speed = Math.hypot(c.vx, c.vy);
    const targetZoom = this.baseZoom * (1 - Math.min(0.22, speed / 4200));
    // look ahead in the direction of travel, but never push the bike off narrow screens
    const ahead = Math.min(260, (this.w / this.cam.zoom) * 0.28);
    const tx = c.x + Math.max(-ahead * 0.5, Math.min(ahead, c.vx * 0.32));
    const ty = c.y - 40 + Math.max(-80, Math.min(120, c.vy * 0.12));
    const k = snap ? 1 : 1 - Math.exp(-dt * 5);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * (snap ? 1 : 1 - Math.exp(-dt * 4));
    this.cam.zoom += (targetZoom - this.cam.zoom) * (snap ? 1 : 1 - Math.exp(-dt * 1.5));
    this.cam.shake = Math.max(0, this.cam.shake - dt * 30);
  }

  private get originX() {
    return this.w * 0.4;
  }

  private get originY() {
    return this.h * 0.56;
  }

  draw(world: World, particles: Particles, time: number) {
    const { ctx, theme } = this;
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSky(time);
    this.drawParallax(time);

    const z = this.cam.zoom;
    const sx = (Math.random() - 0.5) * this.cam.shake;
    const sy = (Math.random() - 0.5) * this.cam.shake;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (this.originX + sx - this.cam.x * z), dpr * (this.originY + sy - this.cam.y * z));

    const x0 = this.cam.x - this.originX / z - 60;
    const x1 = this.cam.x + (this.w - this.originX) / z + 60;
    const yBottom = this.cam.y + (this.h - this.originY) / z + 80;

    this.drawDecor(world.terrain, x0, x1, time);
    this.drawHazards(world.terrain, x0, x1, time);
    this.drawGround(world.terrain, x0, x1, yBottom);
    this.drawCheckpoints(world, x0, x1, time);
    this.drawFinish(world.terrain, x0, x1, time);
    this.drawPickups(world.terrain, x0, x1, time);
    if (theme.night) this.drawHeadlight(world.bike);
    this.drawBike(ctx, world.bike);
    this.drawParticles(particles);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawWeather(time);
    if (theme.night) {
      const g = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.3, this.w / 2, this.h / 2, this.h);
      g.addColorStop(0, 'rgba(0,0,20,0)');
      g.addColorStop(1, 'rgba(0,0,20,0.45)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.w, this.h);
    }
  }

  // ---------------------------------------------------------------- sky
  private drawSky(time: number) {
    const { ctx, theme, w, h } = this;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, theme.skyTop);
    g.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    if (theme.weather === 'stars' || theme.night) {
      for (let i = 0; i < 90; i++) {
        const x = hash1(i * 3 + 1) * w;
        const y = hash1(i * 7 + 2) * h * 0.6;
        const tw = 0.5 + 0.5 * Math.sin(time * (1 + hash1(i) * 3) + i);
        ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.6 * tw})`;
        const s = hash1(i * 11) < 0.15 ? 2 : 1.2;
        ctx.fillRect(x, y, s, s);
      }
    }

    const sx = w * theme.sunX;
    const sy = h * theme.sunY;
    const r = theme.sunR * Math.max(0.7, Math.min(1.3, h / 700));
    const glow = ctx.createRadialGradient(sx, sy, r * 0.5, sx, sy, r * 3.2);
    glow.addColorStop(0, hexA(theme.sunColor, 0.55));
    glow.addColorStop(1, hexA(theme.sunColor, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sx - r * 3.2, sy - r * 3.2, r * 6.4, r * 6.4);
    ctx.fillStyle = theme.sunColor;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, TAU);
    ctx.fill();
    if (theme.decor === 'craters') {
      // Earth seen from the moon
      ctx.fillStyle = '#3a8f4a';
      ctx.beginPath();
      ctx.ellipse(sx - r * 0.25, sy - r * 0.1, r * 0.45, r * 0.3, 0.4, 0, TAU);
      ctx.ellipse(sx + r * 0.35, sy + r * 0.35, r * 0.3, r * 0.2, -0.3, 0, TAU);
      ctx.fill();
    }
  }

  private drawParallax(time: number) {
    const { theme } = this;
    if (theme.decor === 'buildings') {
      this.drawSkyline(0.08, theme.far, 0.62, 1.4, time, true);
      this.drawSkyline(0.22, theme.mid, 0.72, 1, time, false);
      return;
    }
    const sharp = (['rocks', 'snowpines', 'deadtrees', 'crystals', 'craters', 'pines'] as DecorKind[]).includes(theme.decor);
    this.drawRidge(0.06, theme.far, 0.6, 140, sharp ? 1 : 0.3, 11);
    this.drawRidge(0.18, theme.mid, 0.72, 90, sharp ? 0.6 : 0.1, 23);
    if (theme.decor === 'craters') {
      // Distant domes of the moon base
      this.drawRidge(0.3, shade(theme.mid, -0.1), 0.82, 30, 0, 37);
    }
  }

  private layerBase(f: number, frac: number): number {
    const shift = -this.cam.y * f * this.cam.zoom * 0.6;
    return this.h * frac + Math.max(-this.h * 0.25, Math.min(this.h * 0.25, shift));
  }

  private drawRidge(f: number, color: string, frac: number, amp: number, sharp: number, seed: number) {
    const { ctx, w, h } = this;
    const base = this.layerBase(f, frac);
    const off = this.cam.x * f * this.cam.zoom;
    const scale = Math.max(0.7, h / 700);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let sx = -20; sx <= w + 20; sx += 12) {
      const u = (sx + off) / (260 * scale);
      let n = Math.sin(u + seed) * 0.5 + Math.sin(u * 2.13 + seed * 1.7) * 0.3 + Math.sin(u * 4.7 + seed * 0.3) * 0.15;
      if (sharp > 0) n = n * (1 - sharp) + sharp * (1 - Math.abs(Math.sin(u * 1.3 + seed))) * 0.9;
      ctx.lineTo(sx, base - n * amp * scale - amp * 0.4 * scale);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  private drawSkyline(f: number, color: string, frac: number, tall: number, time: number, far: boolean) {
    const { ctx, w, h } = this;
    const base = this.layerBase(f, frac);
    const off = this.cam.x * f * this.cam.zoom;
    const bw = far ? 46 : 64;
    const first = Math.floor(off / bw) - 1;
    for (let i = first; i < first + w / bw + 3; i++) {
      const bh = (60 + hash1(i * 13 + (far ? 5 : 9)) * 170) * tall * Math.max(0.7, h / 700);
      const x = i * bw - off;
      ctx.fillStyle = color;
      ctx.fillRect(x, base - bh, bw - 4, h - base + bh);
      if (!far) {
        for (let wy = base - bh + 10; wy < base - 6; wy += 14) {
          for (let wx = x + 6; wx < x + bw - 12; wx += 12) {
            const lit = hash1(Math.floor(wx * 3 + wy * 7 + i)) > 0.62;
            if (!lit) continue;
            const flick = hash1(Math.floor(time * 0.5) + Math.floor(wx + wy)) > 0.97 ? 0.3 : 1;
            ctx.fillStyle = `rgba(255, 214, 120, ${0.55 * flick})`;
            ctx.fillRect(wx, wy, 5, 7);
          }
        }
      }
    }
    ctx.fillStyle = color;
    ctx.fillRect(0, base, w, h - base);
  }

  // ---------------------------------------------------------------- ground
  private groundPath(t: Terrain, x0: number, x1: number, yBottom: number): Path2D {
    const i0 = Math.max(0, Math.floor((x0 - t.x0) / t.step));
    const i1 = Math.min(t.ys.length - 1, Math.ceil((x1 - t.x0) / t.step));
    const p = new Path2D();
    p.moveTo(t.xAt(i0), yBottom + 2000);
    for (let i = i0; i <= i1; i++) p.lineTo(t.xAt(i), t.ys[i]);
    p.lineTo(t.xAt(i1), yBottom + 2000);
    p.closePath();
    return p;
  }

  private surfacePath(t: Terrain, x0: number, x1: number): Path2D {
    const i0 = Math.max(0, Math.floor((x0 - t.x0) / t.step));
    const i1 = Math.min(t.ys.length - 1, Math.ceil((x1 - t.x0) / t.step));
    const p = new Path2D();
    p.moveTo(t.xAt(i0), t.ys[i0]);
    for (let i = i0 + 1; i <= i1; i++) p.lineTo(t.xAt(i), t.ys[i]);
    return p;
  }

  private drawGround(t: Terrain, x0: number, x1: number, yBottom: number) {
    const { ctx, theme } = this;
    const path = this.groundPath(t, x0, x1, yBottom);
    ctx.fillStyle = theme.groundA;
    ctx.fill(path);
    ctx.save();
    ctx.translate(0, 46);
    ctx.fillStyle = theme.groundB;
    ctx.fill(path);
    ctx.translate(0, 110);
    ctx.fillStyle = theme.groundC;
    ctx.fill(path);
    ctx.restore();

    // Speckles for texture
    ctx.fillStyle = shade(theme.groundA, -0.12);
    const start = Math.floor(x0 / 40);
    for (let k = start; k < x1 / 40; k++) {
      const x = k * 40 + hash1(k) * 30;
      const y = t.heightAt(x) + 18 + hash1(k * 5) * 26;
      ctx.fillRect(x, y, 4 + hash1(k * 3) * 4, 3);
    }

    const surf = this.surfacePath(t, x0, x1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (theme.night) {
      ctx.save();
      ctx.shadowColor = theme.groundTop;
      ctx.shadowBlur = 18;
      ctx.strokeStyle = theme.groundTop;
      ctx.lineWidth = 5;
      ctx.stroke(surf);
      ctx.restore();
    } else {
      ctx.strokeStyle = shade(theme.groundTop, -0.25);
      ctx.lineWidth = 16;
      ctx.save();
      ctx.translate(0, 3);
      ctx.stroke(surf);
      ctx.restore();
      ctx.strokeStyle = theme.groundTop;
      ctx.lineWidth = 12;
      ctx.stroke(surf);
    }
  }

  private drawHazards(t: Terrain, x0: number, x1: number, time: number) {
    const { ctx, theme } = this;
    for (const p of t.pits) {
      if (p.x2 < x0 || p.x1 > x1) continue;
      const kind = theme.hazard;
      const color = kind === 'lava' ? '#ff5a12' : kind === 'acid' ? '#7cff3a' : kind === 'void' ? '#0a0a14' : '#2a8fe0';
      const top = kind === 'void' ? p.surfaceY - 40 : p.surfaceY;
      ctx.save();
      if (kind === 'lava' || kind === 'acid') {
        ctx.shadowColor = color;
        ctx.shadowBlur = 30;
      }
      const g = ctx.createLinearGradient(0, top, 0, p.floorY + 20);
      g.addColorStop(0, color);
      g.addColorStop(1, shade(color, -0.55));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(p.x1 - 10, p.floorY + 40);
      for (let x = p.x1 - 10; x <= p.x2 + 10; x += 8) {
        const wave = kind === 'void' ? 0 : Math.sin(x * 0.06 + time * 3) * 4 + Math.sin(x * 0.11 - time * 2) * 2;
        ctx.lineTo(x, top + wave);
      }
      ctx.lineTo(p.x2 + 10, p.floorY + 40);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (kind === 'lava' || kind === 'acid') {
        for (let i = 0; i < 4; i++) {
          const ph = (time * 0.7 + i * 0.27) % 1;
          const bx = p.x1 + ((i * 0.31 + 0.15) % 1) * (p.x2 - p.x1);
          ctx.fillStyle = hexA(shade(color, 0.4), 1 - ph);
          ctx.beginPath();
          ctx.arc(bx, top - ph * 10, 3 + ph * 4, 0, TAU);
          ctx.fill();
        }
      }
      // warning signs at the lip
      this.drawSign(p.x1 - 70, t.heightAt(p.x1 - 70));
    }
  }

  private drawSign(x: number, y: number) {
    const ctx = this.ctx;
    ctx.fillStyle = '#5a4a3a';
    ctx.fillRect(x - 2, y - 46, 4, 46);
    ctx.save();
    ctx.translate(x, y - 56);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffcc00';
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 2;
    ctx.fillRect(-12, -12, 24, 24);
    ctx.strokeRect(-12, -12, 24, 24);
    ctx.restore();
    ctx.fillStyle = '#222';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', x, y - 55);
  }

  // ---------------------------------------------------------------- decor
  private drawDecor(t: Terrain, x0: number, x1: number, time: number) {
    const slot = 150;
    const seed = this.level.seed;
    for (let k = Math.floor(x0 / slot) - 1; k <= x1 / slot + 1; k++) {
      const r = hash1(k * 31 + seed);
      if (r > 0.62) continue;
      const x = k * slot + hash1(k * 17 + seed) * 90;
      if (t.pitAt(x) || t.pitAt(x - 50) || t.pitAt(x + 50)) continue;
      if (Math.abs(x - t.finishX) < 120) continue;
      const y = t.heightAt(x) + 6;
      const s = 0.75 + hash1(k * 7 + seed) * 0.6;
      this.drawDecorItem(this.theme.decor, x, y, s, hash1(k * 101 + seed), time);
    }
  }

  private drawDecorItem(kind: DecorKind, x: number, y: number, s: number, v: number, time: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    switch (kind) {
      case 'trees': {
        ctx.fillStyle = '#6b4423';
        ctx.fillRect(-5, -60, 10, 60);
        const greens = ['#3f9e3a', '#4cb043', '#358a33'];
        circle(ctx, 0, -78, 30, greens[0]);
        circle(ctx, -20, -64, 22, greens[2]);
        circle(ctx, 20, -66, 22, greens[1]);
        circle(ctx, 4, -96, 20, greens[1]);
        if (v < 0.3) {
          for (let i = 0; i < 4; i++) circle(ctx, -14 + i * 9, -72 + (i % 2) * 14, 3.5, '#e8413a');
        }
        break;
      }
      case 'farm': {
        if (v < 0.25) {
          // barn
          ctx.fillStyle = '#b8322a';
          ctx.fillRect(-50, -70, 100, 70);
          ctx.fillStyle = '#7a1f1a';
          ctx.beginPath();
          ctx.moveTo(-58, -70);
          ctx.lineTo(0, -110);
          ctx.lineTo(58, -70);
          ctx.fill();
          ctx.fillStyle = '#f3e6c8';
          ctx.fillRect(-16, -46, 32, 46);
          ctx.strokeStyle = '#b8322a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-16, -46);
          ctx.lineTo(16, 0);
          ctx.moveTo(16, -46);
          ctx.lineTo(-16, 0);
          ctx.stroke();
        } else if (v < 0.65) {
          // hay bales
          for (let i = 0; i < 2; i++) {
            ctx.fillStyle = '#e6c25a';
            ctx.beginPath();
            ctx.ellipse(-16 + i * 30, -16, 18, 17, 0, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = '#c49a32';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(-16 + i * 30, -16, 10, 0, TAU);
            ctx.stroke();
          }
        } else {
          // fence
          ctx.fillStyle = '#8a6a48';
          for (let i = 0; i < 4; i++) ctx.fillRect(-45 + i * 30, -34, 6, 34);
          ctx.fillRect(-48, -28, 100, 5);
          ctx.fillRect(-48, -14, 100, 5);
        }
        break;
      }
      case 'cactus': {
        if (v < 0.6) {
          ctx.fillStyle = '#3e8f47';
          roundRect(ctx, -9, -90, 18, 90, 9);
          roundRect(ctx, -32, -62, 12, 32, 6);
          roundRect(ctx, -32, -36, 28, 11, 5);
          roundRect(ctx, 18, -74, 12, 30, 6);
          roundRect(ctx, 4, -50, 26, 11, 5);
          ctx.fillStyle = '#56aa5d';
          ctx.fillRect(-3, -84, 3, 80);
        } else {
          // skull & rocks
          ctx.fillStyle = '#c98f55';
          ctx.beginPath();
          ctx.ellipse(0, -8, 30, 16, 0, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = '#b07a44';
          ctx.beginPath();
          ctx.ellipse(26, -4, 16, 10, 0, Math.PI, 0);
          ctx.fill();
        }
        break;
      }
      case 'rocks': {
        ctx.fillStyle = v < 0.5 ? '#8c3d27' : '#a34b2f';
        ctx.beginPath();
        ctx.moveTo(-50, 0);
        ctx.lineTo(-40, -40 - v * 60);
        ctx.lineTo(-10, -52 - v * 70);
        ctx.lineTo(30, -46 - v * 50);
        ctx.lineTo(46, 0);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.fillRect(-36, -30 - v * 40, 70, 6);
        break;
      }
      case 'pines':
      case 'snowpines': {
        ctx.fillStyle = '#4b3220';
        ctx.fillRect(-5, -26, 10, 26);
        const snow = kind === 'snowpines';
        const col = snow ? '#2f5d4f' : v < 0.5 ? '#1f5e3a' : '#2a7043';
        for (let i = 0; i < 3; i++) {
          const yy = -20 - i * 30;
          const ww = 40 - i * 9;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(-ww, yy);
          ctx.lineTo(0, yy - 50);
          ctx.lineTo(ww, yy);
          ctx.fill();
          if (snow) {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(-ww * 0.45, yy - 28);
            ctx.lineTo(0, yy - 50);
            ctx.lineTo(ww * 0.45, yy - 28);
            ctx.quadraticCurveTo(0, yy - 22, -ww * 0.45, yy - 28);
            ctx.fill();
          }
        }
        break;
      }
      case 'reeds': {
        ctx.strokeStyle = '#5f7a2e';
        ctx.lineWidth = 3;
        for (let i = 0; i < 7; i++) {
          const sway = Math.sin(time * 1.5 + i + v * 10) * 4;
          const hh = 40 + ((i * 37) % 30);
          ctx.beginPath();
          ctx.moveTo(-18 + i * 6, 0);
          ctx.quadraticCurveTo(-18 + i * 6, -hh / 2, -18 + i * 6 + sway, -hh);
          ctx.stroke();
          if (i % 2 === 0) {
            ctx.fillStyle = '#6b4226';
            roundRect(ctx, -21 + i * 6 + sway, -hh - 2, 6, 16, 3);
          }
        }
        if (v < 0.3) {
          ctx.fillStyle = '#3a3020';
          ctx.fillRect(20, -50, 12, 50);
          ctx.fillRect(14, -54, 24, 6);
        }
        break;
      }
      case 'buildings': {
        // street lamp + occasional billboard
        ctx.fillStyle = '#2a2a3a';
        ctx.fillRect(-3, -110, 6, 110);
        ctx.fillRect(-3, -110, 30, 5);
        ctx.save();
        ctx.shadowColor = '#ffe9a8';
        ctx.shadowBlur = 25;
        circle(ctx, 24, -103, 6, '#fff3c8');
        ctx.restore();
        const g = ctx.createLinearGradient(24, -100, 24, 0);
        g.addColorStop(0, 'rgba(255,233,168,0.25)');
        g.addColorStop(1, 'rgba(255,233,168,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(18, -100);
        ctx.lineTo(-10, 0);
        ctx.lineTo(60, 0);
        ctx.lineTo(30, -100);
        ctx.fill();
        if (v < 0.35) {
          ctx.fillStyle = '#2a2a3a';
          ctx.fillRect(-70, -70, 6, 70);
          ctx.save();
          ctx.shadowColor = v < 0.17 ? '#00e5ff' : '#ff3fb3';
          ctx.shadowBlur = 20;
          ctx.strokeStyle = v < 0.17 ? '#00e5ff' : '#ff3fb3';
          ctx.lineWidth = 3;
          ctx.strokeRect(-110, -130, 86, 52);
          ctx.fillStyle = ctx.strokeStyle;
          ctx.font = 'bold 18px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(v < 0.17 ? 'MOTO' : 'RUSH', -67, -97);
          ctx.restore();
        }
        break;
      }
      case 'deadtrees': {
        if (v < 0.55) {
          ctx.strokeStyle = '#1a0f0c';
          ctx.lineCap = 'round';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(4, -70);
          ctx.stroke();
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(3, -40);
          ctx.lineTo(-22, -66);
          ctx.moveTo(4, -56);
          ctx.lineTo(26, -82);
          ctx.moveTo(-12, -54);
          ctx.lineTo(-14, -78);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#2a1a14';
          ctx.beginPath();
          ctx.ellipse(0, -6, 28, 18, 0, Math.PI, 0);
          ctx.fill();
          ctx.strokeStyle = `rgba(255,110,30,${0.6 + 0.4 * Math.sin(time * 3 + v * 20)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-14, -8);
          ctx.lineTo(-4, -16);
          ctx.lineTo(8, -10);
          ctx.stroke();
        }
        break;
      }
      case 'craters': {
        if (v < 0.2) {
          // dome
          ctx.fillStyle = '#c9d3e6';
          ctx.beginPath();
          ctx.arc(0, 0, 44, Math.PI, 0);
          ctx.fill();
          ctx.strokeStyle = '#8f9ab0';
          ctx.lineWidth = 2;
          for (let i = 1; i < 4; i++) {
            ctx.beginPath();
            ctx.arc(0, 0, 44, Math.PI + (i * Math.PI) / 4 - 0.01, Math.PI + (i * Math.PI) / 4 + 0.01);
            ctx.lineTo(0, 0);
            ctx.stroke();
          }
          circle(ctx, 0, -50, 4, Math.sin(time * 4) > 0 ? '#ff4040' : '#661010');
        } else if (v < 0.35) {
          // antenna
          ctx.strokeStyle = '#d8dce6';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-12, 0);
          ctx.lineTo(0, -60);
          ctx.lineTo(12, 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(0, -66, 18, 8, -0.5, 0, TAU);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#6f727c';
          ctx.beginPath();
          ctx.ellipse(0, -2, 22 + v * 14, 8, 0, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = '#5a5d66';
          ctx.beginPath();
          ctx.ellipse(0, -2, 14 + v * 8, 4, 0, Math.PI, 0);
          ctx.fill();
        }
        break;
      }
      case 'palms': {
        const sway = Math.sin(time * 2 + v * 9) * 0.12;
        ctx.strokeStyle = '#7a5a36';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(10, -50, 22, -100);
        ctx.stroke();
        ctx.save();
        ctx.translate(22, -100);
        ctx.rotate(sway);
        ctx.strokeStyle = '#2f7a3e';
        ctx.lineWidth = 6;
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + (i - 2.5) * 0.6;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(Math.cos(a) * 30, Math.sin(a) * 30 - 6, Math.cos(a) * 46, Math.sin(a) * 46 + 18);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case 'crystals': {
        const cols = ['#5ef0ff', '#ff5ee6', '#9b7bff'];
        ctx.save();
        ctx.shadowColor = cols[Math.floor(v * 3)];
        ctx.shadowBlur = 16 + 8 * Math.sin(time * 2 + v * 10);
        for (let i = 0; i < 3; i++) {
          const c = cols[(Math.floor(v * 3) + i) % 3];
          const hh = 40 + ((i * 29 + v * 50) % 50);
          ctx.fillStyle = hexA(c, 0.85);
          ctx.beginPath();
          const bx = -20 + i * 18;
          ctx.moveTo(bx - 8, 0);
          ctx.lineTo(bx - 4 + (i - 1) * 6, -hh);
          ctx.lineTo(bx + 6 + (i - 1) * 6, -hh + 8);
          ctx.lineTo(bx + 8, 0);
          ctx.fill();
        }
        ctx.restore();
        break;
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- objects
  private drawCheckpoints(world: World, x0: number, x1: number, time: number) {
    const ctx = this.ctx;
    for (const c of world.terrain.checkpoints) {
      if (c.x < x0 - 50 || c.x > x1 + 50) continue;
      const y = world.terrain.heightAt(c.x);
      ctx.fillStyle = '#e8e8e8';
      ctx.fillRect(c.x - 2, y - 110, 4, 110);
      const col = c.reached ? '#2ecc71' : '#f1c40f';
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(c.x + 2, y - 110);
      for (let i = 0; i <= 6; i++) {
        const fx = c.x + 2 + i * 8;
        ctx.lineTo(fx, y - 110 + Math.sin(time * 6 + i * 0.8) * (i * 0.8));
      }
      for (let i = 6; i >= 0; i--) {
        const fx = c.x + 2 + i * 8;
        ctx.lineTo(fx, y - 80 + Math.sin(time * 6 + i * 0.8) * (i * 0.8));
      }
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CP', c.x + 26, y - 90);
    }
  }

  private drawFinish(t: Terrain, x0: number, x1: number, time: number) {
    const fx = t.finishX;
    if (fx < x0 - 200 || fx > x1 + 200) return;
    const ctx = this.ctx;
    const y = t.heightAt(fx);
    ctx.fillStyle = '#ddd';
    ctx.fillRect(fx - 64, y - 170, 8, 170);
    ctx.fillRect(fx + 56, y - 170, 8, 170);
    const sq = 12;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 10; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
        ctx.fillRect(fx - 60 + c * sq, y - 200 + r * sq + Math.sin(time * 3 + c * 0.5) * 2, sq, sq);
      }
    }
    ctx.fillStyle = '#ffcc00';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', fx, y - 210);
    // checkered strip on the ground
    for (let c = 0; c < 6; c++) {
      ctx.fillStyle = c % 2 ? '#111' : '#fff';
      ctx.fillRect(fx - 4, y - 6 + c * 4, 8, 4);
    }
  }

  private drawPickups(t: Terrain, x0: number, x1: number, time: number) {
    const ctx = this.ctx;
    for (const p of t.pickups) {
      if (p.taken || p.x < x0 || p.x > x1) continue;
      const bob = Math.sin(time * 3 + p.phase) * 3;
      if (p.kind === 'coin') {
        const sx = Math.abs(Math.cos(time * 3 + p.phase));
        ctx.save();
        ctx.translate(p.x, p.y + bob);
        ctx.scale(Math.max(0.15, sx), 1);
        circle(ctx, 0, 0, 12, '#b8860b');
        circle(ctx, 0, 0, 10, '#ffd23f');
        ctx.fillStyle = '#e0a800';
        ctx.fillRect(-2, -6, 4, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillRect(-6, -7, 3, 5);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y + bob);
        ctx.shadowColor = '#ff3b3b';
        ctx.shadowBlur = 12 + 6 * Math.sin(time * 4);
        ctx.fillStyle = '#d92b2b';
        roundRect(ctx, -13, -16, 26, 32, 4);
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#9e1c1c';
        ctx.fillRect(-6, -22, 10, 7);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('F', 0, 2);
        ctx.restore();
      }
    }
  }

  private drawHeadlight(b: BikeLike) {
    if (b.crashed) return;
    const ctx = this.ctx;
    const ux = (b.F.x - b.R.x) / 72, uy = (b.F.y - b.R.y) / 72;
    const vx = uy, vy = -ux;
    const lx = (b.R.x + b.F.x) / 2 + ux * 34 + vx * 40;
    const ly = (b.R.y + b.F.y) / 2 + uy * 34 + vy * 40;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const len = 420;
    const g = ctx.createRadialGradient(lx, ly, 10, lx, ly, len);
    g.addColorStop(0, 'rgba(255,240,190,0.35)');
    g.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    const a = Math.atan2(uy, ux) + 0.12;
    ctx.arc(lx, ly, len, a - 0.32, a + 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawBike(ctx: CanvasRenderingContext2D, b: BikeLike) {
    const C = BIKE_COLORS;
    const wb = Math.hypot(b.F.x - b.R.x, b.F.y - b.R.y) || 72;
    const ux = (b.F.x - b.R.x) / wb, uy = (b.F.y - b.R.y) / wb;
    const vx = uy, vy = -ux;
    const mx = (b.R.x + b.F.x) / 2, my = (b.R.y + b.F.y) / 2;
    const comp = b.crashed ? 0 : Math.max(-6, Math.min(12, b.compression()));
    const off = -comp * 0.6;
    const L = (u: number, v: number): [number, number] => [mx + ux * u + vx * (v + off), my + uy * u + vy * (v + off)];
    const poly = (pts: [number, number][], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      pts.forEach(([u, v], i) => {
        const [x, y] = L(u, v);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
    };
    const line = (a: [number, number], c: [number, number], color: string, w: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // rider's far-side leg & arm drawn first (darker)
    const riderParts = this.riderPose(b, L, ux, uy);
    if (riderParts) {
      ctx.globalAlpha = 1;
      this.limb(ctx, riderParts.hip, riderParts.knee, riderParts.foot, C.suitDark, 8);
    }

    // swingarm & fork
    line([b.R.x, b.R.y], L(-4, 16), C.metal, 6);
    line([b.F.x, b.F.y], L(22, 40), C.metal, 6);
    line([b.F.x, b.F.y], L(20, 38), '#8a929e', 3);

    this.wheel(ctx, b.R.x, b.R.y, b.wheelAngR);
    this.wheel(ctx, b.F.x, b.F.y, b.wheelAngF);

    // exhaust
    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = 5;
    ctx.beginPath();
    let p = L(6, 16);
    ctx.moveTo(p[0], p[1]);
    p = L(-14, 22);
    ctx.lineTo(p[0], p[1]);
    p = L(-40, 30);
    ctx.lineTo(p[0], p[1]);
    ctx.stroke();

    poly([[-10, 22], [8, 26], [12, 12], [-6, 8]], '#3a3f4a');
    poly([[-50, 34], [-26, 38], [-22, 31], [-46, 30]], C.primary);
    poly([[-22, 34], [-2, 35], [-5, 22], [-18, 24]], C.primaryLight);
    poly([[-30, 39], [2, 43], [4, 38], [-28, 34]], C.dark);
    poly([[0, 41], [20, 45], [25, 38], [12, 29], [-3, 32]], C.primary);
    poly([[22, 41], [30, 45], [33, 34], [24, 32]], '#ffffff');
    poly([[30, 25], [52, 21], [54, 24], [36, 29]], C.primary);
    line(L(22, 42), L(15, 52), C.dark, 4);

    if (riderParts) this.drawRider(ctx, riderParts, b);
    else this.drawRider(ctx, this.thrownPose(b), b);
  }

  private wheel(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number) {
    circle(ctx, x, y, WHEEL_R, '#15171c');
    ctx.strokeStyle = '#2b2f38';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(x, y, WHEEL_R - 1.5, ang, ang + TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    circle(ctx, x, y, WHEEL_R - 5, '#5a6270');
    circle(ctx, x, y, WHEEL_R - 7, '#2a2e36');
    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const a = ang + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * (WHEEL_R - 6), y + Math.sin(a) * (WHEEL_R - 6));
      ctx.stroke();
    }
    circle(ctx, x, y, 3.5, '#c8ced6');
  }

  private riderPose(b: BikeLike, L: (u: number, v: number) => [number, number], ux: number, uy: number) {
    if (b.crashed) return null;
    const hip: [number, number] = [b.B.x, b.B.y];
    const head: [number, number] = [b.H.x, b.H.y];
    const neck: [number, number] = [head[0] + (hip[0] - head[0]) * 0.3, head[1] + (hip[1] - head[1]) * 0.3];
    const shoulder: [number, number] = [neck[0] + (hip[0] - neck[0]) * 0.1, neck[1] + (hip[1] - neck[1]) * 0.1];
    const foot = L(-6, 15);
    const hand = L(15, 51);
    const knee = ik(hip, foot, 22, 22, ux, uy, 1);
    const elbow = ik(shoulder, hand, 16, 16, ux, uy, -1);
    return { hip, head, neck, shoulder, foot, hand, knee, elbow };
  }

  private thrownPose(b: BikeLike) {
    const hip: [number, number] = [b.B.x, b.B.y];
    const head: [number, number] = [b.H.x, b.H.y];
    const dx = hip[0] - head[0], dy = hip[1] - head[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len, ny = dy / len;
    const neck: [number, number] = [head[0] + dx * 0.3, head[1] + dy * 0.3];
    const shoulder: [number, number] = [neck[0] + dx * 0.1, neck[1] + dy * 0.1];
    const rot = (x: number, y: number, a: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    const fd = rot(nx, ny, 0.5);
    const hd = rot(nx, ny, -0.9);
    const foot: [number, number] = [hip[0] + fd[0] * 40, hip[1] + fd[1] * 40];
    const hand: [number, number] = [shoulder[0] + hd[0] * 28, shoulder[1] + hd[1] * 28];
    const knee: [number, number] = [(hip[0] + foot[0]) / 2 - ny * 6, (hip[1] + foot[1]) / 2 + nx * 6];
    const elbow: [number, number] = [(shoulder[0] + hand[0]) / 2 + ny * 5, (shoulder[1] + hand[1]) / 2 - nx * 5];
    return { hip, head, neck, shoulder, foot, hand, knee, elbow };
  }

  private limb(ctx: CanvasRenderingContext2D, a: [number, number], j: [number, number], c: [number, number], color: string, w: number) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(j[0], j[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.stroke();
  }

  private drawRider(ctx: CanvasRenderingContext2D, r: ReturnType<Renderer['thrownPose']>, b: BikeLike) {
    const C = BIKE_COLORS;
    // leg (near side)
    this.limb(ctx, r.hip, r.knee, r.foot, C.suit, 9);
    circle(ctx, r.foot[0], r.foot[1], 4.5, '#111');
    // torso
    ctx.strokeStyle = C.suit;
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(r.hip[0], r.hip[1]);
    ctx.lineTo(r.neck[0], r.neck[1]);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(r.hip[0] + (r.neck[0] - r.hip[0]) * 0.2, r.hip[1] + (r.neck[1] - r.hip[1]) * 0.2);
    ctx.lineTo(r.hip[0] + (r.neck[0] - r.hip[0]) * 0.85, r.hip[1] + (r.neck[1] - r.hip[1]) * 0.85);
    ctx.stroke();
    // arm
    this.limb(ctx, r.shoulder, r.elbow, r.hand, C.suitDark, 7);
    circle(ctx, r.hand[0], r.hand[1], 4, '#111');
    // helmet
    const ang = Math.atan2(r.head[1] - r.neck[1], r.head[0] - r.neck[0]) + Math.PI / 2;
    ctx.save();
    ctx.translate(r.head[0], r.head[1]);
    ctx.rotate(ang);
    circle(ctx, 0, 0, 11, C.helmet);
    ctx.fillStyle = C.stripe;
    ctx.fillRect(-11, -3, 22, 4);
    ctx.fillStyle = C.visor;
    ctx.beginPath();
    ctx.ellipse(6, 1, 6, 5, 0, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.fillStyle = C.helmet;
    ctx.beginPath();
    ctx.moveTo(4, -9);
    ctx.lineTo(16, -6);
    ctx.lineTo(8, -4);
    ctx.fill();
    ctx.restore();
    void b;
  }

  // ---------------------------------------------------------------- fx
  private drawParticles(particles: Particles) {
    const ctx = this.ctx;
    for (const p of particles.list) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'text') {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.font = `900 ${p.size}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 3;
        ctx.strokeText(p.text ?? '', p.x, p.y);
        ctx.fillText(p.text ?? '', p.x, p.y);
        continue;
      }
      ctx.globalAlpha = p.kind === 'dust' ? a * 0.6 : a;
      ctx.fillStyle = p.color;
      if (p.kind === 'spark' || p.kind === 'star') {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'dust' ? 1.6 - a * 0.6 : 1), 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawWeather(time: number) {
    const { ctx, w, h, theme } = this;
    const wx = this.cam.x * this.cam.zoom;
    switch (theme.weather) {
      case 'snow':
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (const f of this.weather) {
          const x = mod(f.x * w * 1.2 - wx * 0.6 * f.s + Math.sin(time + f.v * 10) * 20, w);
          const y = mod(f.y * h + time * 60 * f.s, h);
          ctx.beginPath();
          ctx.arc(x, y, 1.5 + f.s * 2, 0, TAU);
          ctx.fill();
        }
        break;
      case 'rain':
        ctx.strokeStyle = 'rgba(200,220,255,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (const f of this.weather) {
          const x = mod(f.x * w * 1.3 - wx * 0.8 - time * 200, w + 40);
          const y = mod(f.y * h + time * 900 * f.s, h + 40) - 20;
          ctx.moveTo(x, y);
          ctx.lineTo(x - 6, y + 18);
        }
        ctx.stroke();
        if (Math.sin(time * 0.7) > 0.995) {
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.fillRect(0, 0, w, h);
        }
        break;
      case 'embers':
        for (const f of this.weather.slice(0, 70)) {
          const x = mod(f.x * w - wx * 0.5 * f.s + Math.sin(time * 2 + f.v * 6) * 15, w);
          const y = mod(f.y * h - time * 50 * f.s, h);
          ctx.fillStyle = `rgba(255,${120 + Math.floor(f.v * 100)},40,${0.5 + 0.5 * Math.sin(time * 5 + f.v * 20)})`;
          ctx.fillRect(x, y, 2 + f.s * 2, 2 + f.s * 2);
        }
        break;
      case 'dust':
        ctx.fillStyle = 'rgba(240,210,160,0.35)';
        for (const f of this.weather.slice(0, 60)) {
          const x = mod(f.x * w - wx * 0.9 * f.s - time * 120 * f.s, w);
          const y = mod(f.y * h + Math.sin(time + f.v * 9) * 10, h);
          ctx.fillRect(x, y, 3 * f.s, 1.5);
        }
        break;
      case 'leaves':
        for (const f of this.weather.slice(0, 26)) {
          const x = mod(f.x * w - wx * 0.7 * f.s - time * 40, w);
          const y = mod(f.y * h + time * 40 * f.s, h);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(time * 2 + f.v * 10);
          ctx.fillStyle = f.v < 0.5 ? 'rgba(230,140,40,0.8)' : 'rgba(200,80,30,0.8)';
          ctx.beginPath();
          ctx.ellipse(0, 0, 5, 2.5, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        break;
    }
  }
}

// ------------------------------------------------------------------ helpers
function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function mod(a: number, n: number) {
  return ((a % n) + n) % n;
}

/** Two-bone IK. Picks the bend whose joint lies toward ±u (forward/back of the bike). */
function ik(a: [number, number], c: [number, number], l1: number, l2: number, ux: number, uy: number, prefer: number): [number, number] {
  const dx = c[0] - a[0], dy = c[1] - a[1];
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const base = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d || 1)));
  const ang = Math.acos(cosA);
  const j1: [number, number] = [a[0] + Math.cos(base + ang) * l1, a[1] + Math.sin(base + ang) * l1];
  const j2: [number, number] = [a[0] + Math.cos(base - ang) * l1, a[1] + Math.sin(base - ang) * l1];
  const s1 = (j1[0] - a[0]) * ux + (j1[1] - a[1]) * uy;
  const s2 = (j2[0] - a[0]) * ux + (j2[1] - a[1]) * uy;
  return (s1 - s2) * prefer > 0 ? j1 : j2;
}

export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}
