// Keyboard and mouse, folded into one small input state the physics
// step reads. Edge-triggered actions queue up for main.js to consume.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, down: false };
  const actions = [];

  const press = (name) => actions.push(name);

  addEventListener("keydown", (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    keys.add(key);
    if (key === "g") press("gear");
    if (key === "e") press("drop");
    if (key === "c") press("camera");
    if (key === "p" || key === "escape") press("pause");
    if (key === "r") press("restart");
    if (key === "m") press("mute");
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
    }
  });
  addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  addEventListener("blur", () => keys.clear());

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener("pointerdown", () => { mouse.down = true; });
  addEventListener("pointerup", () => { mouse.down = false; });
  canvas.addEventListener("pointerleave", () => { mouse.active = false; });

  const held = (...names) => names.some((n) => keys.has(n));
  const dead = (v, zone = 0.12) => (Math.abs(v) < zone ? 0 : v);

  return {
    // Continuous controls for this frame.
    sample() {
      let bank = (held("d", "arrowright") ? 1 : 0) - (held("a", "arrowleft") ? 1 : 0);
      let pitch = (held("arrowup") ? 1 : 0) - (held("arrowdown") ? 1 : 0);
      if (mouse.active && bank === 0) bank = dead(mouse.x) * 1.15;
      if (mouse.active && pitch === 0) pitch = dead(-mouse.y) * 1.05;
      return {
        bank: Math.max(-1, Math.min(1, bank)),
        pitch: Math.max(-1, Math.min(1, pitch)),
        throttle: (held("w", "shift") ? 1 : 0) - (held("s", "control") ? 1 : 0),
        brake: held("b", " "),
      };
    },
    // One-shot actions since the last frame.
    drain() {
      return actions.splice(0, actions.length);
    },
    mouse,
  };
}
