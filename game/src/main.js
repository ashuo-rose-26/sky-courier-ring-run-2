// Sky Courier: Ring Run — game flow. Menu, three sorties, scoring
// with rim/centre bonuses and combo chimes, parcel drops, landings,
// debrief grades, an autopilot attract mode behind the menu, and
// deterministic ?shot=N scenes used to take the entry screenshots.

import { MISSIONS, SCORING, clamp, wrapAngle } from "./config.js";
import { buildCourse, buildDocks, buildClouds, buildPines, buildVillage, terrainHeight } from "./world.js";
import { newPlane, stepFlight, touchdown, applyTouchdown, ringCrossing } from "./flight.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { createRenderer } from "./render.js";
import { drawHud } from "./hud.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const menuEl = document.getElementById("menu");
const debriefEl = document.getElementById("debrief");
const toastEl = document.getElementById("toast");
const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);

const state = {
  phase: "menu", // menu | flying | paused | debrief
  missionIndex: 0,
  mission: MISSIONS[0],
  plane: newPlane(),
  gates: buildCourse("valley"),
  docks: [],
  clouds: buildClouds(),
  pines: buildPines(),
  houses: buildVillage(),
  parcels: [],
  parcelsLeft: 0,
  particles: [],
  popups: [],
  nextGate: 0,
  score: 0,
  combo: 0,
  comboExpires: 0,
  elapsed: 0,
  clock: 0,
  cameraMode: 0,
  landed: false,
  smoothLanding: false,
  best: {},
};

try {
  state.best = JSON.parse(localStorage.getItem("sky-courier-best") || "{}");
} catch {
  state.best = {};
}

function toast(message, ms = 2600) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toastEl.classList.add("hidden"), ms);
}

function popup(text, colour = "#ffc454", big = false) {
  state.popups.push({ text, colour, big, at: state.clock });
  if (state.popups.length > 4) state.popups.shift();
}

function burst(x, y, z, colour, count = 26, speed = 26) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 0.9 - 0.2;
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.random(),
      vy: up * speed,
      vz: Math.sin(a) * speed * Math.random(),
      size: 1.6 + Math.random() * 2.4,
      life: 1,
      colour,
    });
  }
}

function startMission(index) {
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.plane = newPlane();
  state.plane.fuel = state.mission.fuel;
  state.gates = buildCourse(state.mission.route);
  state.docks = buildDocks(state.mission.route);
  state.parcels = [];
  state.parcelsLeft = state.mission.parcels;
  state.particles = [];
  state.popups = [];
  state.nextGate = 0;
  state.score = 0;
  state.combo = 0;
  state.comboExpires = 0;
  state.elapsed = 0;
  state.landed = false;
  state.smoothLanding = false;
  state.phase = "flying";
  menuEl.classList.add("hidden");
  debriefEl.classList.add("hidden");
  audio.unlock();
  toast(`${state.mission.name} — throttle up with W, rotate gently ↑`, 3400);
}

function objectivesDone() {
  return state.nextGate >= state.gates.length &&
    state.docks.every((dock) => dock.state === "done");
}

