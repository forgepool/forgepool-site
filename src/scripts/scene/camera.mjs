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
// The complete AP2 silhouette spans 530.787 native pixels at the V5 camera.
export const scale = 460 / 530.787;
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

// Azimuth is relative to the camera's horizontal heading. Elevation is
// relative to the world horizon so the lower half can reach the underside.
const forward = [sin, -cos, 0];
export const lightRadius = Math.hypot(...defaultLight);
const sweep = 2.45;
const tilt = 2.35;

export function lightAt(x, y) {
  const azimuth = (x - .5) * sweep;
  const altitude = (.5 - y) * tilt;
  const horizontal = lightRadius * Math.cos(altitude);
  const position = forward.map((value, i) =>
    horizontal * (value * Math.cos(azimuth) + right[i] * Math.sin(azimuth)));
  position[2] = lightRadius * Math.sin(altitude);
  return position;
}

export function lightPosition(light) {
  const azimuth = Math.atan2(dot(light, right), dot(light, forward));
  const altitude = Math.asin(light[2] / lightRadius);
  return [.5 + azimuth / sweep, .5 - altitude / tilt];
}
