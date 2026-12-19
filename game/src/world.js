// The valley: analytic terrain, a winding river, the home strip,
// ring courses, parcel docks, clouds and pines. All deterministic,
// so every pilot flies the same chart and screenshots are honest.

import { WORLD, clamp, lerp } from "./config.js";

// Small seeded generator: same valley on every load, no assets needed.
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const riverCentreX = (z) => 620 * Math.sin(z * 0.00042) + 260 * Math.sin(z * 0.0011 + 1.7);

function ridge(x, z) {
  // Snow peaks crowd the north and east edges of the chart.
  const north = clamp((-z - 1500) / 2200, 0, 1);
  const east = clamp((x - 1900) / 2400, 0, 1);
  const west = clamp((-x - 2600) / 2600, 0, 1);
  const jag = 0.72 + 0.28 * Math.sin(x * 0.004 + z * 0.0021) * Math.sin(z * 0.005 - x * 0.0013);
  return (Math.pow(north, 1.6) * 620 + Math.pow(east, 1.7) * 520 + Math.pow(west, 1.8) * 380) * jag;
}

export function terrainHeight(x, z) {
  let h =
    42 +
    38 * Math.sin(x * 0.0016 + 0.8) * Math.cos(z * 0.0013) +
    20 * Math.sin(x * 0.0042 - z * 0.0028) +
    8 * Math.sin(x * 0.011 + z * 0.007) +
    ridge(x, z);
  // Carve the river channel; its surface sits at waterLevel.
  const riverDist = Math.abs(x - riverCentreX(z));
  const carve = clamp(1 - riverDist / 340, 0, 1);
  h = lerp(h, WORLD.waterLevel - 4, carve * carve * 0.92);
  // Flatten the home meadow around the strip so landing is fair.
  const r = WORLD.runway;
  const meadow = clamp(1 - Math.hypot(x - r.x, z - 40) / 620, 0, 1);
  h = lerp(h, r.height, meadow * meadow * 0.96);
  return h;
}

export const isWater = (x, z) =>
  Math.abs(x - riverCentreX(z)) < 118 && terrainHeight(x, z) < WORLD.waterLevel + 3;

export function onRunway(x, z) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) <= r.halfWidth && z >= r.zNear && z <= r.zFar;
}

// Ring courses. Each ring faces the direction of travel (yaw), so the
// crossing test in flight.js can measure centre vs rim honestly.
const ring = (x, y, z, yaw, radius = 34) => ({ x, y, z, yaw, radius, state: "waiting" });

export function buildCourse(route) {
  if (route === "river") {
    const gates = [];
    for (let i = 0; i < 6; i++) {
      const z = 700 + i * 620;
      gates.push(ring(riverCentreX(z), 92 + (i % 2) * 26, z, 0, 30));
    }
    return gates;
  }
  if (route === "snow") {
    return [
      ring(500, 300, -700, -0.5, 36),
      ring(1250, 430, -1500, -0.9, 36),
      ring(700, 560, -2350, -2.4, 38),
      ring(-350, 610, -2650, -3.0, 38),
      ring(-1250, 500, -2050, 2.6, 36),
      ring(-1050, 340, -1050, 2.2, 34),
      ring(-420, 210, -420, 1.5, 34),
    ];
  }
  // Home valley circuit: out over the river bend, round the pine hill, home.
  return [
    ring(0, 150, 780, 0),
    ring(560, 190, 1450, 0.55),
    ring(1280, 240, 1250, 1.5),
    ring(1500, 210, 350, 2.7),
    ring(900, 260, -520, -2.5),
    ring(60, 300, -980, -3.1),
    ring(-780, 230, -620, -2.1),
    ring(-560, 170, 260, -0.7),
  ];
}

export function buildDocks(route) {
  if (route !== "river") return [];
  return [1050, 2250, 3450].map((z) => ({
    x: riverCentreX(z) + 150,
    z,
    y: terrainHeight(riverCentreX(z) + 150, z),
    radius: 90,
    state: "waiting",
  }));
}

// Fluffy cloud clusters: overlapping puffs with soft shading, pre-baked
// positions so render.js only has to project and paint them.
export function buildClouds() {
  const rand = seeded(20261219);
  const clouds = [];
  for (let i = 0; i < 110; i++) {
    const puffs = [];
    const n = 9 + Math.floor(rand() * 7);
    for (let j = 0; j < n; j++) {
      puffs.push({
        dx: (rand() - 0.5) * 300,
        dy: (rand() - 0.5) * 30,
        dz: (rand() - 0.5) * 100,
        r: 26 + rand() * 44,
        shade: rand(),
      });
    }
    clouds.push({
      x: (rand() - 0.5) * 9000,
      y: 330 + rand() * 250,
      z: (rand() - 0.5) * 9000,
      puffs,
      drift: 1.5 + rand() * 2.5,
    });
  }
  return clouds;
}

export function buildPines() {
  const rand = seeded(7311);
  const pines = [];
  for (let i = 0; i < 900; i++) {
    const x = (rand() - 0.5) * 7600;
    const z = (rand() - 0.5) * 7600;
    const h = terrainHeight(x, z);
    if (h < 22 || h > 190 || isWater(x, z) || onRunway(x, z)) continue;
    if (Math.hypot(x, z - 40) < 340) continue; // keep the meadow clear
    pines.push({ x, z, y: h, size: 13 + rand() * 15, tone: rand() });
  }
  return pines;
}

export function buildVillage() {
  // A few courier cottages with warm roofs near the strip and the docks.
  const rand = seeded(4102);
  const houses = [];
  const spots = [
    [-260, 120], [-330, -60], [300, 220], [380, 40], [-240, 420], [260, -240],
  ];
  for (const [x, z] of spots) {
    houses.push({ x, z, y: terrainHeight(x, z), w: 34 + rand() * 18, roof: rand() });
  }
  for (const z of [1050, 2250, 3450]) {
    const x = riverCentreX(z) + 230;
    houses.push({ x, z: z + 60, y: terrainHeight(x, z + 60), w: 30, roof: rand() });
  }
  return houses;
}
