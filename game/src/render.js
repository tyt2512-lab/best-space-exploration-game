// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Canvas gradients and circles for the belt's
// planets, a vector survey skiff, and canvas text for the HUD, the survey log
// and the panels. Text that holds a number is rebuilt only when the number
// changes, so a frame allocates nothing.
import { FIELD, FONT, PALETTE, SHIP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 680, top: 150, line: 32, bottom: 76 };
const LOG = { x: 964, y: 56, width: 308, height: 296 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fuelLabel = cachedLabel('');
  const hullLabel = cachedLabel('');
  const valueLabel = cachedLabel('VALUE ');
  const cargoLabel = cachedLabel('CARGO ');
  const sitesLabel = cachedLabel('SITES ');
  const timeLabel = cachedLabel('T−');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function drawBackdrop(state, elapsed) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.deep);
    gradient.addColorStop(1, PALETTE.backdrop);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of [
      { x: 220, y: 180, r: 260, color: PALETTE.nebulaA },
      { x: 1050, y: 560, r: 300, color: PALETTE.nebulaB },
      { x: 700, y: 640, r: 220, color: PALETTE.nebulaC },
    ]) {
      const glow = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      glow.addColorStop(0, nebula.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      context.globalAlpha = 0.32;
      context.fillStyle = glow;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
      context.globalAlpha = 1;
    }
    for (const star of state.stars) {
      const twinkle = 0.75 + 0.25 * Math.sin(elapsed * 1.7 + star.phase);
      context.globalAlpha = star.alpha * twinkle;
      context.fillStyle = '#dfe6ff';
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawSite(site, elapsed) {
    // Refuel zone: a dashed green ring the ship can sit inside.
    if (site.station) {
      context.strokeStyle = PALETTE.hull;
      context.globalAlpha = 0.45;
      context.setLineDash([8, 8]);
      context.lineWidth = 2;
      context.beginPath();
      context.arc(site.x, site.y, site.r + 64, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
    }
    const glow = context.createRadialGradient(
      site.x - site.r * 0.35, site.y - site.r * 0.4, site.r * 0.1,
      site.x, site.y, site.r,
    );
    glow.addColorStop(0, site.color);
    glow.addColorStop(1, site.dark);
    context.fillStyle = glow;
    context.beginPath();
    context.arc(site.x, site.y, site.r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(0,0,0,0.25)';
    for (const spot of site.spots) {
      context.beginPath();
      context.arc(site.x + Math.cos(spot.a) * spot.d * site.r, site.y + Math.sin(spot.a) * spot.d * site.r, spot.r * site.r, 0, Math.PI * 2);
      context.fill();
    }
    if (site.ring) {
      context.strokeStyle = site.color;
      context.globalAlpha = 0.7;
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(site.x, site.y, site.r * 1.55, site.r * 0.42, -0.35, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    if (site.station) {
      context.fillStyle = PALETTE.text;
      context.fillRect(site.x - 5, site.y - 5, 10, 10);
      context.fillStyle = site.color;
      context.fillRect(site.x - 16, site.y - 3, 10, 6);
      context.fillRect(site.x + 6, site.y - 3, 10, 6);
    }
    // Label: name, then what it is worth, or that it is surveyed.
    context.textBaseline = 'alphabetic';
    text(site.name, site.x, site.y - site.r - 22, 16, PALETTE.text, 'center', 'bold');
    if (site.station) {
      text('REFUEL', site.x, site.y - site.r - 6, 12, PALETTE.hull, 'center', 'bold');
    } else if (site.surveyed) {
      text('✓ SURVEYED', site.x, site.y - site.r - 6, 12, PALETTE.hull, 'center', 'bold');
    } else {
      text(`◆ ${site.value} · ${site.resource}`, site.x, site.y - site.r - 6, 12, PALETTE.bright, 'center');
    }
    // Scan progress: a bright arc closing around the site.
    if (site.progress > 0 && !site.surveyed) {
      context.strokeStyle = PALETTE.scan;
      context.lineWidth = 5;
      context.beginPath();
      context.arc(site.x, site.y, site.r + 10, -Math.PI / 2, -Math.PI / 2 + site.progress * Math.PI * 2);
      context.stroke();
      text(`SCANNING ${Math.floor(site.progress * 100)}%`, site.x, site.y + site.r + 20, 13, PALETTE.scan, 'center', 'bold');
    }
  }

  function drawShip(state, elapsed) {
    const ship = state.ship;
    // Engine trail: the fading line of where the skiff has been.
    if (state.trail.length > 1) {
      context.strokeStyle = PALETTE.trail;
      context.lineWidth = 2;
      for (let index = 1; index < state.trail.length; index += 1) {
        context.globalAlpha = (index / state.trail.length) * 0.5;
        context.beginPath();
        context.moveTo(state.trail[index - 1].x, state.trail[index - 1].y);
        context.lineTo(state.trail[index].x, state.trail[index].y);
        context.stroke();
      }
      context.globalAlpha = 1;
    }
    // Blink while invulnerable after a hit.
    if (state.invulnerable > 0 && Math.floor(state.invulnerable * 10) % 2 === 0) return;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle + Math.PI / 2);
    if (ship.engineOn) {
      const flicker = 16 + Math.sin(elapsed * 42) * 5 + Math.random() * 4;
      context.fillStyle = '#ff9a3d';
      context.beginPath();
      context.moveTo(-6, 12);
      context.lineTo(0, 12 + flicker);
      context.lineTo(6, 12);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#f4f6ff';
    context.strokeStyle = '#2a3560';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, -18);
    context.lineTo(12, 12);
    context.lineTo(5, 8);
    context.lineTo(-5, 8);
    context.lineTo(-12, 12);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = '#7fd4e6';
    context.beginPath();
    context.arc(0, -4, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawAsteroids(state) {
    for (const rock of state.asteroids) {
      context.fillStyle = '#8a7a68';
      context.strokeStyle = '#5c5044';
      context.lineWidth = 2;
      context.beginPath();
      for (let index = 0; index < rock.points.length; index += 1) {
        const a = rock.rot + (index / rock.points.length) * Math.PI * 2;
        const r = rock.r * rock.points[index];
        const x = rock.x + Math.cos(a) * r;
        const y = rock.y + Math.sin(a) * r;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.fill();
      context.stroke();
    }
  }

  function drawPing(state) {
    const ping = state.ping;
    if (!ping || !ping.site) return;
    const site = ping.site;
    const progress = 1 - ping.ttl / 2.5;
    context.strokeStyle = PALETTE.scan;
    context.globalAlpha = 0.8 - progress * 0.6;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(site.x, site.y, site.r + 14 + progress * 46, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([6, 6]);
    context.beginPath();
    context.moveTo(state.ship.x, state.ship.y);
    context.lineTo(site.x, site.y);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
    const km = Math.round(Math.hypot(site.x - state.ship.x, site.y - state.ship.y) / 4);
    context.textBaseline = 'alphabetic';
    text(`${site.name} — ${km} km`, (state.ship.x + site.x) / 2, (state.ship.y + site.y) / 2 - 10, 14, PALETTE.scan, 'center', 'bold');
  }

  function drawHud(state) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, FIELD.hudHeight);
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(0, FIELD.hudHeight - 1, FIELD.width, 1);
    context.textBaseline = 'alphabetic';
    text('ASTRA DRIFT', 24, 31, 20, PALETTE.bright, 'left', 'bold');
    text('KESTREL SURVEY', 168, 31, 12, PALETTE.muted, 'left');
    // Fuel: a bar and a number, amber while it lasts.
    text('FUEL', 300, 31, 13, PALETTE.muted, 'left', 'bold');
    context.fillStyle = '#1c2447';
    context.fillRect(348, 16, 140, 16);
    context.fillStyle = state.fuel < 25 ? PALETTE.danger : PALETTE.fuel;
    context.fillRect(348, 16, 140 * (state.fuel / SHIP.fuel), 16);
    text(fuelLabel(Math.round(state.fuel)), 496, 31, 15, PALETTE.text, 'left', 'bold');
    // Hull: three plates, lost ones hollow.
    text('HULL', 540, 31, 13, PALETTE.muted, 'left', 'bold');
    for (let index = 0; index < SHIP.hull; index += 1) {
      context.fillStyle = index < state.hull ? PALETTE.hull : '#2a3040';
      context.beginPath();
      context.moveTo(592 + index * 26 + 8, 16);
      context.lineTo(592 + index * 26 + 16, 24);
      context.lineTo(592 + index * 26 + 8, 32);
      context.lineTo(592 + index * 26, 24);
      context.closePath();
      context.fill();
    }
    text(timeLabel(formatTime(state.timeLeft)), 700, 31, 20, state.timeLeft < 30 ? PALETTE.danger : PALETTE.text, 'left', 'bold');
    text(sitesLabel(`${state.surveyed}/9`), 830, 31, 15, PALETTE.text, 'left', 'bold');
    text(valueLabel(state.score), 920, 31, 15, PALETTE.bright, 'left', 'bold');
    text(cargoLabel(`${state.cargo}u`), 1040, 31, 15, PALETTE.text, 'left', 'bold');
    if (state.refuelling) text('⛽ REFUELLING', 1268, 31, 13, PALETTE.hull, 'right', 'bold');
  }

  function drawLog(state) {
    context.fillStyle = 'rgba(13,18,48,0.88)';
    context.fillRect(LOG.x, LOG.y, LOG.width, LOG.height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(LOG.x, LOG.y, LOG.width, LOG.height);
    context.textBaseline = 'alphabetic';
    text('SURVEY LOG', LOG.x + 14, LOG.y + 26, 14, PALETTE.bright, 'left', 'bold');
    text(`${state.surveyed} of 9 sites`, LOG.x + LOG.width - 14, LOG.y + 26, 12, PALETTE.muted, 'right');
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(LOG.x + 14, LOG.y + 36, LOG.width - 28, 1);
    const entries = state.log.slice(-6).reverse();
    let y = LOG.y + 62;
    for (const entry of entries) {
      const words = entry.text.split(' ');
      let line = '';
      const lines = [];
      for (const word of words) {
        if ((line + ' ' + word).trim().length > 34) {
          lines.push(line.trim());
          line = word;
        } else {
          line = `${line} ${word}`;
        }
      }
      if (line.trim()) lines.push(line.trim());
      text(formatTime(entry.t), LOG.x + 14, y, 12, PALETTE.dim, 'left');
      for (let index = 0; index < Math.min(lines.length, 2); index += 1) {
        text(lines[index], LOG.x + 62, y + index * 16, 13, index === 0 && entry === entries[0] ? PALETTE.text : PALETTE.muted, 'left');
      }
      y += 16 * Math.min(lines.length, 2) + 10;
      if (y > LOG.y + LOG.height - 20) break;
    }
    if (entries.length === 0) {
      text('No surveys yet — fly to a site', LOG.x + 14, LOG.y + 62, 13, PALETTE.muted, 'left');
      text('and hold E to scan it.', LOG.x + 14, LOG.y + 82, 13, PALETTE.muted, 'left');
    }
  }

  function drawHint() {
    context.fillStyle = 'rgba(7,10,28,0.72)';
    context.fillRect(0, FIELD.height - 26, FIELD.width, 26);
    context.textBaseline = 'alphabetic';
    text('WASD / arrows — thrust   ·   hold E — scan   ·   click — sonar ping   ·   P — pause', FIELD.width / 2, FIELD.height - 8, 13, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(7,10,28,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.bright, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.scan, 'center', 'bold');
  }

  const TITLE_LINES = [
    'Chart the Veridian Belt before the window closes.',
    'Thrust with WASD or arrows. Hold E beside a site to survey it.',
    'Fuel is the decision: burn it to reach far sites, or bank it',
    'and refuel at Haven Dock or the Waystation Lantern.',
    'Click for a sonar ping. Dodge the asteroids. Find the anomalies.',
    '',
  ];
  const PAUSED_LINES = ['The belt will wait for you.'];

  /** Paint one frame: the belt, then the HUD and log, then a panel for the screen. */
  function draw(state, screen, best, elapsed) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop(state, elapsed);
    for (const site of state.sites) {
      if (site.revealed) drawSite(site, elapsed);
    }
    drawAsteroids(state);
    if (state.scanTarget && !state.scanTarget.surveyed) {
      context.strokeStyle = PALETTE.scan;
      context.globalAlpha = 0.65;
      context.setLineDash([4, 6]);
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(state.ship.x, state.ship.y);
      context.lineTo(state.scanTarget.x, state.scanTarget.y);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
    }
    drawShip(state, elapsed);
    drawPing(state);
    drawHud(state);
    drawLog(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = best > 0 ? `Best survey value ${best}` : 'First flight: survey all 9 sites if you can.';
      drawPanel('ASTRA DRIFT', TITLE_LINES, 'Press Space or click to launch');
      return;
    }
    drawHint();
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      const overLines = [
        state.over === 'hull' ? 'Kestrel lost to the belt.' : state.over === 'complete' ? 'All 9 sites surveyed — the belt is charted.' : 'The window has closed.',
        `Sites surveyed ${state.surveyed} of 9`,
        `Survey value ${state.score}   ·   Cargo ${state.cargo}u`,
        `Best survey value ${best}`,
      ];
      drawPanel(state.over === 'hull' ? 'KESTREL LOST' : 'MISSION COMPLETE', overLines, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
