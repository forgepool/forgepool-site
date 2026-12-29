export const scene = { width: 1586, height: 992, size: 760 };
const yaw = 41.15 * Math.PI / 180;
const elevation = -21.5 * Math.PI / 180;
const sin = Math.sin(yaw);
const cos = Math.cos(yaw);
const rise = Math.sin(elevation);
const run = Math.cos(elevation);

// Blender world space, Z up. The camera looks at the origin.
export const right = [cos, sin, 0];
export const up = [-sin * rise, cos * rise, run];
export const view = [sin * run, -cos * run, rise];
export const distance = 17.655;
export const camera = view.map(value => value * distance);
export const focal = 760 * 151.3 / 36;
export const scale = 460 / 526;
export const origin = [796 - 379 * scale, 458 - 366 * scale];

const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);

export function project(point) {
  const factor = focal / (distance - dot(point, view));
  return [scene.size / 2 + factor * dot(point, right), scene.size / 2 - factor * dot(point, up)];
}

export function scenePoint(point) {
  return project(point).map((value, i) => origin[i] + value * scale);
}

export const defaultLight = [3.581544, 1.005947, 2.154789];

// Map the cursor to a plane parallel to the image, at the key light's depth.
export function lightAt(x, y) {
  const horizontal = (x - .5) * 7.2;
  const vertical = (1 - y) * 3.6;
  const depth = dot(defaultLight, view);
  return right.map((value, i) => value * horizontal + up[i] * vertical + view[i] * depth);
}

export function lightPosition(light) {
  return [dot(light, right) / 7.2 + .5, 1 - dot(light, up) / 3.6];
}
