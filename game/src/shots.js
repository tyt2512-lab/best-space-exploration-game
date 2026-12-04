// The screenshot scenes behind ?shot=start|play|survey|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot (head for the nearest unsurveyed site, brake as it gets
// close, refuel when the tanks run low, hold the scan beam in range), so the
// frame is what a short game really looks like and the same seed always gives
// the same frame.
import { FIELD, SHIP, STEP } from './config.js';
import { EVENT_OVER, nearestStation, nearestUnsurveyed } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 32;
const SURVEY_SECONDS = 78;
const END_LIMIT_SECONDS = 600;

/** Thrust toward a desired velocity: accelerate until the ship moves that way. */
function steerVelocity(state, wantVx, wantVy) {
  const ship = state.ship;
  const ax = wantVx - ship.vx;
  const ay = wantVy - ship.vy;
  const len = Math.hypot(ax, ay);
  if (len < 12) return { tx: 0, ty: 0 };
  return { tx: ax / len, ty: ay / len };
}

/** A push away from every asteroid close enough to matter, strongest nearest.
 * Only rocks actually closing on the ship count: one drifting away is no
 * threat, and fleeing from it just shoves the ship out of a scan or a
 * refuel ring for nothing. */
function dodgeAsteroids(state, radius = 150) {
  const ship = state.ship;
  let px = 0;
  let py = 0;
  for (const rock of state.asteroids) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d >= radius) continue;
    const closing = (rock.vx - ship.vx) * dx + (rock.vy - ship.vy) * dy;
    if (closing <= 0) continue;
    const weight = (1 - d / radius) * 300;
    px += (dx / d) * weight;
    py += (dy / d) * weight;
  }
  return { px, py };
}

/** Thrust toward `target` and brake as the ship gets close to it. */
function steerTo(state, target) {
  const ship = state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const distance = Math.hypot(dx, dy) || 1;
  // The speed worth holding at this distance: fast far away, gentle up close.
  const want = Math.min(340, 60 + distance * 0.9);
  const dodge = dodgeAsteroids(state);
  return steerVelocity(state, (dx / distance) * want + dodge.px, (dy / distance) * want + dodge.py);
}

/**
 * The refuel latch: once the pilot commits to a refuel run it stays committed
 * until the tanks are nearly full. Without it the pilot turned back to the
 * belt the moment fuel crept over the "go refuel" line (55), flew a second,
 * dropped under it again, and ping-ponged to the station a dozen times —
 * the old run spent most of its 180 s doing that and never reached Glacier.
 * The latch also keeps the pilot from dodging while it sits inside a station
 * zone: a dodge there only shoves it out of the refuel ring again.
 */
let refuelLatch = false;

/**
 * One autopilot step. A rock bearing down beats any survey: if an asteroid is
 * close, the pilot breaks off the scan and runs clear first — but while the
 * beam is already on a site it only breaks for a rock that is very close,
 * because scan progress decays the moment the beam leaves.
 */
function autopilot(state, refuel) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (refuel) {
    if (!refuelLatch && state.fuel < 35) refuelLatch = true;
    if (refuelLatch && state.fuel >= 95) refuelLatch = false;
  } else {
    refuelLatch = false;
  }
  if (refuelLatch) {
    const station = nearestStation(state);
    if (!station) return { tx: 0, ty: 0, scan: false, ping: false };
    const stationDistance = Math.hypot(station.x - ship.x, station.y - ship.y);
    if (stationDistance < station.r + 64) {
      // Inside the refuel ring: brake to a stop and sit still, fleeing only
      // a rock that is closing in very close.
      const close = dodgeAsteroids(state, 100);
      if (Math.hypot(close.px, close.py) > 120) {
        return { ...steerVelocity(state, close.px, close.py), scan: false, ping: false };
      }
      if (speed > 120) return { ...steerVelocity(state, 0, 0), scan: false, ping: false };
      return { tx: 0, ty: 0, scan: false, ping: false };
    }
    const dodge = dodgeAsteroids(state, 120);
    if (Math.hypot(dodge.px, dodge.py) > 200) {
      return { ...steerVelocity(state, dodge.px, dodge.py), scan: false, ping: false };
    }
    return { ...steerTo(state, station), scan: false, ping: false };
  }
  const target = nearestUnsurveyed(state);
  if (!target) return { tx: 0, ty: 0, scan: false, ping: false };
  const distance = Math.hypot(target.x - ship.x, target.y - ship.y) - target.r;
  const inRange = distance < 70;
  // Brake to a stop inside the scan ring, then hold the beam. A closing
  // rock breaks the scan off, but only a near one: progress decays off-beam,
  // and the run now has time to spare.
  if (inRange && speed < 90) {
    const dodge = dodgeAsteroids(state, 110);
    if (Math.hypot(dodge.px, dodge.py) > 120) {
      return { ...steerVelocity(state, dodge.px, dodge.py), scan: false, ping: false };
    }
    return { tx: 0, ty: 0, scan: true, ping: false };
  }
  const dodge = dodgeAsteroids(state);
  if (Math.hypot(dodge.px, dodge.py) > 120) {
    return { ...steerVelocity(state, dodge.px, dodge.py), scan: false, ping: false };
  }
  return { ...steerTo(state, target), scan: false, ping: false };
}

/**
 * Set `world` to the named scene (start, play, survey or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  refuelLatch = false;
  if (name !== 'play' && name !== 'survey' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { tx: 0, ty: 0, scan: false, ping: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'survey' ? SURVEY_SECONDS : PLAY_SECONDS;
  const refuel = true;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.step(STEP, autopilot(world.state, refuel), false) & EVENT_OVER) break;
    // The survey scene must catch a beam mid-scan, late in the mission:
    // stop the moment a scan is visibly under way on the sixth survey or
    // later, instead of running to the cap (the run now ends well before it).
    if (name === 'survey') {
      const target = world.state.scanTarget;
      if (world.state.surveyed >= 5 && target && target.progress > 0.5 && target.progress < 0.9) break;
    }
  }
  const over = world.state.over !== null;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
