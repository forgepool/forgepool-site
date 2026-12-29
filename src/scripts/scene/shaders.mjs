import { distance, scene } from './camera.mjs';
import { strength } from './emission.mjs';

// The same perspective transform is used for the plates and the seam.
const projection = `
uniform vec3 right, up, view;
uniform float focal;
vec4 project(vec3 p) {
  float depth = ${distance} - dot(p, view);
  // Near and far planes are 15 and 21 in Blender units.
  return vec4(vec2(dot(p, right), dot(p, up)) * (2.0 * focal / ${scene.size}.0),
              6.0 * depth - 105.0, depth);
}`;

export const stoneVertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float core;
layout(location=3) in vec2 uv;
out vec3 world, surfaceNormal;
out vec2 texcoord;
flat out float isCore;
${projection}
void main() {
  world = position / 30000.0;
  surfaceNormal = normal;
  isCore = core;
  texcoord = uv / 16000.0;
  gl_Position = project(world);
}`;

export const stoneFragment = `#version 300 es
precision highp float;
in vec3 world, surfaceNormal;
in vec2 texcoord;
flat in float isCore;
uniform sampler2D slate, surface;
uniform vec3 camera, key, right;
layout(location=0) out vec4 color;
layout(location=1) out vec4 highlight;

vec3 scanNormal(vec3 n, vec2 slope) {
  vec3 dx = dFdx(world), dy = dFdy(world);
  vec2 du = dFdx(texcoord), dv = dFdy(texcoord);
  vec3 t = cross(dy, n) * du.x + cross(n, dx) * dv.x;
  vec3 b = cross(dy, n) * du.y + cross(n, dx) * dv.y;
  float scale = inversesqrt(max(max(dot(t,t), dot(b,b)), 1e-12));
  return normalize(n + (t * slope.x + b * slope.y) * scale);
}

void main() {
  vec2 uv = vec2(texcoord.x, 1.0 - texcoord.y);
  vec3 detail = texture(surface, uv).rgb;
  vec3 base = pow(texture(slate, uv).rgb, vec3(2.2));
  vec3 n = normalize(surfaceNormal);
  vec3 bumped = scanNormal(n, (detail.xy * 2.0 - 1.0) * 1.35);
  vec3 v = normalize(camera - world);
  vec3 delta = key - world;
  vec3 l = normalize(delta);
  vec3 h = normalize(l + v);
  float rough = 0.36 + 0.4 * detail.z;
  float diffuse = max(dot(bumped, l), 0.0) * smoothstep(0.0, 0.15, dot(n,l));
  float shine = pow(max(dot(bumped,h), 0.0), 2.0 / pow(rough, 4.0));
  float facing = max(dot(n,l), 0.0);
  vec3 warm = vec3(1.0, 0.78, 0.55);
  // Fixed sky and sand bounce approximate the indirect Cycles contribution.
  vec3 ambient = vec3(0.19, 0.25, 0.29) + warm * max(-n.z, 0.0) * 0.72;
  vec3 direct = warm * (base * diffuse + 0.043 * shine * facing) * 30.0 / dot(delta, delta);
  vec3 lit = base * ambient + direct;
  if (isCore > 0.5) lit = vec3(0.002, 0.004, 0.004);
  vec3 display = pow(lit / (1.0 + lit), vec3(1.0 / 2.2));
  // Light wraps around the exposed plate edges. The falloff is in world units.
  float topDistance = max(0.0, 1.003 - world.z);
  float top = exp(-topDistance * 8.0) * max(l.z, 0.0);
  float sideLight = dot(normalize(key), right);
  float sideEdge = max(0.0, sideLight > 0.0 ? 1.003 - world.y : 1.003 + world.x);
  float edge = exp(-sideEdge * 13.0) * abs(sideLight) * (1.0 - max(-n.z, 0.0));
  float upper = top * (0.48 + 0.36 * facing);
  float grazing = exp(-topDistance * 50.0) * max(l.z, 0.0);
  float rim = max(upper + grazing * (2.1 - 1.5 * facing), edge * smoothstep(-1.0, -0.3, world.z));
  rim += 0.35 * exp(-sideEdge * 90.0) * abs(sideLight) * max(0.0, max(n.x, -n.y));
  display += vec3(1.0, 0.82, 0.6) * rim;
  display *= vec3(1.0, 0.95, 0.89);
  color = vec4(display, 1.0);
  highlight = vec4(min(1.0, 1.7 * rim), 0.0, 0.0, 1.0);
}`;

export const seamVertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in float distanceAlong;
uniform float radius;
out float along;
${projection}
void main() {
  along = distanceAlong;
  gl_Position = project(point + normal * radius);
}`;

export const seamFragment = `#version 300 es
precision highp float;
in float along;
uniform vec2 heads;
uniform float total, radius;
out vec4 color;

float packet(float offset) {
  float width = offset < 0.0 ? 28.48 : 14.55;
  float edge = min(1.0, min(along, total - along) / 21.21);
  float envelope = edge * exp(-0.5 * pow(abs(offset) / width, 2.0));
  return envelope * smoothstep(0.018, 0.035, envelope);
}

void main() {
  float pulse = min(1.0, packet(along - heads.x) + packet(heads.y - along));
  // Convert the Blender strength to the V7 display-space reference.
  vec3 blue = vec3(46, 150, 210) / 255.0 * ${strength} / 1.95;
  if (radius > 0.004) {
    color = vec4(blue, pulse * 0.055);
  } else {
    // Match the optical V7 hue after display conversion, with a bright moving core.
    color = vec4(mix(blue, vec3(0.72, 0.95, 1.0), pulse), 1.0);
  }
}`;

export const compositeVertex = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

export const compositeFragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D image, highlights;
out vec4 color;
void main() {
  vec4 stone = textureLod(image, uv, 0.0);
  // Only warm highlights contribute to the halo. Mip levels approximate
  // a soft optical scatter without allocating extra full-resolution passes.
  float warm = 0.0;
  for (int i = 0; i < 12; ++i) {
    float a = float(i) * 0.523599;
    vec2 dir = vec2(cos(a), sin(a));
    warm += textureLod(highlights, uv + dir * 0.006, 3.0).r * 0.19;
    warm += textureLod(highlights, uv + dir * 0.018, 4.5).r * 0.26;
  }
  float halo = min(0.8, warm * (1.0 - 0.84 * stone.a) * 0.68);
  color = vec4(stone.rgb + vec3(1.0, 0.79, 0.54) * halo, max(stone.a, halo));
}`;
