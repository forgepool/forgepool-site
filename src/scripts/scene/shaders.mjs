import { distance, scene } from './camera.mjs';
import { segments, length } from './emission.mjs';

// Project the complete cut block in Blender world coordinates.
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

const packets = `
uniform vec2 heads;
const float total = ${length};
float packet(float offset, float along) {
  float width = offset < 0.0 ? 28.48 : 14.55;
  float edge = min(1.0, min(along, total - along) / 21.21);
  float envelope = edge * exp(-0.5 * pow(abs(offset) / width, 2.0));
  return envelope * smoothstep(0.018, 0.035, envelope);
}

float pulseAt(float along) {
  return min(1.0, packet(along - heads.x, along) + packet(heads.y - along, along));
}`;

// Embed the small immutable path table once when compiling the shader.
const endpoint = p => `vec4(${p.map(value => value.toFixed(7)).join(', ')})`;
const joints = segments.map(({ a, b }) =>
  `Segment(${endpoint(a)}, ${endpoint(b)})`).join(',\n');

export const stoneFragment = `#version 300 es
precision highp float;
in vec3 world, surfaceNormal;
in vec2 texcoord;
flat in float isCore;
uniform sampler2D slate, surface;
uniform vec3 camera, key, right;
layout(location=0) out vec4 color;
layout(location=1) out vec4 highlight;

${packets}
struct Segment { vec4 a; vec4 b; };
const int count = ${segments.length};
const Segment joint[count] = Segment[count](${joints});

// Project a finite segment onto the sight line from the visible stone.
// Clamping to both ends prevents the bright core extending past a turn.
vec3 received(vec3 p, vec3 n, vec3 v, float depth, float grain,
              vec3 span, vec4 source, float t, float d) {
  vec3 inward = source.xyz - p;
  vec3 projected = span - v * dot(span, v);
  float shift = -dot(inward, projected) / max(dot(projected, projected), 1e-7);
  vec3 ray = inward + span * clamp(shift, -t, 1.0 - t);
  float along = dot(ray, v);
  vec3 miss = ray - along * v;
  float opening = exp(-dot(miss, miss) / 0.000020) * smoothstep(-0.003, 0.008, along);
  float incidence = max(0.0, dot(n, inward) / max(d, 0.0001));
  float lip = exp(-d * 101.0) * (1.0 - smoothstep(0.016, 0.027, d));
  float pulse = pulseAt(source.w);
  float scatter = lip * (0.19 + 0.63 * incidence) * clamp(0.35 + grain, 0.45, 1.18);
  float core = depth * (0.13 + 0.84 * opening) * (1.0 - smoothstep(0.013, 0.023, d));
  float energy = (scatter + core) * (0.72 + 0.88 * pulse);
  return mix(vec3(0.13, 0.54, 0.86), vec3(0.46, 0.82, 1.0), pulse * depth)
       * (1.0 - exp(-1.48 * energy));
}

// Both arms illuminate a bend. Their maximum stays continuous at the
// bisector without doubling the brightness at shared endpoints.
vec3 channel(vec3 p, vec3 n, vec3 v, float outer, float grain) {
  float depth = smoothstep(0.001, 0.017, 1.011 - outer);
  vec3 light = vec3(0.0);
  for (int i = 0; i < count; ++i) {
    vec4 a = joint[i].a, b = joint[i].b;
    vec3 span = b.xyz - a.xyz;
    vec3 delta = p - a.xyz;
    float t = clamp(dot(delta, span) / dot(span, span), 0.0, 1.0);
    vec3 offset = delta - span * t;
    float d2 = dot(offset, offset);
    if (d2 < 0.027 * 0.027) {
      light = max(light, received(p, n, v, depth, grain, span, mix(a, b, t), t, sqrt(d2)));
    }
  }
  return light;
}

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
  vec3 detail = texture(surface, uv, -1.15).rgb;
  vec3 base = pow(texture(slate, uv, -0.75).rgb, vec3(2.2));
  vec3 n = normalize(surfaceNormal);
  // Keep the large relief while softening high-frequency scan streaks at grazing angles.
  vec2 relief = texture(surface, uv, 0.85).xy * 2.0 - 1.0;
  vec3 bumped = scanNormal(n, (detail.xy * 2.0 - 1.0) * 1.26 + relief * 1.15);
  vec3 v = normalize(camera - world);
  vec3 delta = key - world;
  vec3 l = normalize(delta);
  vec3 h = normalize(l + v);
  float rough = clamp(0.30 + 0.49 * detail.z, 0.51, 0.81);
  float diffuse = max(dot(bumped, l) * 0.86 + dot(n, l) * 0.14, 0.0)
                * smoothstep(-0.04, 0.22, dot(n,l));
  float shine = pow(max(dot(bumped,h), 0.0), 2.0 / pow(rough, 4.0));
  float facing = max(dot(n,l), 0.0);
  vec3 warm = vec3(1.0, 0.78, 0.55);
  // Fixed sky and sand bounce approximate the indirect Cycles contribution.
  vec3 ambient = vec3(0.19, 0.25, 0.29) + warm * max(-n.z, 0.0) * 0.72;
  // Recessed plate walls see less of the key than exposed faces.
  vec3 planes = abs(world);
  float outer = max(planes.x, max(planes.y, planes.z));
  vec3 weights = smoothstep(vec3(outer - 0.025), vec3(outer), planes);
  vec3 face = normalize(weights * sign(world));
  float exposure = smoothstep(0.0, 0.42, dot(n, v))
                 * smoothstep(0.0, 0.65, dot(n, face));
  float falloff = 30.0 / max(9.0, dot(delta, delta));
  vec3 direct = warm * (base * diffuse + 0.034 * shine * facing * (1.36 - 0.65 * detail.z)) * exposure * falloff;
  float reliefLight = clamp(dot(bumped - n, l), -0.5, 0.5);
  vec3 lit = base * ambient * (1.0 + 0.32 * reliefLight) + direct;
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
  // The lower bevel faces the sand. Its response follows the same key
  // as the front faces, with a narrow core and a wider scattering lobe.
  float lowerDistance = max(0.0, 1.003 + world.z);
  float lower = max(-l.z, 0.0) * (0.25 + 0.75 * facing);
  float bevel = exp(-lowerDistance * 18.0) + exp(-lowerDistance * 90.0);
  float undersideEdge = min(1.003 - abs(world.x), 1.003 - abs(world.y));
  float underside = max(-n.z, 0.0) * exp(-max(0.0, undersideEdge) * 25.0);
  float front = smoothstep(0.1, 0.8, max(n.x, -n.y)) * (1.0 + face.z);
  rim = max(rim, lower * (front * bevel + underside) * 0.46);
  rim *= clamp(0.94 + 0.52 * reliefLight, 0.7, 1.16);
  rim = 0.78 * tanh(rim / 0.78);
  display += vec3(1.0, 0.82, 0.6) * rim;
  display *= vec3(1.0, 0.95, 0.89);
  // Match the lit slate to the V7 scan while retaining the shadow grade.
  display *= mix(vec3(1.0), vec3(1.21, 1.13, 1.17), smoothstep(0.0, 0.65, facing));
  vec3 emission = channel(world, bumped, v, outer, base.g * 11.0);
  float bloom = emission.b;
  color = vec4(display + emission * (1.0 - display), 1.0);
  highlight = vec4(min(1.0, 1.7 * rim), bloom, smoothstep(0.0, 0.022, bloom), 1.0);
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
  // Independent warm rim and small blue halo in the existing mip chain.
  float blue = textureLod(highlights, uv, 1.0).g * 0.18
             + textureLod(highlights, uv, 2.0).g * 0.12;
  // Bound the blurred footprint to the receiving stone near this joint.
  blue *= textureLod(highlights, uv, 0.0).b;
  float warm = 0.0;
  for (int i = 0; i < 12; ++i) {
    float a = float(i) * 0.523599;
    vec2 dir = vec2(cos(a), sin(a));
    warm += textureLod(highlights, uv + dir * 0.006, 3.0).r * 0.19;
    warm += textureLod(highlights, uv + dir * 0.018, 4.5).r * 0.26;
  }
  float halo = 0.72 * tanh(warm * (1.0 - 0.84 * stone.a) * 0.68 / 0.72);
  color = vec4(stone.rgb + vec3(0.12, 0.51, 0.84) * blue * stone.a + vec3(1.0, 0.79, 0.54) * halo, max(stone.a, halo));
}`;
