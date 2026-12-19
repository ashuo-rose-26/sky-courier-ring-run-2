// Shared tuning for Sky Courier: Ring Run.
// Distances are metres, speeds metres per second, angles radians unless named Deg.

export const VIEW = { width: 1280, height: 720, focal: 760 };

export const PLANE = {
  minSpeed: 24,          // below this the wing stops being polite
  maxSpeed: 96,
  cruiseSpeed: 62,
  throttleRate: 0.55,    // throttle units per second on W/S
  engineAccel: 24,
  drag: 0.0042,
  gravityPull: 15.5,     // how much climbing bleeds speed
  maxBank: 1.15,
  maxPitch: 0.48,
  turnRate: 0.85,        // heading change at full bank, rad/s
  pitchRate: 0.85,
  gearDrag: 7,
  brakeDrag: 16,
};

export const WORLD = {
  bound: 5200,           // soft edge of the chart; the wind turns you home
  waterLevel: 6,
  runway: { x: 0, zNear: -260, zFar: 340, halfWidth: 26, height: 14 },
  cloudCeiling: 520,
};

export const SCORING = {
  ring: 300,
  centreBonus: 250,      // through the middle third
  rimBonus: 150,         // kissing the rim: riskier, still rewarded
  parcel: 400,
  smoothLanding: 500,
  comboStep: 0.25,       // each chained ring adds 25% to the next
  comboWindow: 14,       // seconds to keep a chain alive
};

export const MISSIONS = [
  {
    id: "ring-run",
    name: "1 · Ring Run",
    blurb: "Eight golden rings over the home valley. Learn the plane, then land her.",
    meta: "8 rings · gentle",
    fuel: 100,
    wind: 0,
    route: "valley",
    parcels: 0,
    parSeconds: 150,
  },
  {
    id: "river-post",
    name: "2 · River Post",
    blurb: "Low rings along the glittering river, three parcels to drop on the docks.",
    meta: "6 rings · 3 drops · low",
    fuel: 82,
    wind: 1.6,
    route: "river",
    parcels: 3,
    parSeconds: 170,
  },
  {
    id: "snowline",
    name: "3 · Snowline Mail",
    blurb: "High rings in the mist over the white peaks. Gusts up there. Bring her home.",
    meta: "7 rings · high · gusty",
    fuel: 92,
    wind: 4.2,
    route: "snow",
    parcels: 0,
    parSeconds: 190,
  },
];

export const TUTORIAL = [
  { until: 3.5, text: "Welcome aboard — steer gently with the mouse, or A / D to bank." },
  { until: 7, text: "W and S work the throttle. The gold ring ahead is your first gate." },
  { until: 10.5, text: "Fly through it. Centre or rim both pay — then follow the beacon." },
];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const headingDeg = (rad) => ((rad * 180) / Math.PI % 360 + 360) % 360;
