// Headless playtest: runs the autopilot through every level and reports results.
import { LEVELS } from '../src/app/game/levels';
import { buildTerrain } from '../src/app/game/terrain';
import { World, bikeStatsFor } from '../src/app/game/world';
import { autopilot } from '../src/app/game/autopilot';
import { emptyInput } from '../src/app/game/types';

let failed = 0;
const upg = Number(process.env.UPG ?? 0);
const stats = bikeStatsFor({ engine: upg, tires: upg, suspension: upg, fuel: upg });
for (const level of LEVELS) {
  const terrain = buildTerrain(level);
  const world = new World(level, terrain, stats);
  const input = emptyInput();
  const h = 1 / 240;
  let steps = 0;
  const crashesAt: number[] = [];
  while (world.state !== 'finished' && world.time < 400 && steps < 240 * 600) {
    autopilot(world, input);
    world.step(h, input);
    steps++;
    if (world.state === 'crashed' && world.stateTime > 1) { crashesAt.push(Math.round(world.bike.R.x)); world.respawn(); }
    if (world.state === 'nofuel') { crashesAt.push(-Math.round(world.bike.R.x)); world.fuel = 10; world.state = 'running'; }
    world.events.length = 0;
  }
  if (world.state !== 'finished') failed++;
  const coinsTotal = terrain.pickups.filter(p => p.kind === 'coin').length;
  console.log(`L${level.id} ${level.name.padEnd(16)} len=${terrain.finishX} state=${world.state} time=${world.time.toFixed(1)} crashes=${world.crashes} coins=${world.coins}/${coinsTotal} flips=${world.flips} pits=${terrain.pits.length} minY=${Math.min(...terrain.ys).toFixed(0)} maxY=${Math.max(...terrain.ys).toFixed(0)} crashX=${crashesAt.slice(0,8).join(',')}`);
}

if (failed) {
  console.error(`${failed} level(s) could not be completed by the autopilot`);
  process.exit(1);
}
console.log('All levels completable.');