function finishSortie(reason) {
  state.phase = "debrief";
  const mission = state.mission;
  const rings = state.gates.filter((g) => g.state === "passed").length;
  let timeBonus = 0;
  if (reason === "landed" && objectivesDone()) {
    timeBonus = Math.max(0, Math.round((mission.parSeconds - state.elapsed) * 6));
    state.score += timeBonus;
  }
  const maxScore = state.gates.length * (SCORING.ring + SCORING.centreBonus) +
    state.docks.length * SCORING.parcel + SCORING.smoothLanding + 400;
  const share = clamp(state.score / maxScore, 0, 1);
  const grade = reason !== "landed" || !objectivesDone() ? "—"
    : share > 0.82 ? "S" : share > 0.64 ? "A" : share > 0.46 ? "B" : "C";
  const previousBest = state.best[mission.id] || 0;
  if (state.score > previousBest) {
    state.best[mission.id] = state.score;
    try { localStorage.setItem("sky-courier-best", JSON.stringify(state.best)); } catch { /* private mode */ }
  }
  const heading = reason === "landed"
    ? (objectivesDone() ? "Mail delivered. She's home." : "Down safe, but the route isn't done.")
    : reason === "field"
      ? "A field landing. The farmer sends his regards."
      : "She'll fly again after repairs.";
  debriefEl.innerHTML = `
    <p class="kicker">${mission.name}</p>
    <h2>${heading}</h2>
    <div class="grade">${grade}</div>
    <table>
      <tr><td>Rings threaded</td><td>${rings} / ${state.gates.length}</td></tr>
      ${state.docks.length ? `<tr><td>Parcels delivered</td><td>${state.docks.filter((d) => d.state === "done").length} / ${state.docks.length}</td></tr>` : ""}
      <tr><td>Time</td><td>${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, "0")}</td></tr>
      <tr><td>Fuel / hull left</td><td>${Math.round(state.plane.fuel)}% / ${Math.round(state.plane.hull)}%</td></tr>
      ${timeBonus ? `<tr><td>Swift-post bonus</td><td>+${timeBonus}</td></tr>` : ""}
      <tr><td>Score</td><td>${state.score}${state.score > previousBest && previousBest ? " (new best!)" : ""}</td></tr>
    </table>
    <button id="again" type="button">Fly it again</button>
    <button id="tomenu" type="button">All sorties</button>`;
  debriefEl.classList.remove("hidden");
  document.getElementById("again").addEventListener("click", () => startMission(state.missionIndex));
  document.getElementById("tomenu").addEventListener("click", showMenu);
  if (grade === "S" || grade === "A") audio.fanfare();
}

function showMenu() {
  state.phase = "menu";
  debriefEl.classList.add("hidden");
  menuEl.classList.remove("hidden");
  // Reset the attract-mode plane onto the valley circuit.
  state.missionIndex = 0;
  state.mission = MISSIONS[0];
  state.gates = buildCourse("valley");
  state.docks = [];
  state.nextGate = 1;
  state.gates[0].state = "passed";
  Object.assign(state.plane, newPlane(), {
    x: 120, y: 205, z: 980, heading: 0.5, speed: 66, throttle: 0.72,
    gearDown: false, airborne: true, fuel: 88, hull: 100,
  });
}

function scoreRing(kind, gate) {
  const chained = state.clock < state.comboExpires;
  state.combo = chained ? state.combo + 1 : 1;
  state.comboExpires = state.clock + SCORING.comboWindow;
  const multiplier = 1 + (state.combo - 1) * SCORING.comboStep;
  let points = SCORING.ring;
  let label = `Ring +${Math.round(points * multiplier)}`;
  if (kind === "centre") {
    points += SCORING.centreBonus;
    label = `Dead centre! +${Math.round(points * multiplier)}`;
  } else if (kind === "rim") {
    points += SCORING.rimBonus;
    label = `Rim kiss! +${Math.round(points * multiplier)}`;
  }
  state.score += Math.round(points * multiplier);
  popup(label, kind === "centre" ? "#ffe9a8" : "#ffc454", kind !== "through");
  burst(gate.x, gate.y, gate.z, "rgba(255,205,84,A)", kind === "centre" ? 42 : 26);
  audio.ring(state.combo - 1, kind);
}

function dropParcel() {
  if (state.parcelsLeft <= 0) {
    toast(state.docks.length ? "No parcels left aboard." : "This sortie carries no parcels.");
    return;
  }
  state.parcelsLeft -= 1;
  const p = state.plane;
  state.parcels.push({
    x: p.x, y: p.y - 4, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.55,
    vy: -2,
    vz: Math.cos(p.heading) * p.speed * 0.55,
  });
  popup("Parcel away!", "#fff7e2");
}

function updateParcels(dt) {
  for (const parcel of state.parcels) {
    parcel.vy = Math.max(parcel.vy - 22 * dt, -16); // parachute terminal speed
    parcel.vx *= 1 - dt * 0.7;
    parcel.vz *= 1 - dt * 0.7;
    parcel.x += parcel.vx * dt;
    parcel.y += parcel.vy * dt;
    parcel.z += parcel.vz * dt;
    const ground = terrainHeight(parcel.x, parcel.z);
    if (parcel.y <= ground + 2) {
      parcel.y = ground + 2;
      parcel.landed = true;
      const dock = state.docks.find((d) =>
        d.state !== "done" && Math.hypot(parcel.x - d.x, parcel.z - d.z) < d.radius);
      if (dock) {
        dock.state = "done";
        state.score += SCORING.parcel;
        popup(`Delivered! +${SCORING.parcel}`, "#8be08b", true);
        burst(parcel.x, parcel.y + 8, parcel.z, "rgba(139,224,139,A)", 30);
        audio.parcel();
      } else {
        popup("Parcel in the long grass…", "#ffb0a0");
        audio.missed();
      }
    }
  }
  state.parcels = state.parcels.filter((parcel) => !parcel.landed);
}

