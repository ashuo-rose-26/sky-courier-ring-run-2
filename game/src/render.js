// Chase-camera renderer on plain canvas: projected terrain mesh with
// river glint and snow fog, fluffy billboard clouds, golden rings,
// pines, cottages, the home strip and the little mail plane herself.

import { VIEW, WORLD, clamp, lerp } from "./config.js";
import { terrainHeight, isWater, riverCentreX } from "./world.js";

const FOG = [196, 222, 238];
const mix = (a, b, t) => [
  Math.round(lerp(a[0], b[0], t)),
  Math.round(lerp(a[1], b[1], t)),
  Math.round(lerp(a[2], b[2], t)),
];
const css = (c, alpha = 1) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
const cellHash = (x, z) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  const W = VIEW.width;
  const H = VIEW.height;
  let cam = null;

  // Camera sits behind and above the plane, easing with her bank so
  // turns feel flown rather than snapped. Cockpit mode hugs closer.
  function placeCamera(state) {
    const p = state.plane;
    const cockpit = state.cameraMode === 1;
    const dist = cockpit ? 7 : 46;
    const lift = cockpit ? 4.5 : 15;
    const backX = p.x - Math.sin(p.heading) * dist;
    const backZ = p.z - Math.cos(p.heading) * dist;
    const ground = terrainHeight(backX, backZ);
    const y = Math.max(p.y + lift, ground + 9);
    const yaw = p.heading + p.bank * 0.12;
    const pitch = p.pitch * 0.38 - 0.075;
    const f = [
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    ];
    const r = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const u = [
      f[1] * r[2] - f[2] * r[1],
      f[2] * r[0] - f[0] * r[2],
      f[0] * r[1] - f[1] * r[0],
    ];
    cam = { x: backX, y, z: backZ, f, r, u, yaw, pitch, cockpit };
    return cam;
  }

  // World point -> camera space [right, up, forward].
  function toCam(x, y, z) {
    const dx = x - cam.x;
    const dy = y - cam.y;
    const dz = z - cam.z;
    return [
      dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2],
      dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2],
      dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2],
    ];
  }

  function project(c) {
    const scale = VIEW.focal / Math.max(c[2], 1);
    return [W / 2 + c[0] * scale, H / 2 - c[1] * scale, c[2], scale];
  }

  // Clip a camera-space polygon against the near plane, then paint it.
  function poly(points, fill, stroke) {
    let pts = points;
    const clipped = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const aIn = a[2] >= 6;
      const bIn = b[2] >= 6;
      if (aIn) clipped.push(a);
      if (aIn !== bIn) {
        const t = (6 - a[2]) / (b[2] - a[2]);
        clipped.push([
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          6,
        ]);
      }
    }
    pts = clipped;
    if (pts.length < 3) return;
    ctx.beginPath();
    pts.forEach((c, i) => {
      const [sx, sy] = project(c);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  const worldPoly = (points, fill, stroke) =>
    poly(points.map(([x, y, z]) => toCam(x, y, z)), fill, stroke);

  function fogged(colour, depth, extra = 0) {
    const t = clamp((depth - 700) / 3400 + extra, 0, 0.88);
    return css(mix(colour, FOG, t));
  }

  function drawSky(state) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#4f9fd8");
    grad.addColorStop(0.42, "#8fc9ec");
    grad.addColorStop(0.68, "#cfe9f4");
    grad.addColorStop(1, "#f6e3bd");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Morning sun, fixed over the eastern peaks, with a soft halo.
    const sun = toCam(cam.x + 4200, cam.y + 1500, cam.z - 2600);
    if (sun[2] > 0) {
      const [sx, sy] = project(sun);
      const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 260);
      halo.addColorStop(0, "rgba(255,244,196,0.95)");
      halo.addColorStop(0.25, "rgba(255,226,150,0.45)");
      halo.addColorStop(1, "rgba(255,226,150,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(sx - 260, sy - 260, 520, 520);
      ctx.beginPath();
      ctx.arc(sx, sy, 34, 0, Math.PI * 2);
      ctx.fillStyle = "#fff3c4";
      ctx.fill();
    }
    void state;
  }

  function groundColour(x, z, h, slope, depth, clock) {
    if (isWater(x, z)) {
      // River surface: deep teal with fine sun glints crawling downstream.
      const glint = Math.sin(z * 0.34 - clock * 3.1 + Math.sin(x * 0.21) * 2.4)
        + 0.6 * Math.sin(x * 0.53 + z * 0.12 - clock * 1.7);
      const sparkle = clamp((glint - 0.85) * 1.4, 0, 1);
      const base = mix([34, 112, 152], [150, 214, 232], sparkle);
      return fogged(base, depth);
    }
    const riverDist = Math.abs(x - riverCentreX(z));
    let colour;
    if (riverDist < 132 && h < 22 && Math.hypot(x, z - 40) > 520) colour = [214, 196, 148]; // sandy banks
    else if (h > 330) colour = [244, 248, 252];                          // snowfields
    else if (h > 245) colour = mix([128, 122, 116], [232, 238, 246], (h - 245) / 85);
    else if (slope > 30) colour = [122, 110, 96];                        // bare rock
    else {
      const patch = cellHash(Math.floor(x / 340), Math.floor(z / 340));
      colour = patch > 0.66 ? [74, 138, 78] : patch > 0.32 ? [94, 160, 84] : [112, 174, 90];
      if (h > 150) colour = mix(colour, [96, 128, 92], 0.45);
      // Gentle per-cell shading so hills read as relief, not quilt.
      const shade = 0.96 + cellHash(Math.floor(x / 64), Math.floor(z / 64)) * 0.08;
      colour = colour.map((v) => Math.min(255, Math.round(v * shade)));
    }
    // Snowy heights sit in extra mist, per the snowline brief.
    const mist = h > 260 ? clamp((h - 260) / 500, 0, 0.35) : 0;
    return fogged(colour, depth, mist);
  }

  function drawTerrain(state) {
    const step = 64;
    const extent = 3584;
    const originX = Math.round((cam.x - extent / 2) / step) * step;
    const originZ = Math.round((cam.z - extent / 2) / step) * step;
    const n = Math.floor(extent / step);
    const heights = [];
    for (let i = 0; i <= n; i++) {
      heights.push([]);
      for (let j = 0; j <= n; j++) {
        heights[i].push(terrainHeight(originX + i * step, originZ + j * step));
      }
    }
    const quads = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = originX + i * step;
        const z = originZ + j * step;
        const corners = [
          [x, heights[i][j], z],
          [x + step, heights[i + 1][j], z],
          [x + step, heights[i + 1][j + 1], z + step],
          [x, heights[i][j + 1], z + step],
        ];
        const cx = x + step / 2;
        const cz = z + step / 2;
        const depth = toCam(cx, (heights[i][j] + heights[i + 1][j + 1]) / 2, cz)[2];
        if (depth < -step) continue;
        const slope = Math.max(
          Math.abs(heights[i][j] - heights[i + 1][j]),
          Math.abs(heights[i][j] - heights[i][j + 1]),
        );
        quads.push({ corners, cx, cz, depth, slope,
          h: (heights[i][j] + heights[i + 1][j] + heights[i][j + 1] + heights[i + 1][j + 1]) / 4 });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    ctx.lineWidth = 1.2;
    for (const q of quads) {
      const fill = groundColour(q.cx, q.cz, q.h, q.slope, q.depth, state.clock);
      // Stroking in the fill colour seals hairline gaps between cells.
      worldPoly(q.corners, fill, fill);
    }
  }

  function drawRunway(state) {
    const r = WORLD.runway;
    const y = r.height + 0.6;
    worldPoly(
      [[-r.halfWidth, y, r.zNear], [r.halfWidth, y, r.zNear],
       [r.halfWidth, y, r.zFar], [-r.halfWidth, y, r.zFar]],
      "#4a5058",
    );
    // Threshold piano keys and centreline dashes.
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    for (let i = -2; i <= 2; i++) {
      worldPoly(
        [[i * 9 - 2.4, y + 0.15, r.zNear + 8], [i * 9 + 2.4, y + 0.15, r.zNear + 8],
         [i * 9 + 2.4, y + 0.15, r.zNear + 52], [i * 9 - 2.4, y + 0.15, r.zNear + 52]],
        "rgba(255,255,255,0.92)",
      );
    }
    for (let z = r.zNear + 90; z < r.zFar - 40; z += 74) {
      worldPoly(
        [[-1.6, y + 0.15, z], [1.6, y + 0.15, z], [1.6, y + 0.15, z + 36], [-1.6, y + 0.15, z + 36]],
        "rgba(255,255,255,0.85)",
      );
    }
    // Edge lights, lit like the instruments: warm dots down both sides.
    for (let z = r.zNear; z <= r.zFar; z += 60) {
      for (const side of [-1, 1]) {
        const c = toCam(side * (r.halfWidth + 5), y + 2, z);
        if (c[2] < 8) continue;
        const [sx, sy, , scale] = project(c);
        const glow = clamp(scale * 1.6, 1.6, 7);
        ctx.beginPath();
        ctx.arc(sx, sy, glow, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,196,86,0.9)";
        ctx.fill();
      }
    }
    void state;
  }

  function drawDocks(state) {
    for (const dock of state.docks) {
      const done = dock.state === "done";
      const ringPts = [];
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const x = dock.x + Math.sin(a) * dock.radius;
        const z = dock.z + Math.cos(a) * dock.radius;
        ringPts.push([x, terrainHeight(x, z) + 2.5, z]);
      }
      ctx.lineWidth = 4;
      worldPoly(ringPts, done ? "rgba(90,200,120,0.20)" : "rgba(255,170,60,0.20)",
        done ? "rgba(90,200,120,0.9)" : "rgba(255,170,60,0.95)");
      const c = toCam(dock.x, dock.y + 46, dock.z);
      if (c[2] > 10) {
        const [sx, sy, , scale] = project(c);
        ctx.font = `700 ${clamp(scale * 22, 12, 30)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = done ? "#2e8b57" : "#b96a00";
        ctx.fillText(done ? "✓" : "✉", sx, sy);
      }
    }
  }

  function drawPinesAndHouses(state) {
    const items = [];
    for (const pine of state.pines) {
      const depth = toCam(pine.x, pine.y, pine.z)[2];
      if (depth > 12 && depth < 2100) items.push({ kind: "pine", ...pine, depth });
    }
    for (const house of state.houses) {
      const depth = toCam(house.x, house.y, house.z)[2];
      if (depth > 12 && depth < 2600) items.push({ kind: "house", ...house, depth });
    }
    items.sort((a, b) => b.depth - a.depth);
    for (const item of items) {
      if (item.kind === "pine") drawPine(item);
      else drawHouse(item);
    }
  }

  function drawPine(pine) {
    const base = toCam(pine.x, pine.y, pine.z);
    const top = toCam(pine.x, pine.y + pine.size, pine.z);
    if (base[2] < 10) return;
    const [bx, by, , scale] = project(base);
    const [, ty] = project(top);
    const w = clamp(pine.size * 0.42 * scale, 1, 46);
    const greens = [[38, 96, 58], [48, 116, 66], [58, 132, 74]];
    ctx.fillStyle = fogged(greens[Math.floor(pine.tone * 3) % 3], pine.depth);
    for (let tier = 0; tier < 3; tier++) {
      const t = tier / 3;
      const yBase = by - (by - ty) * t * 0.72;
      const yTop = by - (by - ty) * (0.42 + t * 0.58);
      const half = w * (1 - t * 0.42);
      ctx.beginPath();
      ctx.moveTo(bx - half, yBase);
      ctx.lineTo(bx + half, yBase);
      ctx.lineTo(bx, yTop);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawHouse(house) {
    const w = house.w / 2;
    const wallH = house.w * 0.52;
    const y = house.y;
    const walls = house.roof > 0.5 ? "#f3e4c8" : "#e8dcc4";
    const roof = house.roof > 0.5 ? "#b4552d" : "#8a4a3a";
    // South wall and roof slab; simple, sunlit, readable at distance.
    worldPoly(
      [[house.x - w, y, house.z - w], [house.x + w, y, house.z - w],
       [house.x + w, y + wallH, house.z - w], [house.x - w, y + wallH, house.z - w]],
      fogged([243, 228, 200], house.depth),
    );
    worldPoly(
      [[house.x - w - 4, y + wallH, house.z - w - 4], [house.x + w + 4, y + wallH, house.z - w - 4],
       [house.x, y + wallH + w * 0.72, house.z], [house.x, y + wallH + w * 0.72, house.z]],
      fogged([180, 85, 45], house.depth),
    );
    void walls; void roof;
  }

  function drawRing(state, gate, index) {
    const isNext = index === state.nextGate;
    const passed = gate.state === "passed";
    const pulse = isNext ? 1 + Math.sin(state.clock * 3.2) * 0.025 : 1;
    const radius = gate.radius * pulse;
    const right = [Math.cos(gate.yaw), 0, -Math.sin(gate.yaw)];

    if (isNext) {
      // Beacon pillar so the next gate reads from across the valley.
      worldPoly(
        [[gate.x - 3, gate.y - radius, gate.z], [gate.x + 3, gate.y - radius, gate.z],
         [gate.x + 3, gate.y + 320, gate.z], [gate.x - 3, gate.y + 320, gate.z]],
        "rgba(255,205,84,0.16)",
      );
    }

    const segments = 44;
    const points = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      points.push(toCam(
        gate.x + right[0] * Math.cos(a) * radius,
        gate.y + Math.sin(a) * radius,
        gate.z + right[2] * Math.cos(a) * radius,
      ));
    }
    const depth = toCam(gate.x, gate.y, gate.z)[2];
    if (depth < 4) return;
    const width = clamp((VIEW.focal / Math.max(depth, 30)) * 3.4, 2.5, 26);
    const stroke = (colour, w) => {
      ctx.beginPath();
      let pen = false;
      for (const c of points) {
        if (c[2] < 6) { pen = false; continue; }
        const [sx, sy] = project(c);
        if (!pen) { ctx.moveTo(sx, sy); pen = true; }
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      ctx.lineJoin = "round";
      ctx.stroke();
    };
    if (passed) {
      stroke("rgba(96,205,130,0.55)", width * 0.7);
    } else if (isNext) {
      stroke("rgba(255,166,0,0.35)", width * 2.1);   // outer glow
      stroke("#ffb703", width);
      stroke("#ffe9a8", width * 0.42);               // lit inner edge
    } else {
      stroke("rgba(255,183,3,0.62)", width * 0.8);
      stroke("rgba(255,233,168,0.5)", width * 0.3);
    }
    // Little pennants at the crown of the next ring.
    if (isNext && depth < 1600) {
      const top = toCam(gate.x, gate.y + radius, gate.z);
      const [sx, sy, , scale] = project(top);
      const s = clamp(scale * 9, 4, 22);
      ctx.fillStyle = "#e4572e";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + s * 1.7, sy + s * 0.42);
      ctx.lineTo(sx, sy + s * 0.85);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawClouds(state) {
    const visible = [];
    for (const cloud of state.clouds) {
      const x = cloud.x + ((state.clock * cloud.drift) % 400);
      const c = toCam(x, cloud.y, cloud.z);
      if (c[2] > 30 && c[2] < 6200) visible.push({ cloud, x, depth: c[2] });
    }
    visible.sort((a, b) => b.depth - a.depth);
    for (const { cloud, x, depth } of visible) {
      const puffs = cloud.puffs
        .map((puff) => ({ puff, c: toCam(x + puff.dx, cloud.y + puff.dy, cloud.z + puff.dz) }))
        .filter(({ c }) => c[2] > 24)
        .sort((a, b) => b.c[2] - a.c[2]);
      for (const { puff, c } of puffs) {
        const [sx, sy, , scale] = project(c);
        const r = puff.r * scale;
        if (r < 2 || sx < -r * 2 || sx > W + r * 2 || sy < -r * 2 || sy > H + r * 2) continue;
        // Fade out clouds the camera is inside, so they never white
        // out the whole frame; distant ones melt into the haze.
        const nearFade = clamp((depth - 130) / 320, 0, 1);
        const fade = clamp(1.15 - depth / 6200, 0.35, 0.96) * nearFade;
        if (fade <= 0.01) continue;
        // Shaded belly first, then the sunlit crown: that layering is
        // what makes a cluster of puffs read as one fluffy cloud.
        // Puffs are flattened ellipses, wider than they are tall.
        ctx.beginPath();
        ctx.ellipse(sx, sy + r * 0.2, r * 1.02, r * 0.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(168,192,220,${0.5 * fade})`;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(sx, sy, r * 1.08, r * 0.68, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${0.88 * fade})`;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(sx - r * 0.26, sy - r * 0.28, r * 0.58, r * 0.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,252,244,${0.75 * fade})`;
        ctx.fill();
      }
    }
  }

  function drawParcelsAndParticles(state) {
    for (const parcel of state.parcels) {
      const c = toCam(parcel.x, parcel.y, parcel.z);
      if (c[2] < 8) continue;
      const [sx, sy, , scale] = project(c);
      const s = clamp(scale * 5, 3, 18);
      ctx.fillStyle = "#c98a4b";
      ctx.fillRect(sx - s / 2, sy - s / 2, s, s * 0.8);
      ctx.strokeStyle = "#8a5a2b";
      ctx.strokeRect(sx - s / 2, sy - s / 2, s, s * 0.8);
      // Tiny parachute canopy.
      ctx.beginPath();
      ctx.arc(sx, sy - s * 0.9, s * 0.85, Math.PI, 0);
      ctx.fillStyle = "rgba(255,240,214,0.95)";
      ctx.fill();
    }
    for (const particle of state.particles) {
      const c = toCam(particle.x, particle.y, particle.z);
      if (c[2] < 8) continue;
      const [sx, sy, , scale] = project(c);
      const r = clamp(scale * particle.size, 1, 9);
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = particle.colour.replace("A", String(clamp(particle.life, 0, 1)));
      ctx.fill();
    }
  }

  function drawPlaneShadow(state) {
    const p = state.plane;
    const ground = terrainHeight(p.x, p.z);
    const height = p.y - ground;
    if (height > 420) return;
    const c = toCam(p.x, ground + 1.2, p.z);
    if (c[2] < 10) return;
    const [sx, sy, , scale] = project(c);
    const w = clamp(scale * 26, 4, 90) * clamp(1 - height / 700, 0.4, 1);
    ctx.beginPath();
    ctx.ellipse(sx, sy, w, w * 0.22, -p.bank * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(20,40,30,${clamp(0.34 - height / 1600, 0.05, 0.34)})`;
    ctx.fill();
  }

  // The mail plane from behind: cream fuselage, teal wings, red tail,
  // spinning prop disc, lit tail lamp. Rolls with her bank.
  function drawPlane(state) {
    const p = state.plane;
    const c = toCam(p.x, p.y, p.z);
    if (c[2] < 3) return;
    const [cx, cy, , scale] = project(c);
    // The drawing is authored ~240px across; scale it to sit in the
    // lower centre of the chase view without swallowing the valley.
    const s = clamp(scale * 0.108, 0.35, 2.1) * (cam.cockpit ? 1.5 : 1);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-p.bank * 0.92);
    const wing = 112 * s;
    const body = 38 * s;

    // Tailplane and fin.
    ctx.fillStyle = "#c8432b";
    ctx.beginPath();
    ctx.moveTo(-wing * 0.34, body * 0.52);
    ctx.lineTo(wing * 0.34, body * 0.52);
    ctx.lineTo(wing * 0.27, body * 0.78);
    ctx.lineTo(-wing * 0.27, body * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-body * 0.16, body * 0.75);
    ctx.lineTo(0, -body * 0.72);
    ctx.lineTo(body * 0.2, body * 0.75);
    ctx.closePath();
    ctx.fillStyle = "#e4572e";
    ctx.fill();

    // Main wing with aileron shading and cream tips.
    const wingGrad = ctx.createLinearGradient(-wing, 0, wing, 0);
    wingGrad.addColorStop(0, "#0f6a6e");
    wingGrad.addColorStop(0.5, "#1b9aaa");
    wingGrad.addColorStop(1, "#0f6a6e");
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-wing, -body * 0.1);
    ctx.quadraticCurveTo(-wing * 0.4, -body * 0.52, 0, -body * 0.42);
    ctx.quadraticCurveTo(wing * 0.4, -body * 0.52, wing, -body * 0.1);
    ctx.lineTo(wing * 0.94, body * 0.34);
    ctx.quadraticCurveTo(0, body * 0.08, -wing * 0.94, body * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff3d6";
    ctx.fillRect(-wing, -body * 0.12, wing * 0.09, body * 0.4);
    ctx.fillRect(wing * 0.91, -body * 0.12, wing * 0.09, body * 0.4);
    // Navigation lamps: red port, green starboard, both lit.
    for (const [x, colour] of [[-wing * 0.97, "#ff4d4d"], [wing * 0.97, "#37e08b"]]) {
      ctx.beginPath();
      ctx.arc(x, body * 0.08, Math.max(2.2, 3.4 * s), 0, Math.PI * 2);
      ctx.fillStyle = colour;
      ctx.fill();
    }

    // Fuselage, canopy glass and the post stripe.
    const bodyGrad = ctx.createLinearGradient(0, -body, 0, body);
    bodyGrad.addColorStop(0, "#fff8e7");
    bodyGrad.addColorStop(0.65, "#f2dfba");
    bodyGrad.addColorStop(1, "#d9b978");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, body * 0.18, body * 0.52, body * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e4572e";
    ctx.fillRect(-body * 0.52, body * 0.42, body * 1.04, body * 0.16);
    ctx.beginPath();
    ctx.ellipse(0, -body * 0.34, body * 0.34, body * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#274b63";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-body * 0.12, -body * 0.48, body * 0.13, body * 0.2, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(190,230,255,0.85)";
    ctx.fill();

    // Propeller disc, blurred by speed, plus spinner.
    if (p.throttle > 0.03 || p.speed > 8) {
      ctx.beginPath();
      ctx.ellipse(0, -body * 0.92, wing * 0.3, body * 0.16, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(40,48,56,0.20)";
      ctx.fill();
      const a = state.clock * (18 + p.throttle * 46);
      ctx.strokeStyle = "rgba(40,48,56,0.55)";
      ctx.lineWidth = Math.max(2, 4 * s);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * wing * 0.3, -body * 0.92 + Math.sin(a) * body * 0.14);
      ctx.lineTo(-Math.cos(a) * wing * 0.3, -body * 0.92 - Math.sin(a) * body * 0.14);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, -body * 0.92, body * 0.17, 0, Math.PI * 2);
    ctx.fillStyle = "#c8432b";
    ctx.fill();

    // Fixed gear legs when the wheels are down.
    if (p.gearDown) {
      ctx.strokeStyle = "#3c4650";
      ctx.lineWidth = Math.max(2, 3.4 * s);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * body * 0.34, body * 0.72);
        ctx.lineTo(side * body * 0.62, body * 1.28);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(side * body * 0.64, body * 1.36, body * 0.15, body * 0.24, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#22282e";
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function draw(state) {
    placeCamera(state);
    drawSky(state);
    drawTerrain(state);
    drawRunway(state);
    drawDocks(state);
    drawPinesAndHouses(state);
    // Far rings first so the next gate paints over its neighbours.
    const order = state.gates
      .map((gate, index) => ({ gate, index, depth: toCam(gate.x, gate.y, gate.z)[2] }))
      .sort((a, b) => b.depth - a.depth);
    for (const { gate, index } of order) drawRing(state, gate, index);
    drawPlaneShadow(state);
    drawParcelsAndParticles(state);
    drawClouds(state);
    if (!cam.cockpit) drawPlane(state);
    else drawCockpitFrame(state);
  }

  // A simple lit cockpit rim for camera mode 1: glareshield, two
  // glowing dials and the nose, so instruments read as flown.
  function drawCockpitFrame(state) {
    const p = state.plane;
    ctx.fillStyle = "#22303c";
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H - 118);
    ctx.quadraticCurveTo(W / 2, H - 196, W, H - 118);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f2dfba";
    ctx.beginPath();
    ctx.ellipse(W / 2, H - 138, 150, 44, 0, Math.PI, 0);
    ctx.fill();
    const dial = (x, label, frac) => {
      ctx.beginPath();
      ctx.arc(x, H - 104, 34, 0, Math.PI * 2);
      ctx.fillStyle = "#101c26";
      ctx.fill();
      ctx.strokeStyle = "#f2b63c";
      ctx.lineWidth = 3;
      ctx.stroke();
      const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, H - 104);
      ctx.lineTo(x + Math.cos(a) * 25, H - 104 + Math.sin(a) * 25);
      ctx.strokeStyle = "#ffe9a8";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.font = "700 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffe9a8";
      ctx.fillText(label, x, H - 80);
    };
    dial(W / 2 - 190, "SPEED", clamp(p.speed / 100, 0, 1));
    dial(W / 2 + 190, "ALT", clamp(p.y / 700, 0, 1));
    dial(W / 2, "RPM", p.throttle);
  }

  return { draw, project: (x, y, z) => project(toCam(x, y, z)), camera: () => cam };
}
