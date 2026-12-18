import { InputState } from './types';
import { World } from './world';

/**
 * A simple rider AI: keeps the bike parallel to the ground, lines up landings
 * while airborne and modulates the throttle on rough sections. Drives the menu
 * background demo and the automated level playtests.
 */
interface StuntState {
  active: boolean;
  done: boolean;
  rot: number;
  last: number;
}
const stuntStates = new WeakMap<World, StuntState>();

export function autopilot(world: World, out: InputState, aggression = 1, stunts = false): InputState {
  const b = world.bike;
  const t = world.terrain;
  const angle = b.angle();
  const vx = (b.R.vx + b.F.vx) / 2;
  const vy = (b.R.vy + b.F.vy) / 2;
  const grounded = !!(b.rearC || b.frontC);
  const x = (b.R.x + b.F.x) / 2;

  let target: number;
  let airLeft = 0;
  if (grounded) {
    target = t.avgSlope(x + 20, 40);
  } else {
    // Predict roughly where we'll land and match that slope.
    let px = x, py = (b.R.y + b.F.y) / 2, pvy = vy;
    for (let i = 0; i < 150; i++) {
      airLeft = i * 0.02;
      px += vx * 0.02;
      pvy += world.level.gravity * 0.02;
      py += pvy * 0.02;
      if (py > t.heightAt(px) - 20) break;
    }
    target = t.avgSlope(px, 50);
  }

  const omega = b.angularVelocity();
  if (stunts) {
    let st = stuntStates.get(world);
    if (!st) stuntStates.set(world, (st = { active: false, done: false, rot: 0, last: angle }));
    if (grounded) {
      st.active = st.done = false;
    } else {
      if (!st.active && !st.done && airLeft > 1.35 && vy < 0) {
        st.active = true;
        st.rot = 0;
        st.last = angle;
      }
      if (st.active) {
        let da = angle - st.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        st.last = angle;
        st.rot += da;
        // keep spinning until the remaining rotation equals the distance needed to stop
        const omega = b.angularVelocity();
        const stopDist = (omega * omega) / (2 * world.stats.leanPower) + 0.25;
        if (Math.PI * 2 + st.rot > stopDist) {
          out.leanBack = true;
          out.leanFwd = false;
          out.throttle = false;
          out.brake = false;
          return out;
        }
        st.active = false;
        st.done = true;
      }
    }
  }

  const err = angle + omega * (grounded ? 0.1 : 0.22) - target;
  const dead = grounded ? 0.12 : 0.08;
  out.leanBack = err > dead;
  out.leanFwd = err < -dead - (grounded ? 0.08 : 0);

  // Slow down for rough ground: sum slope changes over the next stretch.
  let rough = 0;
  let prev = t.slopeAt(x);
  for (let k = 1; k <= 12; k++) {
    const s = t.slopeAt(x + k * 32);
    rough += Math.min(0.35, Math.abs(s - prev));
    prev = s;
  }
  let pitAhead = false;
  for (let k = 0; k <= 12 && !pitAhead; k++) pitAhead = t.pitAt(x + k * 40) !== null;
  const limit = (pitAhead ? 2000 : Math.max(300, 520 + 260 * aggression - rough * 220)) * (world.level.grip < 0.8 ? 0.85 : 1);
  out.throttle = grounded ? vx < limit && err > -0.35 : false;
  out.brake = grounded && vx > limit + 120;
  return out;
}
