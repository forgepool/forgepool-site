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

export function reflection(x, y, stage, surface) {
  const dx = (x - surface.left - surface.width / 2) / stage.width;
  const dy = (y - surface.top) / stage.height;
  // The rounded top edge reflects a broad range of horizontal angles.
  const side = .5 + .43 * Math.tanh(2.4 * dx);
  const strength = .28 + .62 / (1 + 2 * dx * dx + 3 * dy * dy);
  return { side, strength };
}
