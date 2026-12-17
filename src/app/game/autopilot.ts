import { InputState } from './types';
import { World } from './world';

/**
 * A simple rider AI: keeps the bike parallel to the ground, lines up landings
 * while airborne and modulates the throttle on rough sections. Drives the menu
 * background demo and the automated level playtests.
 */
export function autopilot(world: World, out: InputState, aggression = 1): InputState {
  const b = world.bike;
  const t = world.terrain;
  const angle = b.angle();
  const vx = (b.R.vx + b.F.vx) / 2;
  const vy = (b.R.vy + b.F.vy) / 2;
  const grounded = !!(b.rearC || b.frontC);
  const x = (b.R.x + b.F.x) / 2;

  let target: number;
  if (grounded) {
    target = t.avgSlope(x + 20, 40);
  } else {
    // Predict roughly where we'll land and match that slope.
    let px = x, py = (b.R.y + b.F.y) / 2, pvy = vy;
    for (let i = 0; i < 60; i++) {
      px += vx * 0.02;
      pvy += world.level.gravity * 0.02;
      py += pvy * 0.02;
      if (py > t.heightAt(px) - 20) break;
    }
    target = t.avgSlope(px, 50);
  }

  const omega = b.angularVelocity();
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
