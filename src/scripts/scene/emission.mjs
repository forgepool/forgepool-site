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

// Each segment carries the timing coordinates of its two ends. A constant
// zero samples the closed pulse envelope on both static return paths.
export const segments = paths.flatMap((path, loop) => path.slice(1).map((end, i) => {
  const moving = loop === 0 && i < route.length - 1;
  return {
    a: [...path[i], moving ? distances[i] : 0],
    b: [...end, moving ? distances[i + 1] : 0],
  };
}));
