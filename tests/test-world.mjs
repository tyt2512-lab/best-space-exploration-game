// Self-test for Astra Drift's world rules (Node, no browser): run with
// `node tests/test-world.mjs` from the repository root. The world module is
// DOM-free, so the real rules run here exactly as the browser runs them.
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_REVEAL, EVENT_SURVEY, nearestUnsurveyed } from '../game/src/world.js';
import { MISSION_SECONDS, STEP } from '../game/src/config.js';

let passed = 0;
let failed = 0;
function check(name, condition) {
  if (condition) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}`);
  }
}

function fresh() {
  return createWorld(createRandom(1));
}

function steps(world, count, input) {
  let events = 0;
  for (let index = 0; index < count; index += 1) events |= world.step(STEP, input, false);
  return events;
}

const idle = { tx: 0, ty: 0, scan: false, ping: false };
const scan = { tx: 0, ty: 0, scan: true, ping: false };

function parkAt(world, site, gap) {
  world.state.ship.x = site.x;
  world.state.ship.y = site.y - site.r - gap;
  world.state.ship.vx = 0;
  world.state.ship.vy = 0;
}

function surveySite(world, site) {
  parkAt(world, site, 40);
  return steps(world, Math.ceil(3 / STEP), scan);
}

// 1. The belt: 11 sites, 9 visible and 2 hidden anomalies.
{
  const world = fresh();
  check('11 sites, 9 revealed, 2 hidden', world.state.sites.length === 11
    && world.state.sites.filter((s) => s.revealed).length === 9
    && world.state.sites.filter((s) => s.hidden).length === 2);
}

// 2. The skiff starts docked at Haven with full tanks and hull.
{
  const world = fresh();
  const { ship } = world.state;
  check('ship starts at Haven, fuel 100, hull 3, 180s',
    ship.x === 150 && ship.y === 362 && world.state.fuel === 100
    && world.state.hull === 3 && world.state.timeLeft === MISSION_SECONDS);
}

// 3. Thrust accelerates the ship and burns fuel.
{
  const world = fresh();
  steps(world, 60, { tx: 1, ty: 0, scan: false, ping: false });
  check('thrust moves the ship and burns fuel',
    world.state.ship.vx > 100 && world.state.ship.x > 150 && world.state.fuel < 100);
}

// 4. No thrust, the ship drifts and slows instead of stopping dead.
{
  const world = fresh();
  steps(world, 30, { tx: 1, ty: 0, scan: false, ping: false });
  const fast = Math.hypot(world.state.ship.vx, world.state.ship.vy);
  steps(world, 120, idle);
  const slow = Math.hypot(world.state.ship.vx, world.state.ship.vy);
  check('drift decays without thrust', fast > 100 && slow < fast && slow > 0);
}

// 5. Holding scan beside a site surveys it: value, cargo, log.
{
  const world = fresh();
  const site = world.state.sites.find((s) => s.id === 'glass');
  const events = surveySite(world, site);
  check('scan surveys Glass Reef (+55 value, +27u)',
    site.surveyed && world.state.score === 55 && world.state.cargo === 27
    && world.state.surveyed === 1 && (events & EVENT_SURVEY) !== 0
    && world.state.log.some((entry) => entry.text.includes('Glass Reef')));
}

// 6. Scan does nothing out of reach.
{
  const world = fresh();
  world.state.ship.x = 640;
  world.state.ship.y = 600;
  world.state.ship.vx = 0;
  world.state.ship.vy = 0;
  steps(world, 120, scan);
  check('no survey out of range', world.state.score === 0 && world.state.surveyed === 0);
}

// 7. Scan progress decays when the beam is released.
{
  const world = fresh();
  const site = world.state.sites.find((s) => s.id === 'cinder');
  parkAt(world, site, 40);
  steps(world, 60, scan);
  const mid = site.progress;
  steps(world, 120, idle);
  check('scan progress decays off-beam', mid > 0.3 && site.progress < mid);
}

// 8. Sitting slow at Haven Dock refuels the tanks.
{
  const world = fresh();
  world.state.fuel = 20;
  world.state.ship.x = 112;
  world.state.ship.y = 362;
  steps(world, 120, idle);
  check('refuel at Haven Dock', world.state.fuel > 50 && world.state.refuelling);
}

// 9. An asteroid hit costs a hull plate and grants a breather.
{
  const world = fresh();
  const rock = world.state.asteroids[0];
  rock.x = world.state.ship.x;
  rock.y = world.state.ship.y;
  rock.vx = 0;
  rock.vy = 0;
  const events = world.step(STEP, idle, false);
  check('asteroid hit costs 1 hull, invulnerable after',
    world.state.hull === 2 && world.state.invulnerable > 0 && (events & EVENT_HIT) !== 0);
}

// 10. Two surveys reveal the Whisper Signal.
{
  const world = fresh();
  surveySite(world, world.state.sites.find((s) => s.id === 'cinder'));
  const events = surveySite(world, world.state.sites.find((s) => s.id === 'glass'));
  const whisper = world.state.sites.find((s) => s.id === 'whisper');
  check('2 surveys reveal Whisper Signal',
    whisper.revealed && (events & EVENT_REVEAL) !== 0
    && world.state.log.some((entry) => entry.text.includes('Whisper Signal')));
}

// 11. Four surveys reveal the Derelict Ark.
{
  const world = fresh();
  for (const id of ['cinder', 'glass', 'mossfall', 'ochre']) {
    surveySite(world, world.state.sites.find((s) => s.id === id));
  }
  check('4 surveys reveal Derelict Ark',
    world.state.sites.find((s) => s.id === 'ark').revealed);
}

// 12. The clock running out ends the mission.
{
  const world = fresh();
  world.state.timeLeft = 0.5;
  const events = steps(world, 60, idle);
  check('time out ends mission', world.state.over === 'time' && (events & EVENT_OVER) !== 0);
}

// 13. The last hull plate ends the mission.
{
  const world = fresh();
  world.state.hull = 1;
  const rock = world.state.asteroids[0];
  rock.x = world.state.ship.x;
  rock.y = world.state.ship.y;
  rock.vx = 0;
  rock.vy = 0;
  const events = world.step(STEP, idle, false);
  check('hull 0 ends mission', world.state.over === 'hull' && (events & EVENT_OVER) !== 0);
}

// 14. Same seed, same belt: two worlds agree after 600 identical steps.
{
  const a = fresh();
  const b = fresh();
  const input = { tx: 0.6, ty: -0.4, scan: false, ping: false };
  steps(a, 600, input);
  steps(b, 600, input);
  const same = JSON.stringify(a.state.asteroids) === JSON.stringify(b.state.asteroids)
    && a.state.ship.x === b.state.ship.x && a.state.ship.y === b.state.ship.y;
  check('deterministic: same seed, same flight', same);
}

// 15. The survey log never grows past its cap.
{
  const world = fresh();
  for (const id of ['cinder', 'glass', 'mossfall', 'ochre', 'glacier', 'tempest', 'ashen']) {
    surveySite(world, world.state.sites.find((s) => s.id === id));
  }
  check('log capped at 8 entries', world.state.log.length <= 8 && world.state.surveyed === 7);
}

// 16. nearestUnsurveyed points at a real remaining site.
{
  const world = fresh();
  surveySite(world, world.state.sites.find((s) => s.id === 'cinder'));
  const next = nearestUnsurveyed(world.state);
  check('nearest unsurveyed is a real site', next !== null && !next.surveyed && !next.station);
}

// 17. Surveying all 9 sites ends the mission as a win, on the spot.
{
  const world = fresh();
  for (const id of ['cinder', 'glass', 'mossfall', 'ochre', 'glacier', 'tempest', 'ashen']) {
    surveySite(world, world.state.sites.find((s) => s.id === id));
  }
  const whisper = world.state.sites.find((s) => s.id === 'whisper');
  const ark = world.state.sites.find((s) => s.id === 'ark');
  const events = surveySite(world, whisper) | surveySite(world, ark);
  check('9 surveys end the mission complete (735, 367u)',
    world.state.over === 'complete' && (events & EVENT_OVER) !== 0
    && world.state.score === 735 && world.state.cargo === 367 && world.state.surveyed === 9);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;
