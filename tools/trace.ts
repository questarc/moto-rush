import { LEVELS } from '../src/app/game/levels';
import { buildTerrain } from '../src/app/game/terrain';
import { World, bikeStatsFor } from '../src/app/game/world';
import { autopilot } from '../src/app/game/autopilot';
import { emptyInput } from '../src/app/game/types';
const id = Number(process.argv[2]); const from = Number(process.argv[3]); const to = Number(process.argv[4]);
const level = LEVELS.find(l => l.id === id)!;
const terrain = buildTerrain(level);
for (let x = from; x <= to; x += 32) process.stdout.write(`${x}:${terrain.heightAt(x).toFixed(0)} `);
console.log('\npits', JSON.stringify(terrain.pits));
const world = new World(level, terrain, bikeStatsFor({engine:0,tires:0,suspension:0,fuel:0}));
const input = emptyInput(); let s = 0;
while (world.state === 'running' && world.time < 120) {
  autopilot(world, input); world.step(1/240, input); s++;
  const b = world.bike;
  if (b.R.x > from && s % 12 === 0) console.log(`t=${world.time.toFixed(2)} x=${b.R.x.toFixed(0)} y=${b.R.y.toFixed(0)} ang=${b.angle().toFixed(2)} vx=${b.R.vx.toFixed(0)} vy=${b.R.vy.toFixed(0)} g=${b.rearC?'R':'-'}${b.frontC?'F':'-'} in=${input.throttle?'T':''}${input.brake?'B':''}${input.leanBack?'<':''}${input.leanFwd?'>':''} fuel=${world.fuel.toFixed(1)}`);
  for (const e of world.events) if (e.type!=='coin') console.log('EV', JSON.stringify(e)); world.events.length = 0;
}
console.log(world.state);
