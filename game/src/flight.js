// Aircraft state and one honest physics step: throttle, drag, climb
// bleed, banked turns, stall, wind, ground effect and touchdown checks.

import { PLANE, WORLD, clamp, wrapAngle } from "./config.js";
import { terrainHeight, onRunway } from "./world.js";

export function newPlane() {
  return {
    x: 0, y: WORLD.runway.height + 2, z: -190, // lined up on the strip
    heading: 0, pitch: 0, bank: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    gearDown: true, braking: false, airborne: false,
    fuel: 100, hull: 100, stalled: false,
  };
}

export function stepFlight(plane, input, dt, wind, clock) {
  const p = plane;
  p.throttle = clamp(p.throttle + input.throttle * PLANE.throttleRate * dt, 0, 1);
  p.braking = input.brake;

  // Bank and pitch ease toward what the pilot asks for; the mouse and
  // keys both feed input.bank / input.pitch in [-1, 1].
  const bankTarget = input.bank * PLANE.maxBank;
  const pitchTarget = input.pitch * PLANE.maxPitch;
  p.bank += (bankTarget - p.bank) * Math.min(1, dt * 3.4);
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.8);

  const fuelled = p.fuel > 0;
  const thrust = fuelled ? p.throttle * PLANE.engineAccel : 0;
  let accel = thrust - PLANE.drag * p.speed * p.speed * 0.22;
  accel -= Math.sin(p.pitch) * PLANE.gravityPull;       // climbs cost speed
  if (p.gearDown) accel -= PLANE.gearDrag * (p.speed / PLANE.maxSpeed);
  if (p.braking) accel -= PLANE.brakeDrag;
  if (!p.airborne && p.speed < 4 && p.throttle < 0.15) accel = Math.min(accel, 0);
  p.speed = clamp(p.speed + accel * dt, 0, PLANE.maxSpeed);
  p.fuel = Math.max(0, p.fuel - dt * (0.22 + p.throttle * 0.85));

  p.stalled = p.airborne && p.speed < PLANE.minSpeed;
  const authority = clamp(p.speed / 55, 0.25, 1);       // controls firm up with speed
  if (p.airborne) {
    p.heading = wrapAngle(p.heading + Math.sin(p.bank) * PLANE.turnRate * authority * dt);
  }

  const climb = Math.sin(p.pitch) * p.speed - (p.stalled ? 13 : 0);
  p.verticalSpeed += (climb - p.verticalSpeed) * Math.min(1, dt * 2.2);

  // Wind: a steady push plus slow gusts, strongest on the snowline.
  const gust = Math.sin(clock * 0.7) * 0.6 + Math.sin(clock * 1.9 + 2) * 0.4;
  const windX = wind * (0.7 + gust * 0.5);
  const windZ = wind * 0.35 * Math.cos(clock * 0.5);

  const ground = terrainHeight(p.x, p.z);
  if (!p.airborne) {
    // Rolling take-off: nose up past rotation speed and she lifts.
    p.y = ground + 2;
    p.verticalSpeed = 0;
    if (p.speed > 38 && p.pitch > 0.05) {
      p.airborne = true;
      p.y += 3;
    }
  } else {
    p.y += p.verticalSpeed * dt;
  }

  const flat = Math.cos(p.pitch) * p.speed;
  p.x += (Math.sin(p.heading) * flat + windX) * dt;
  p.z += (Math.cos(p.heading) * flat + windZ) * dt;

  // Soft chart edge: a friendly headwind nudges the nose home.
  const range = Math.hypot(p.x, p.z);
  if (range > WORLD.bound) {
    const home = Math.atan2(-p.x, -p.z);
    p.heading = wrapAngle(p.heading + wrapAngle(home - p.heading) * dt * 0.35);
  }
  p.y = Math.min(p.y, WORLD.cloudCeiling + 260);
  return p;
}

// What happened when the wheels met the ground this frame, if anything.
export function touchdown(plane) {
  const p = plane;
  if (!p.airborne) return null;
  const ground = terrainHeight(p.x, p.z);
  if (p.y > ground + 2.4) return null;
  const sink = -p.verticalSpeed;
  const level = Math.abs(p.bank) < 0.22 && p.pitch > -0.16 && p.pitch < 0.3;
  if (onRunway(p.x, p.z) && p.gearDown && level && sink < 7 && p.speed < 72) {
    return { kind: "landed", smooth: sink < 2.6 && p.speed < 52 };
  }
  if (!onRunway(p.x, p.z) && p.gearDown && level && sink < 4.5 && p.speed < 48 && ground > WORLD.waterLevel + 2) {
    return { kind: "field", smooth: false }; // survivable, embarrassing
  }
  return { kind: "crash", sink };
}

export function applyTouchdown(plane, result) {
  const p = plane;
  p.airborne = false;
  p.y = terrainHeight(p.x, p.z) + 2;
  p.verticalSpeed = 0;
  p.bank *= 0.3;
  if (result.kind === "crash") {
    p.hull = Math.max(0, p.hull - 45);
    p.speed *= 0.25;
  } else if (result.kind === "field") {
    p.hull = Math.max(0, p.hull - 14);
    p.speed *= 0.55;
  } else {
    p.speed *= 0.82;
  }
}

// Did the plane cross the next ring's disc since the last position?
// Returns "centre" | "rim" | "through" | "missed" | null.
export function ringCrossing(prev, plane, gate) {
  if (!gate) return null;
  const nx = Math.sin(gate.yaw);
  const nz = Math.cos(gate.yaw);
  const before = (prev.x - gate.x) * nx + (prev.z - gate.z) * nz;
  const after = (plane.x - gate.x) * nx + (plane.z - gate.z) * nz;
  if (before === 0 || Math.sign(before) === Math.sign(after)) return null;
  const t = before / (before - after);
  const cx = prev.x + (plane.x - prev.x) * t;
  const cy = prev.y + (plane.y - prev.y) * t;
  const cz = prev.z + (plane.z - prev.z) * t;
  // Lateral offset inside the ring plane, plus height offset.
  const lateral = (cx - gate.x) * nz - (cz - gate.z) * nx;
  const dist = Math.hypot(lateral, cy - gate.y);
  if (dist > gate.radius) return dist < gate.radius * 1.7 ? "missed" : null;
  if (dist < gate.radius * 0.34) return "centre";
  if (dist > gate.radius * 0.74) return "rim";
  return "through";
}
