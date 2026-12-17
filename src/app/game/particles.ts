export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  gravity: number;
  kind: 'dust' | 'spark' | 'star' | 'drop' | 'text';
  text?: string;
}

const MAX = 500;

export class Particles {
  readonly list: Particle[] = [];

  spawn(p: Partial<Particle> & { x: number; y: number }) {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push({
      vx: 0, vy: 0, life: 0.6, max: p.life ?? 0.6, size: 4, color: '#fff', gravity: 0, kind: 'dust', ...p,
    });
  }

  burst(x: number, y: number, n: number, opts: Partial<Particle> & { speed?: number; spread?: number; dir?: number }) {
    const speed = opts.speed ?? 200;
    const spread = opts.spread ?? Math.PI * 2;
    const dir = opts.dir ?? -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * spread;
      const s = speed * (0.4 + Math.random() * 0.8);
      const life = (opts.life ?? 0.6) * (0.6 + Math.random() * 0.6);
      this.spawn({
        ...opts,
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        max: life,
        size: (opts.size ?? 4) * (0.6 + Math.random() * 0.8),
      });
    }
  }

  update(dt: number) {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) {
        l.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      const drag = p.kind === 'dust' ? 1 - 2.2 * dt : 1 - 0.4 * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  clear() {
    this.list.length = 0;
  }
}
