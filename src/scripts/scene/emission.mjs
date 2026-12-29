import { project } from './camera.mjs';

// World-space endpoints from the V7 export, in route order.
export const route = [
  [-.22, -1.006, 1],
  [-.22, -1.006, -.31],
  [1.006, -1.006, -.31],
  [1.006, .43, -.31],
  [1.006, .43, 1],
];
export const radius = .0035;
export const strength = 1.95;
export const period = 13.7;
const transit = 10.7;
const offset = 6.6;
const margin = 100 * 760 / 1254;

// Keep V7's apparent speed through the perspective foreshortening.
export const distances = [0];
for (let i = 1; i < route.length; i++) {
  const [x, y] = project(route[i]);
  const [a, b] = project(route[i - 1]);
  distances.push(distances[i - 1] + Math.hypot(x - a, y - b));
}
export const length = distances.at(-1);

export function heads(time) {
  const travel = phase => -margin + Math.min(phase % period, transit) / transit * (length + 2 * margin);
  return [travel(time), length - travel(time + offset)];
}

// A narrow tube follows the actual seam. A second, translucent shell
// carries the local light halo and is depth-tested against the stone.
export function seamMesh() {
  const vertices = [];
  for (let i = 1; i < route.length; i++) {
    const start = route[i - 1];
    const end = route[i];
    const axis = end.findIndex((value, j) => value !== start[j]);
    for (let side = 0; side < 12; side++) {
      const a = [i - 1, side];
      const b = [i, side];
      const c = [i, side + 1];
      const d = [i - 1, side + 1];
      for (const [point, ring] of [a, b, c, a, c, d]) {
        const angle = ring * Math.PI / 6;
        const normal = [0, 0, 0];
        normal[(axis + 1) % 3] = Math.cos(angle);
        normal[(axis + 2) % 3] = Math.sin(angle);
        vertices.push(...route[point], ...normal, distances[point]);
      }
    }
  }
  return new Float32Array(vertices);
}
