// Astra Drift — every tuning number, colour and place in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The top 48 px are the HUD
// bar and the survey log lives on the right (x 964..1272), so no planet sits
// under either of them.

export const FIELD = { width: 1280, height: 720, hudHeight: 48, logX: 964 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One orbit window: the mission clock, in seconds. */
export const MISSION_SECONDS = 180;

export const SHIP = {
  radius: 14,
  accel: 460,
  drag: 0.45,
  maxSpeed: 540,
  fuel: 100,
  hull: 3,
  thrustBurn: 4,
  scanBurn: 2,
  invulnerable: 1.5,
};

/** Seconds of holding scan on a site before its survey lands. */
export const SCAN_TIME = 2.0;
/** How far past a site's edge the survey beam still reaches. */
export const SCAN_REACH = 78;
/** Fuel restored per second while slow inside a refuel zone. */
export const REFUEL_RATE = 40;
/** Speed under which refuelling works. */
export const REFUEL_MAX_SPEED = 120;

export const ASTEROIDS = 10;

/**
 * Every site in the Veridian Belt. `hidden` sites are not on the map until the
 * survey count reaches `revealAfter`; their value is what makes the route a
 * decision — push further out, or bank what you have and refuel.
 * Units are the cargo figure; value is the survey score.
 */
export const SITES = [
  { id: 'cinder', name: 'Cinder', x: 180, y: 170, r: 34, resource: 'Ferrite', units: 22, value: 40, color: '#e2603a', dark: '#7a2a12', ring: false, blurb: 'volcanic vents, ferrite seams' },
  { id: 'glass', name: 'Glass Reef', x: 380, y: 112, r: 28, resource: 'Silica', units: 27, value: 55, color: '#7fd4e6', dark: '#1d5a6b', ring: true, blurb: 'crystal fields, silica shards' },
  { id: 'mossfall', name: 'Mossfall', x: 600, y: 132, r: 36, resource: 'Biomass', units: 34, value: 70, color: '#7bc96f', dark: '#245c2a', ring: false, blurb: 'spore forests, biomass mats' },
  { id: 'ochre', name: 'Ochre Dune', x: 820, y: 142, r: 30, resource: 'Ferrite', units: 26, value: 50, color: '#d99a4e', dark: '#7a4d16', ring: false, blurb: 'iron dunes, buried wrecks' },
  { id: 'glacier', name: 'Glacier Vault', x: 880, y: 332, r: 32, resource: 'Water ice', units: 40, value: 80, color: '#bcd8f5', dark: '#3d6a94', ring: true, blurb: 'ice vaults, frozen lakes' },
  { id: 'tempest', name: 'Tempest', x: 760, y: 542, r: 38, resource: 'Plasma', units: 46, value: 95, color: '#b78ae6', dark: '#4d2a7a', ring: true, blurb: 'storm eye, plasma arcs' },
  { id: 'ashen', name: 'Ashen Deep', x: 480, y: 562, r: 30, resource: 'Obsidian', units: 42, value: 85, color: '#e08a5a', dark: '#6b2f16', ring: false, blurb: 'lava tubes, obsidian glass' },
  { id: 'haven', name: 'Haven Dock', x: 82, y: 362, r: 26, resource: null, units: 0, value: 0, color: '#5fd68a', dark: '#1e5c38', ring: false, station: true, blurb: 'home dock — refuel here' },
  { id: 'lantern', name: 'Waystation Lantern', x: 200, y: 566, r: 22, resource: null, units: 0, value: 0, color: '#f2c94c', dark: '#7a5c10', ring: false, station: true, blurb: 'waystation — refuel here' },
  { id: 'whisper', name: 'Whisper Signal', x: 922, y: 640, r: 16, resource: 'Relic', units: 60, value: 120, color: '#8ef0d2', dark: '#14604e', ring: true, hidden: true, revealAfter: 2, blurb: 'a signal that answers back' },
  { id: 'ark', name: 'Derelict Ark', x: 620, y: 332, r: 24, resource: 'Relic', units: 70, value: 140, color: '#f0a35e', dark: '#6b3d10', ring: false, hidden: true, revealAfter: 4, blurb: 'a silent ark, holds intact' },
];

/** How many log lines the survey log keeps. */
export const LOG_MAX = 8;

export const PALETTE = {
  backdrop: '#070a1c',
  deep: '#0b1030',
  nebulaA: '#1c2a6b',
  nebulaB: '#3a1c5e',
  nebulaC: '#0f3a3a',
  hud: '#0d1230',
  hudLine: '#2a3560',
  panel: '#10173a',
  panelEdge: '#2c3a72',
  text: '#eef1f5',
  bright: '#ffd479',
  muted: '#9aa5c8',
  dim: '#6b7599',
  fuel: '#f2a93b',
  hull: '#5fd68a',
  danger: '#e5534b',
  scan: '#7fd4e6',
  trail: '#7fd4e6',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survey value is kept between visits (this browser only). */
export const BEST_KEY = 'astra-drift.best';
