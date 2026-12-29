import { project } from './camera.mjs';
import { paths } from './paths.mjs';

// The recessed centerline and the original V7 timing reference are distinct.
export const route = paths[0].slice(0, 5);
const timing = [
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
for (let i = 1; i < timing.length; i++) {
  const [x, y] = project(timing[i]);
  const [a, b] = project(timing[i - 1]);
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
  for (const path of paths) appendPath(vertices, path);
  return new Float32Array(vertices);
}

function appendPath(vertices, path) {
  for (let i = 1; i < path.length; i++) {
    // At distance zero the V7 envelope is closed. Keep both returns static.
    const moving = path === paths[0] && i < route.length;
    const start = path[i - 1];
    const end = path[i];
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
        vertices.push(...path[point], ...normal, moving ? distances[point] : 0);
      }
    }
  }
}
