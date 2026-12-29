import { lightAt, lightPosition } from './camera.mjs';

// Two first-order filters ease both starts and reversals. The first is
// speed-limited. The second follows it with a bounded acceleration.
const speed = .34; // normalized scene widths or heights per second
const response = .68;
const inertia = .26;

export function createMotion(initial) {
  let position = lightPosition(initial);
  let guide = position;
  let target = position;

  return {
    aim(x, y) {
      target = [x, y].map(value => Math.max(0, Math.min(1, value)));
    },
    advance(seconds) {
      if (position === target) return;
      // Small substeps keep the trajectory consistent across refresh rates.
      const steps = Math.ceil(seconds * 120);
      const dt = seconds / steps;
      for (let step = 0; step < steps; step++) {
        const dx = target[0] - guide[0];
        const dy = target[1] - guide[1];
        const travel = Math.min(1 - Math.exp(-dt / response),
          speed * dt / Math.max(1e-8, Math.hypot(dx, dy)));
        guide = [guide[0] + dx * travel, guide[1] + dy * travel];
        const weight = 1 - Math.exp(-dt / inertia);
        position = position.map((value, i) => value + (guide[i] - value) * weight);
      }
      if (position.every((value, i) => Math.abs(value - target[i]) < .00001)
          && guide.every((value, i) => Math.abs(value - target[i]) < .00001)) {
        position = guide = target;
      }
      // Never interpolate a chord through the sphere.
      return lightAt(...position);
    },
  };
}

// Intersect the ray from the glass centre to the key with a rounded
// rectangle. Fade near the centre, where the edge direction is undefined.
export function reflection(x, y, stage, surface, radius) {
  const w = surface.width / 2;
  const h = surface.height / 2;
  const dx = x - surface.left - w;
  const dy = y - surface.top - h;
  const distance = Math.hypot(dx, dy);
  if (!w || !h || !distance) return { x: 0, y: 0, angle: 0, strength: 0 };

  const r = Math.min(radius, w, h);
  const factor = 1 / Math.max(Math.abs(dx) / w, Math.abs(dy) / h);
  let u = Math.abs(dx) * factor;
  let v = Math.abs(dy) * factor;
  let nx = Math.max(0, u - w + r);
  let ny = Math.max(0, v - h + r);
  if (nx > 0 && ny > 0) {
    // At a corner, use the outer intersection with the radius circle.
    const a = u * u + v * v;
    const b = u * nx + v * ny;
    const t = (b - Math.sqrt(Math.max(0, b * b - a * (nx * nx + ny * ny - r * r)))) / a;
    u *= 1 - t;
    v *= 1 - t;
    nx = u - w + r;
    ny = v - h + r;
  } else {
    nx = u >= w - .001 ? 1 : 0;
    ny = 1 - nx;
  }
  const fade = Math.min(1, distance / Math.min(w, h));
  const range = Math.hypot(dx / stage.width, dy / stage.height);
  return {
    x: w + Math.sign(dx) * u,
    y: h + Math.sign(dy) * v,
    angle: Math.atan2(ny * Math.sign(dy), nx * Math.sign(dx)) + Math.PI / 2,
    strength: fade / (1 + 1.6 * range * range),
  };
}