function updateParticles(dt) {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.z += particle.vz * dt;
    particle.vy -= 9 * dt;
    particle.life -= dt * 0.75;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
  state.popups = state.popups.filter((popupItem) => state.clock - popupItem.at < 2.1);
}

// Gentle autopilot: menu attract mode and the screenshot scenes.
// Steers for the next gate (or home), holds a cruise, never hurries.
function autopilotInput() {
  const p = state.plane;
  const gate = state.gates[state.nextGate];
  // No gate left: line up on final approach to the home strip.
  const target = gate || { x: 0, y: 64, z: 60 };
  const desired = Math.atan2(target.x - p.x, target.z - p.z);
  const turn = wrapAngle(desired - p.heading);
  const dist = Math.hypot(target.x - p.x, target.z - p.z);
  const climb = clamp((target.y - p.y) / Math.max(dist, 120), -0.32, 0.32);
  return {
    bank: clamp(turn * 1.35, -0.85, 0.85),
    pitch: clamp(climb * 2.4, -0.7, 0.7),
    throttle: p.speed < 64 ? 0.6 : p.speed > 82 ? -0.6 : 0,
    brake: false,
  };
}

function handleActions() {
  for (const action of input.drain()) {
    if (action === "pause" && (state.phase === "flying" || state.phase === "paused")) {
      state.phase = state.phase === "paused" ? "flying" : "paused";
    } else if (action === "restart" && state.phase !== "menu") {
      startMission(state.missionIndex);
    } else if (action === "camera") {
      state.cameraMode = (state.cameraMode + 1) % 2;
      toast(state.cameraMode ? "Cockpit view" : "Chase view", 1400);
    } else if (action === "mute") {
      toast(audio.toggleMute() ? "Sound off" : "Sound on", 1400);
    } else if (state.phase === "flying" && action === "gear") {
      state.plane.gearDown = !state.plane.gearDown;
      toast(state.plane.gearDown ? "Gear down" : "Gear up — cleaner, faster", 1500);
    } else if (state.phase === "flying" && action === "drop") {
      dropParcel();
    }
  }
}

function stepGame(dt) {
  state.clock += dt;
  handleActions();
  updateParticles(dt);

  if (state.phase === "menu") {
    const prev = { ...state.plane };
    stepFlight(state.plane, autopilotInput(), dt, 0, state.clock);
    const gate = state.gates[state.nextGate];
    if (ringCrossing(prev, state.plane, gate) && gate) {
      gate.state = "passed";
      state.nextGate += 1;
      if (state.nextGate >= state.gates.length) showMenu();
    }
    return;
  }
  if (state.phase !== "flying") return;

  state.elapsed += dt;
  const prev = { ...state.plane };
  const controls = state.autopilot ? autopilotInput() : input.sample();
  stepFlight(state.plane, controls, dt, state.mission.wind, state.clock);
  audio.update(state.plane);
  updateParcels(dt);

  const gate = state.gates[state.nextGate];
  const crossing = ringCrossing(prev, state.plane, gate);
  if (crossing === "missed") {
    popup("So close — circle back for that ring", "#ffb0a0");
    audio.missed();
    state.combo = 0;
    state.comboExpires = 0;
  } else if (crossing) {
    gate.state = "passed";
    state.nextGate += 1;
    scoreRing(crossing, gate);
    if (objectivesDone()) {
      popup("Route complete — bring her home", "#8be08b", true);
      toast("All objectives done. Land on the strip, gear down.", 3600);
    }
  }

  const result = touchdown(state.plane);
  if (result && state.elapsed > 4) {
    applyTouchdown(state.plane, result);
    burst(state.plane.x, state.plane.y + 3, state.plane.z,
      "rgba(216,196,146,A)", result.kind === "crash" ? 44 : 22, 18);
    audio.thud(result.kind === "crash");
    if (result.kind === "crash") {
      finishSortie("crash");
    } else if (result.kind === "landed" && objectivesDone()) {
      state.landed = true;
      state.smoothLanding = result.smooth;
      if (result.smooth) {
        state.score += SCORING.smoothLanding;
        popup(`Feather landing +${SCORING.smoothLanding}`, "#8be08b", true);
      }
      finishSortie("landed");
    } else if (result.kind === "landed") {
      toast("Touch-and-go! The route isn't finished — throttle up.", 3200);
    } else {
      toast("Field landing. Throttle up and climb out when ready.", 3400);
      if (state.plane.hull <= 0) finishSortie("field");
    }
  }
  if (state.plane.fuel <= 0 && !state.plane.airborne && state.plane.speed < 3) {
    finishSortie("field");
  }
}

