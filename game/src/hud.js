// Flight instruments and mission furniture, drawn over the world:
// heading tape, speed and altitude tapes, throttle/fuel/hull bars,
// next-gate arrow, combo popups and the gentle first-seconds guide.

import { VIEW, TUTORIAL, clamp, headingDeg } from "./config.js";

const W = VIEW.width;
const H = VIEW.height;
const PANEL = "rgba(13,36,56,0.72)";
const CREAM = "#fff7e2";
const GOLD = "#ffc454";

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,247,226,0.28)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour = CREAM, align = "center", weight = 700) {
  ctx.font = `${weight} ${size}px "Avenir Next", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

function headingTape(ctx, plane) {
  const cx = W / 2;
  const y = 26;
  panel(ctx, cx - 230, y - 18, 460, 46, 12);
  const heading = headingDeg(plane.heading);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 224, y - 18, 448, 46);
  ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const value = Math.round((heading + d) / 5) * 5;
    const offset = ((value - heading + 540) % 360) - 180;
    const x = cx + offset * 3.6;
    const major = ((value % 360) + 360) % 360;
    ctx.strokeStyle = "rgba(255,247,226,0.75)";
    ctx.lineWidth = major % 45 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x, y + (major % 45 === 0 ? 22 : 18));
    ctx.stroke();
    if (major % 45 === 0) {
      text(ctx, COMPASS[(major / 45) % 8], x, y + 6, 17, major === 0 ? GOLD : CREAM);
    } else if (major % 30 === 0) {
      text(ctx, String(major / 10).padStart(2, "0"), x, y + 6, 13, "rgba(255,247,226,0.8)", "center", 600);
    }
  }
  ctx.restore();
  // Lubber line and digital heading: instruments lit, not just drawn.
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(cx - 8, y - 18);
  ctx.lineTo(cx + 8, y - 18);
  ctx.lineTo(cx, y - 6);
  ctx.closePath();
  ctx.fill();
  text(ctx, `HDG ${String(Math.round(heading)).padStart(3, "0")}°`, cx, y + 44, 15, GOLD);
}

function tape(ctx, x, label, value, unit, perPixel, format) {
  const cy = H / 2;
  panel(ctx, x - 46, cy - 150, 92, 300, 14);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 46, cy - 150, 92, 300);
  ctx.clip();
  const step = perPixel >= 1 ? 20 : 10;
  const base = Math.round(value / step) * step;
  for (let v = base - step * 8; v <= base + step * 8; v += step) {
    if (v < 0) continue;
    const y = cy - (v - value) / perPixel;
    ctx.strokeStyle = "rgba(255,247,226,0.65)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - 30, y);
    ctx.lineTo(x - 14, y);
    ctx.stroke();
    text(ctx, String(v), x + 16, y + 5, 14, "rgba(255,247,226,0.88)", "center", 600);
  }
  ctx.restore();
  // Current-value window in the middle of the tape.
  ctx.beginPath();
  ctx.roundRect(x - 44, cy - 24, 88, 48, 9);
  ctx.fillStyle = "#0d2438";
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, format(value), x, cy + 2, 24, CREAM);
  text(ctx, `${label} ${unit}`, x, cy + 19, 11, GOLD);
}

function bar(ctx, x, y, w, label, frac, colour) {
  text(ctx, label, x, y - 6, 12, "rgba(255,247,226,0.9)", "left", 700);
  ctx.beginPath();
  ctx.roundRect(x, y, w, 13, 6);
  ctx.fillStyle = "rgba(255,247,226,0.18)";
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(8, w * clamp(frac, 0, 1)), 13, 6);
  ctx.fillStyle = frac < 0.22 ? "#ff6b57" : colour;
  ctx.fill();
}

function missionCard(ctx, state) {
  const mission = state.mission;
  panel(ctx, 22, 22, 292, 118, 16);
  text(ctx, mission.name.toUpperCase(), 40, 52, 17, GOLD, "left");
  const ringsDone = state.gates.filter((g) => g.state === "passed").length;
  const docksDone = state.docks.filter((d) => d.state === "done").length;
  let line = `Rings ${ringsDone}/${state.gates.length}`;
  if (state.docks.length) line += `   Parcels ${docksDone}/${state.docks.length} (${state.parcelsLeft} aboard)`;
  text(ctx, line, 40, 80, 16, CREAM, "left", 600);
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  text(ctx, `Score ${state.score}    Time ${mins}:${String(secs).padStart(2, "0")}`, 40, 106, 16, CREAM, "left", 600);
  const objective = state.nextGate < state.gates.length
    ? `Next: ring ${state.nextGate + 1} — follow the beacon`
    : state.docks.some((d) => d.state !== "done")
      ? "Next: drop parcels on the amber docks (E)"
      : "Next: land on the home strip, gear down (G)";
  text(ctx, objective, 40, 130, 13.5, "rgba(255,247,226,0.85)", "left", 600);
}

function nextGateArrow(ctx, state, renderer) {
  const gate = state.gates[state.nextGate];
  const target = gate || { x: 0, y: 60, z: 40 };
  const [sx, sy, depth] = renderer.project(target.x, target.y, target.z);
  const p = state.plane;
  const dist = Math.round(Math.hypot(target.x - p.x, target.y - p.y, target.z - p.z));
  if (depth > 0 && sx > 90 && sx < W - 90 && sy > 90 && sy < H - 90) {
    // On screen: a small diamond marker with the range.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    text(ctx, `${dist} m`, sx, sy - 22, 14, GOLD);
    return;
  }
  // Off screen: an arrow pinned to the edge, pointing the way home.
  const angle = Math.atan2(sy - H / 2, sx - W / 2);
  const ex = clamp(sx, 70, W - 70);
  const ey = clamp(sy, 110, H - 110);
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(depth > 0 ? angle : angle + Math.PI);
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -12);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-12, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  text(ctx, `${dist} m`, ex, ey + 34, 14, GOLD);
}

function reticle(ctx, state) {
  const p = state.plane;
  const cx = W / 2;
  const cy = H / 2 - 26;
  ctx.strokeStyle = "rgba(255,247,226,0.9)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.stroke();
  for (const [dx, dy] of [[-34, 0], [34, 0], [0, -34], [0, 34]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 0.62, cy + dy * 0.62);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
  }
  // Flight-path marker drifts with vertical speed.
  const fy = clamp(cy - p.verticalSpeed * 2.2, cy - 70, cy + 70);
  ctx.strokeStyle = GOLD;
  ctx.beginPath();
  ctx.arc(cx, fy, 7, 0, Math.PI * 2);
  ctx.moveTo(cx - 20, fy);
  ctx.lineTo(cx - 8, fy);
  ctx.moveTo(cx + 8, fy);
  ctx.lineTo(cx + 20, fy);
  ctx.stroke();
  if (p.stalled) {
    const blink = Math.sin(state.clock * 9) > -0.2;
    if (blink) text(ctx, "STALL — nose down, add throttle", cx, cy + 96, 21, "#ff6b57");
  } else if (p.fuel < 18 && p.airborne) {
    text(ctx, "LOW FUEL — head for the strip", cx, cy + 96, 19, "#ffb703");
  }
}

function popups(ctx, state) {
  state.popups.forEach((popup, i) => {
    const age = state.clock - popup.at;
    if (age > 1.9) return;
    const rise = age * 44;
    const alpha = clamp(1.9 - age, 0, 1);
    ctx.globalAlpha = alpha;
    text(ctx, popup.text, W / 2, H * 0.34 - rise - i * 6, popup.big ? 34 : 24,
      popup.colour || GOLD);
    ctx.globalAlpha = 1;
  });
  if (state.combo > 1 && state.comboExpires > state.clock) {
    const left = state.comboExpires - state.clock;
    text(ctx, `COMBO ×${(1 + (state.combo - 1) * 0.25).toFixed(2)}`, W / 2, 112, 22, GOLD);
    ctx.beginPath();
    ctx.roundRect(W / 2 - 80, 122, 160 * clamp(left / 14, 0, 1), 6, 3);
    ctx.fillStyle = GOLD;
    ctx.fill();
  }
}

function tutorial(ctx, state) {
  if (state.missionIndex !== 0 || state.phase !== "flying") return;
  const step = TUTORIAL.find((t) => state.elapsed < t.until);
  if (!step) return;
  const w = 640;
  panel(ctx, W / 2 - w / 2, H - 148, w, 52, 26);
  text(ctx, step.text, W / 2, H - 115, 18, CREAM, "center", 600);
}

export function drawHud(ctx, state, renderer) {
  const p = state.plane;
  headingTape(ctx, p);
  missionCard(ctx, state);
  // Speed in knots for flavour, altitude in metres above the valley.
  tape(ctx, 78, "SPD", p.speed * 1.94, "kt", 0.55, (v) => String(Math.round(v)));
  tape(ctx, W - 78, "ALT", Math.max(0, p.y), "m", 1.5, (v) => String(Math.round(v)));
  reticle(ctx, state);
  nextGateArrow(ctx, state, renderer);
  popups(ctx, state);
  tutorial(ctx, state);

  panel(ctx, W / 2 - 252, H - 66, 504, 52, 14);
  bar(ctx, W / 2 - 232, H - 42, 140, "THROTTLE", p.throttle, "#37e08b");
  bar(ctx, W / 2 - 70, H - 42, 140, "FUEL", p.fuel / 100, GOLD);
  bar(ctx, W / 2 + 92, H - 42, 140, "HULL", p.hull / 100, "#6ec6ff");
  text(ctx, p.gearDown ? "GEAR ▼" : "GEAR ▲", W - 78, H - 178, 14,
    p.gearDown ? "#37e08b" : "rgba(255,247,226,0.75)");
  if (state.phase === "paused") {
    panel(ctx, W / 2 - 190, H / 2 - 70, 380, 120, 18);
    text(ctx, "Paused", W / 2, H / 2 - 16, 36, CREAM);
    text(ctx, "P to fly on · R to restart · M to mute", W / 2, H / 2 + 22, 16,
      "rgba(255,247,226,0.85)", "center", 600);
  }
}
