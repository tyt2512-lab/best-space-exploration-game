// Astra Drift's rules and state, with no drawing and no browser in it: the
// survey skiff Kestrel, its thrust and drift, the belt's sites, the scan that
// surveys them, fuel and the mission clock, drifting asteroids, and the survey
// log. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.
import { ASTEROIDS, FIELD, LOG_MAX, MISSION_SECONDS, REFUEL_MAX_SPEED, REFUEL_RATE, SCAN_REACH, SCAN_TIME, SHIP, SITES } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_SURVEY = 2;
export const EVENT_OVER = 4;
export const EVENT_REVEAL = 8;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest site the ship can still survey, or null. */
export function nearestUnsurveyed(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of state.sites) {
    if (site.station || site.surveyed || !site.revealed) continue;
    const d = distance(state.ship.x, state.ship.y, site.x, site.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return best;
}

/** The nearest refuel station, or null. */
export function nearestStation(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of state.sites) {
    if (!site.station) continue;
    const d = distance(state.ship.x, state.ship.y, site.x, site.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return best;
}

export function createWorld(random) {
  // The starfield: fixed by the seed, drawn behind everything.
  const stars = [];
  for (let index = 0; index < 130; index += 1) {
    stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: 0.6 + random() * 1.6,
      alpha: 0.35 + random() * 0.6,
      phase: random() * Math.PI * 2,
    });
  }

  // Drifting asteroids: a seeded position, course, spin and a lopsided outline.
  const asteroids = [];
  for (let index = 0; index < ASTEROIDS; index += 1) {
    const angle = random() * Math.PI * 2;
    const speed = 12 + random() * 26;
    const points = [];
    for (let p = 0; p < 7; p += 1) points.push(0.72 + random() * 0.5);
    asteroids.push({
      x: 120 + random() * (FIELD.width - 240),
      y: 80 + random() * (FIELD.height - 160),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 10 + random() * 10,
      rot: random() * Math.PI * 2,
      rotSpeed: (random() - 0.5) * 0.9,
      points,
    });
  }

  const ship = { x: 150, y: 362, vx: 0, vy: 0, angle: -Math.PI / 2, engineOn: false };
  const trail = [];
  const log = [];
  const state = {
    ship, trail, stars, asteroids, log,
    sites: [],
    score: 0,
    cargo: 0,
    surveyed: 0,
    fuel: SHIP.fuel,
    hull: SHIP.hull,
    timeLeft: MISSION_SECONDS,
    elapsed: 0,
    invulnerable: 0,
    over: null,
    scanTarget: null,
    refuelling: false,
    ping: null,
    pingCooldown: 0,
  };

  function pushLog(text) {
    log.push({ t: state.elapsed, text });
    while (log.length > LOG_MAX) log.shift();
  }

  function reset() {
    ship.x = 150;
    ship.y = 362;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.engineOn = false;
    trail.length = 0;
    log.length = 0;
    state.sites = SITES.map((site) => ({
      ...site,
      revealed: !site.hidden,
      surveyed: false,
      progress: 0,
      spots: Array.from({ length: 5 }, () => ({
        a: random() * Math.PI * 2,
        d: random() * 0.55,
        r: 0.1 + random() * 0.16,
      })),
    }));
    state.score = 0;
    state.cargo = 0;
    state.surveyed = 0;
    state.fuel = SHIP.fuel;
    state.hull = SHIP.hull;
    state.timeLeft = MISSION_SECONDS;
    state.elapsed = 0;
    state.invulnerable = 0;
    state.over = null;
    state.scanTarget = null;
    state.refuelling = false;
    state.ping = null;
    state.pingCooldown = 0;
    pushLog('Kestrel away from Haven Dock — window open.');
    pushLog('Survey the belt: hold E beside a site.');
  }

  function finishSurvey(site) {
    site.surveyed = true;
    site.progress = 1;
    state.score += site.value;
    state.cargo += site.units;
    state.surveyed += 1;
    pushLog(`${site.name} surveyed — ${site.resource} +${site.units}u · +${site.value}`);
    let events = EVENT_SURVEY;
    for (const other of state.sites) {
      if (other.hidden && !other.revealed && state.surveyed >= other.revealAfter) {
        other.revealed = true;
        events |= EVENT_REVEAL;
        pushLog(`Anomaly detected: ${other.name} — ${other.blurb}.`);
      }
    }
    return events;
  }

  /**
   * One fixed step. `input` is { tx, ty, scan, ping }: thrust -1..1 on each
   * axis, hold-to-scan, and a one-shot sonar ping. With `harmless` set (the
   * title screen's backdrop) the belt drifts but nothing is spent or scored.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;

    for (const rock of state.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.rotSpeed * dt;
      if (rock.x < -30) rock.x = FIELD.width + 30;
      if (rock.x > FIELD.width + 30) rock.x = -30;
      if (rock.y < 20) rock.y = FIELD.height + 30;
      if (rock.y > FIELD.height + 30) rock.y = 20;
    }
    if (harmless) return events;

    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.invulnerable > 0) state.invulnerable = Math.max(0, state.invulnerable - dt);
    if (state.pingCooldown > 0) state.pingCooldown -= dt;
    if (state.ping) {
      state.ping.ttl -= dt;
      if (state.ping.ttl <= 0) state.ping = null;
    }

    // Thrust: acceleration along the held direction, fuel for every second of
    // burn, drag so the ship drifts instead of stopping dead.
    const thrusting = (input.tx !== 0 || input.ty !== 0) && state.fuel > 0;
    ship.engineOn = thrusting;
    if (thrusting) {
      const len = Math.hypot(input.tx, input.ty) || 1;
      ship.vx += (input.tx / len) * SHIP.accel * dt;
      ship.vy += (input.ty / len) * SHIP.accel * dt;
      state.fuel = Math.max(0, state.fuel - SHIP.thrustBurn * dt);
    }
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (speed > 40) ship.angle = Math.atan2(ship.vy, ship.vx);
    if (ship.x < 8) { ship.x = 8; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > FIELD.width - 8) { ship.x = FIELD.width - 8; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < FIELD.hudHeight + 8) { ship.y = FIELD.hudHeight + 8; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > FIELD.height - 8) { ship.y = FIELD.height - 8; ship.vy = -Math.abs(ship.vy) * 0.4; }
    if (speed > 60) {
      trail.push({ x: ship.x, y: ship.y });
      if (trail.length > 26) trail.shift();
    }

    // A site is a solid body: bounce off it gently instead of flying through.
    for (const site of state.sites) {
      const d = distance(ship.x, ship.y, site.x, site.y);
      const min = site.r + SHIP.radius;
      if (d < min && d > 0.01) {
        const nx = (ship.x - site.x) / d;
        const ny = (ship.y - site.y) / d;
        ship.x = site.x + nx * min;
        ship.y = site.y + ny * min;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= into * nx * 1.4;
          ship.vy -= into * ny * 1.4;
        }
      }
    }

    // Refuel: slow inside a station's zone and the tanks fill.
    state.refuelling = false;
    for (const site of state.sites) {
      if (!site.station) continue;
      if (distance(ship.x, ship.y, site.x, site.y) < site.r + 64 && speed < REFUEL_MAX_SPEED) {
        state.fuel = Math.min(SHIP.fuel, state.fuel + REFUEL_RATE * dt);
        state.refuelling = true;
      }
    }

    // Scan: hold the beam on the nearest surveyable site in reach.
    let target = null;
    let targetDistance = Infinity;
    for (const site of state.sites) {
      if (site.station || site.surveyed || !site.revealed) continue;
      const d = distance(ship.x, ship.y, site.x, site.y) - site.r;
      if (d < SCAN_REACH && d < targetDistance) {
        targetDistance = d;
        target = site;
      }
    }
    state.scanTarget = target;
    if (target && input.scan && state.fuel > 0) {
      target.progress += dt / SCAN_TIME;
      state.fuel = Math.max(0, state.fuel - SHIP.scanBurn * dt);
      if (target.progress >= 1) {
        events |= finishSurvey(target);
        // All nine sites charted: the mission is complete on the spot.
        // Without this a finished crew would sit idle until the window
        // closed — or an asteroid found them — after the job was done.
        if (state.surveyed >= 9 && state.over === null) {
          state.over = 'complete';
          events |= EVENT_OVER;
          pushLog('All 9 sites surveyed — mission complete.');
        }
      }
    } else if (target) {
      target.progress = Math.max(0, target.progress - dt * 0.4);
    }

    // Sonar ping: answers with the nearest unsurveyed site and its distance.
    if (input.ping && state.pingCooldown <= 0 && state.fuel >= 1) {
      state.fuel = Math.max(0, state.fuel - 1);
      state.pingCooldown = 1.2;
      const next = nearestUnsurveyed(state);
      state.ping = next ? { site: next, ttl: 2.5 } : { site: null, ttl: 2.5 };
    }

    // Asteroids: a hit costs a hull plate and throws the ship clear.
    for (const rock of state.asteroids) {
      if (state.invulnerable > 0) break;
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.r + SHIP.radius - 2) {
        state.hull -= 1;
        state.invulnerable = SHIP.invulnerable;
        const nx = (ship.x - rock.x) / (d || 1);
        const ny = (ship.y - rock.y) / (d || 1);
        ship.vx = nx * 260;
        ship.vy = ny * 260;
        events |= EVENT_HIT;
        pushLog(`Hull hit — asteroid strike, ${Math.max(0, state.hull)} plate${state.hull === 1 ? '' : 's'} left.`);
        if (state.hull <= 0 && state.over === null) {
          state.over = 'hull';
          events |= EVENT_OVER;
        }
        break;
      }
    }

    if (state.over === null && state.timeLeft <= 0) {
      state.over = 'time';
      events |= EVENT_OVER;
      pushLog(`Window closed — ${state.surveyed} sites surveyed, value ${state.score}.`);
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