function frame(now) {
  const dt = clamp((now - frame.last) / 1000, 0, 0.05);
  frame.last = now;
  stepGame(dt);
  renderer.draw(state);
  if (state.phase !== "menu") drawHud(ctx, state, renderer);
  requestAnimationFrame(frame);
}
frame.last = performance.now();

// Mission buttons on the menu panel.
const missionsEl = document.getElementById("missions");
MISSIONS.forEach((mission, index) => {
  const button = document.createElement("button");
  button.type = "button";
  const best = state.best[mission.id];
  button.innerHTML = `<b>${mission.name}</b><small>${mission.blurb}</small>` +
    `<small class="meta">${mission.meta}${best ? ` · best ${best}` : ""}</small>`;
  button.addEventListener("click", () => startMission(index));
  missionsEl.appendChild(button);
});
addEventListener("keydown", (event) => {
  if (state.phase === "menu" && ["1", "2", "3"].includes(event.key)) {
    startMission(Number(event.key) - 1);
  }
});

// Deterministic screenshot scenes (?shot=1..4): real renders of this
// same code, flown by the autopilot to a composed moment, then held.
function setupShot(n) {
  state.autopilot = true;
  menuEl.classList.add("hidden");
  debriefEl.classList.add("hidden");
  const place = (missionIndex, plane, done, extra = {}) => {
    startMission(missionIndex);
    menuEl.classList.add("hidden");
    toastEl.classList.add("hidden");
    Object.assign(state.plane, plane);
    for (let i = 0; i < done; i++) state.gates[i].state = "passed";
    state.nextGate = done;
    Object.assign(state, extra);
    state.phase = "flying";
  };
  if (n === 1) {
    place(0,
      { x: 215, y: 196, z: 1080, heading: 0.72, pitch: 0.04, bank: -0.34,
        speed: 71, throttle: 0.74, gearDown: false, airborne: true, fuel: 86, hull: 100 },
      1, { score: 1450, combo: 2, elapsed: 47 });
  } else if (n === 2) {
    place(1,
      { x: 150, y: 122, z: 1480, heading: 0.24, pitch: 0.02, bank: 0.18,
        speed: 64, throttle: 0.62, gearDown: false, airborne: true, fuel: 71, hull: 96 },
      2, { score: 1980, combo: 3, elapsed: 83, parcelsLeft: 2 });
    state.docks[0].state = "done";
  } else if (n === 3) {
    place(2,
      { x: 1080, y: 505, z: -1720, heading: -2.55, pitch: 0.05, bank: -0.3,
        speed: 74, throttle: 0.82, gearDown: false, airborne: true, fuel: 64, hull: 100 },
      2, { score: 2210, combo: 2, elapsed: 96 });
  } else {
    place(0,
      { x: 10, y: 92, z: -980, heading: 0.01, pitch: -0.08, bank: 0.04,
        speed: 51, throttle: 0.36, gearDown: true, airborne: true, fuel: 58, hull: 100 },
      8, { score: 3940, combo: 0, elapsed: 138 });
  }
  state.comboExpires = state.clock + 9;
  // Settle the scene: a second and a half of autopilot flight so the
  // bank, clouds and instruments all sit naturally in frame.
  for (let i = 0; i < 80; i++) stepGame(1 / 60);
  state.popups = [];
  renderer.draw(state);
  drawHud(ctx, state, renderer);
}

const shot = new URLSearchParams(location.search).get("shot");
if (shot) {
  setupShot(clamp(Number(shot) || 1, 1, 4));
} else {
  showMenu();
  requestAnimationFrame(frame);
}
