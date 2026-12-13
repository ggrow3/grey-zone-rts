// The GLSL for the graphics card path (WebGL2, GLSL ES 3.00). Screen positions are in CSS pixels with y down, as on
// the 2D canvas; world positions are in map units. Canvases uploaded as textures keep their top row at v = 0.
import { glareGlsl, FAR_GROUND_ZOOM } from '../quality';

const HEAD = `#version 300 es
precision highp float;
`;

/** shared noise: a hash, value noise and a few octaves of it */
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`;

/**
 * the water's surface: two sets of ripples running with the wind. Shared by the ground (which draws the waves and
 * their glint) and the final pass (which bends the reflections by them), so both see the same waves; each declares
 * u_wind and u_time before it.
 */
export const WAVES = `
float waveAt(vec2 p) {
  vec2 d = normalize(u_wind + vec2(0.001));
  return vnoise(p * 0.11 + d * u_time * 0.35) * 0.6 + vnoise(p * 0.23 - d.yx * u_time * 0.5 + 9.0) * 0.4;
}
/** the slope of the waves at p: which way the surface tilts */
vec2 waveSlope(vec2 p) {
  const float e = 0.8;
  float h = waveAt(p);
  return -vec2(waveAt(p + vec2(e, 0.0)) - h, waveAt(p + vec2(0.0, e)) - h) / e;
}
`;

/** one triangle over the whole target; v_uv runs 0 to 1, y up as GL has it */
export const FULL_VS =
  HEAD +
  `
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

// ------------------------------------------------------------------ the ground
/**
 * The painted map, lit by the sun: hill slopes from the height mask, shadows of hills and woods thrown along the
 * sun, wet ground and puddles in rain, snow lying in drifts, water that glints, and a fine grain close in.
 */
export const GROUND_FS =
  HEAD +
  NOISE +
  `
const float FAR_GROUND_ZOOM = ${FAR_GROUND_ZOOM.toFixed(3)};
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_ground;   // the painted map, W x H world units
uniform sampler2D u_mask;     // r hill height, g canopy, b water, a road
uniform sampler2D u_groundFar; // the same map at a third of the size, for far views (GZ-63)
uniform vec3 u_cam;           // x, y, zoom
uniform vec2 u_view;          // CSS pixels
uniform vec3 u_world;         // W, H, H_LAND
uniform float u_time;
uniform vec4 u_sun;           // shadow dir x, y, length per height, shadow strength
uniform vec3 u_sunCol;
uniform float u_elev;
uniform float u_wet;          // 0 dry to 1 soaked
uniform float u_rain;         // raining now
uniform float u_snow;         // 0 to 1 cover
uniform float u_high;         // High or Ultra
uniform vec2 u_wind;
uniform vec3 u_flash;         // a lightning flash: the way its light falls (x, y) and how bright (z)
uniform vec3 u_flare;         // the brightest illumination flare in view: the ground under it (x, y) and how bright (z)

float heightAt(vec2 wp) {
  vec4 m = texture(u_mask, wp / u_world.xy);
  return m.r * 46.0 + m.g * 15.0;
}
${WAVES}

void main() {
  vec2 sp = vec2(v_uv.x, 1.0 - v_uv.y) * u_view;
  vec2 wp = u_cam.xy + sp / u_cam.z;
  if (wp.x < 0.0 || wp.y < 0.0 || wp.x > u_world.x || wp.y > u_world.y) { o = vec4(0.118, 0.141, 0.098, 1.0); return; }
  vec4 m = texture(u_mask, wp / u_world.xy);
  // the crowns of the woods stir in the wind
  vec2 sway = u_high > 0.5 ? m.g * u_wind * 0.08 * vec2(sin(u_time * 1.3 + wp.y * 0.05), cos(u_time * 1.1 + wp.x * 0.05)) : vec2(0.0);
  vec2 guv = (wp + sway) / u_world.xy;
  vec3 c;
  // far out, the small copy of the map: two taps half a screen pixel apart smooth it, and the card reads a twelfth
  // of the memory the full map would cost it (GZ-63)
  if (u_cam.z < FAR_GROUND_ZOOM) {
    vec2 px = 0.25 / (u_cam.z * u_world.xy);
    c = (texture(u_groundFar, guv + px).rgb + texture(u_groundFar, guv - px).rgb) * 0.5;
  } else c = texture(u_ground, guv).rgb;
  // nearer, four taps a screen pixel apart stand in for the mipmaps the map does not have
  if (u_cam.z >= FAR_GROUND_ZOOM && u_cam.z < 0.85) {
    vec2 px = 0.35 / (u_cam.z * u_world.xy);
    c = (c + texture(u_ground, guv + px).rgb + texture(u_ground, guv - px).rgb + texture(u_ground, guv + vec2(px.x, -px.y)).rgb) * 0.25;
  }
  // close in, the baked map is stretched: a fine grain fixed to the ground keeps it sharp
  float closeK = clamp((u_cam.z - 1.2) / 0.9, 0.0, 1.0);
  if (closeK > 0.0) c *= 1.0 + (fbm(wp * 0.45) - 0.5) * 0.22 * closeK;
  if (u_high > 0.5) {
    // slope light: the hill height's gradient against the sun
    float e = 5.0;
    float hx = heightAt(wp + vec2(e, 0.0)) - heightAt(wp - vec2(e, 0.0));
    float hy = heightAt(wp + vec2(0.0, e)) - heightAt(wp - vec2(0.0, e));
    vec3 n = normalize(vec3(-hx * 0.35, -hy * 0.35, 1.0));
    vec3 L = normalize(vec3(-u_sun.x, -u_sun.y, 0.25 + u_elev * 2.2));
    float lit = max(dot(n, L), 0.0) / max(L.z, 0.15);
    c *= mix(1.0, clamp(lit, 0.45, 1.6), 0.55);
    // shadows of hills and woods along the sun: something tall toward the sun hides this ground
    float h0 = heightAt(wp), occ = 0.0;
    float steps[7] = float[](4.0, 9.0, 15.0, 23.0, 33.0, 46.0, 64.0);
    for (int i = 0; i < 7; i++) {
      float d = steps[i];
      float hq = heightAt(wp - u_sun.xy * d);
      occ = max(occ, smoothstep(0.0, 8.0, (hq - h0) * u_sun.z - d));
    }
    c *= 1.0 - occ * u_sun.w * 0.8;
    // a lightning flash throws long hard shadows of its own, away from the strike
    if (u_flash.z > 0.02) {
      float occ2 = 0.0;
      for (int i = 0; i < 7; i++) {
        float d = steps[i] * 1.4;
        float hq = heightAt(wp - u_flash.xy * d);
        occ2 = max(occ2, step(0.0, (hq - h0) * 2.2 - d));
      }
      c *= 1.0 - occ2 * u_flash.z * 0.75;
    }
    // an illumination flare hangs 150 up and throws shadows away from it, longer the farther out; they swing as it sways
    if (u_flare.z > 0.02) {
      vec2 fd = wp - u_flare.xy;
      float fl = length(fd);
      if (fl > 1.0 && fl < 520.0) {
        vec2 dir = fd / fl;
        float occ3 = 0.0;
        for (int i = 0; i < 7; i++) {
          float d = steps[i] * 1.2;
          float hq = heightAt(wp - dir * d);
          occ3 = max(occ3, smoothstep(0.0, 4.0, (hq - h0) * fl / 150.0 - d));
        }
        c *= 1.0 - occ3 * u_flare.z * 0.7 * (1.0 - fl / 520.0);
      }
    }
  }
  // water: a slow glint and a sheen of the sky
  if (m.b > 0.35) {
    float w = smoothstep(0.35, 0.8, m.b);
    float ripple = fbm(wp * 0.025 + vec2(u_time * 0.05, u_time * 0.02)) - fbm(wp * 0.04 - vec2(u_time * 0.035, 0.0));
    float glint = pow(clamp(ripple * 1.3 + 0.5, 0.0, 1.0), 6.0);
    c += w * (u_sunCol * glint * 0.18 + vec3(0.03, 0.04, 0.06) * ripple);
    if (u_high > 0.5) {
      // waves: two sets of ripples running with the wind; their slope catches the sun (or the moon) as a sparkle
      vec3 wn = normalize(vec3(waveSlope(wp), 1.0));
      vec3 Lw = normalize(vec3(-u_sun.x, -u_sun.y, 0.25 + u_elev * 2.2));
      vec3 Hw = normalize(Lw + normalize(vec3(0.0, 0.35, 1.0)));
      float spec = pow(max(dot(wn, Hw), 0.0), 80.0);
      c += w * u_sunCol * spec * (0.25 + 0.9 * u_sun.w);
      // deeper water darker toward the middle, the sky's sheen at the edges
      c *= 1.0 - 0.16 * smoothstep(0.6, 1.0, m.b);
      // foam along the shore, coming and going with the waves
      float shore = smoothstep(0.3, 0.5, m.b) * (1.0 - smoothstep(0.5, 0.75, m.b));
      float foam = shore * smoothstep(0.5, 0.78, fbm(wp * 0.16 + u_wind * u_time * 0.04 + vec2(u_time * 0.2, 0.0)));
      c = mix(c, vec3(0.86, 0.9, 0.92) * mix(vec3(1.0), u_sunCol, 0.4), foam * 0.5);
    }
  }
  // rain: the ground darkens and takes a sheen; puddles stand in the low spots and on the roads
  if (u_wet > 0.01) {
    float lum = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(c, mix(vec3(lum), c, 1.2) * 0.72, u_wet * 0.8);
    float pn = fbm(wp * 0.018 + 3.0) + m.a * 0.18 + (1.0 - m.r) * 0.06;
    float pud = smoothstep(0.66, 0.7, pn) * smoothstep(0.25, 0.9, u_wet) * (1.0 - m.g) * (1.0 - step(0.5, m.b));
    if (pud > 0.0) {
      vec3 sky = mix(vec3(0.32, 0.36, 0.4), u_sunCol * 0.6, 0.3);
      float ring = 0.0;
      if (u_rain > 0.5) {
        vec2 cell = floor(wp / 7.0);
        float ph = fract(u_time * 0.9 + hash(cell) * 7.0);
        vec2 ctr = (cell + 0.25 + 0.5 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 7.0;
        float dd = length(wp - ctr);
        ring = smoothstep(0.5, 0.0, abs(dd - ph * 3.2)) * (1.0 - ph);
      }
      c = mix(c, sky + ring * 0.25, pud * 0.62);
    }
    c += m.a * u_wet * 0.05 * u_sunCol;
  }
  // snow: drifts first, then it lies everywhere; the roads stay grey longest and the water stays open
  if (u_snow > 0.01) {
    float n = fbm(wp * 0.03) * 0.65 + fbm(wp * 0.17) * 0.35;
    float edge = 1.0 - u_snow * (1.0 - m.a * 0.45);
    float cover = smoothstep(edge - 0.08, edge + 0.08, n) * (1.0 - smoothstep(0.4, 0.7, m.b));
    float lum = dot(c, vec3(0.3, 0.59, 0.11));
    vec3 snow = vec3(0.9, 0.93, 0.96) * (0.82 + 0.3 * lum);
    c = mix(c, snow, cover * 0.88);
  }
  c *= mix(vec3(1.0), u_sunCol, 0.3);
  o = vec4(c, 1.0);
}
`;

// ------------------------------------------------------------------ the 2D layer, laid over the ground
export const WORLD_FS =
  HEAD +
  `
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_tex;
uniform sampler2D u_norm;    // the shape of units and buildings: normal x, y and height, premultiplied (render/normals.ts)
uniform sampler2D u_light;   // the light buffer, to light them from the side the fire is on
uniform vec3 u_sunCol;
uniform vec4 u_sun;          // shadow dir x, y, length per height, strength
uniform float u_elev;
uniform float u_night;
uniform float u_hasNorm;
uniform vec2 u_lightTexel;
void main() {
  vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec4 c = texture(u_tex, uv);
  c.rgb *= mix(vec3(1.0), u_sunCol, 0.3);
  if (u_hasNorm > 0.5 && c.a > 0.02) {
    vec4 nm = texture(u_norm, uv);
    if (nm.a > 0.05) {
      vec2 nxy = (nm.rg / nm.a) * 2.0 - 1.0;
      vec3 N = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
      // the sun rounds the shapes: a flat top keeps the art's own light, a slope toward the sun brightens, away darkens
      vec3 Ls = normalize(vec3(-u_sun.x, -u_sun.y, 0.25 + u_elev * 2.2));
      float sunK = (max(dot(N, Ls), 0.0) + 0.35) / (Ls.z + 0.35);
      float day = min(1.0, u_sun.w * 1.6) * (1.0 - 0.6 * u_night);
      c.rgb *= mix(1.0, clamp(sunK, 0.5, 1.5), 0.75 * day * nm.a);
      // fires, flares and headlights light the side that faces them: the light buffer's slope says which way it comes
      vec2 t = u_lightTexel * 3.0;
      vec3 Lc = texture(u_light, v_uv).rgb;
      float gx = dot(texture(u_light, v_uv + vec2(t.x, 0.0)).rgb - texture(u_light, v_uv - vec2(t.x, 0.0)).rgb, vec3(0.33));
      float gy = dot(texture(u_light, v_uv + vec2(0.0, t.y)).rgb - texture(u_light, v_uv - vec2(0.0, t.y)).rgb, vec3(0.33));
      vec2 g = vec2(gx, -gy);
      float gl = length(g);
      if (gl > 1e-4) {
        vec3 Lp = normalize(vec3(g / gl, 0.5));
        float side = max(dot(N, Lp) - Lp.z * N.z, 0.0);
        c.rgb += Lc * side * c.a * nm.a * (1.2 + 3.2 * u_night) * min(1.0, gl * 20.0);
      }
    }
  }
  o = c;
}
`;

// ------------------------------------------------------------------ instanced soft discs: lights, vision, heat
/** a disc per instance: world x, y, radius and strength, and a colour */
export const DISC_VS =
  HEAD +
  `
layout(location = 0) in vec4 a_d;   // x, y, r, a (world)
layout(location = 1) in vec3 a_c;
uniform vec3 u_cam;
uniform vec2 u_view;
out vec2 v_p;
out float v_a;
out vec3 v_c;
void main() {
  vec2 q = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  vec2 wp = a_d.xy + q * a_d.z;
  vec2 sp = (wp - u_cam.xy) * u_cam.z;
  v_p = q;
  v_a = a_d.w;
  v_c = a_c;
  gl_Position = vec4(sp.x / u_view.x * 2.0 - 1.0, 1.0 - sp.y / u_view.y * 2.0, 0.0, 1.0);
}
`;

/** a light: bright in the middle, falling off smoothly to nothing at the edge */
export const LIGHT_FS =
  HEAD +
  `
in vec2 v_p;
in float v_a;
in vec3 v_c;
out vec4 o;
void main() {
  float d = dot(v_p, v_p);
  if (d >= 1.0) discard;
  float f = (1.0 - d);
  f *= f;
  o = vec4(v_c * f * v_a, f * v_a);
}
`;

/** what one side can see: full inside the circle, fading over its outer quarter */
export const VISION_FS =
  HEAD +
  `
in vec2 v_p;
in float v_a;
in vec3 v_c;
out vec4 o;
void main() {
  float d = length(v_p);
  float f = smoothstep(1.0, 0.72, d);
  o = vec4(f, f, f, f);
}
`;

// ------------------------------------------------------------------ particles
/**
 * a particle per instance: position (world, already lifted by its height), size, opacity, kind, a velocity for
 * streaks, and its age as a share of its life. Kinds: 0 dark smoke, 1 light smoke, 2 fire, 3 spark, 4 debris,
 * 5 dirt, 6 flash, 7 ring, 8 ember, 9 fireball, 10 smoke screen, 11 water spray. With u_shadow set, only the smoke is
 * drawn, pushed away from the sun, as the density of the shadow it throws on the ground.
 */
export const PART_VS =
  HEAD +
  `
layout(location = 0) in vec4 a_p;   // x, y, size, alpha
layout(location = 1) in vec4 a_k;   // kind, vx, vy, age
uniform vec3 u_cam;
uniform vec2 u_view;
uniform float u_shadow;
uniform vec4 u_sun;
out vec2 v_q;
out float v_a;
flat out int v_k;
out float v_f;
flat out float v_s;
flat out float v_r;  // the puff's radius on screen, as a share of the screen's height
void main() {
  int k = int(a_k.x + 0.5);
  v_s = fract(a_p.x * 0.131 + a_p.y * 0.0713) * 50.0;
  vec2 q = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  vec2 wp;
  if (k == 3) {
    // a spark: a short streak along its flight
    vec2 v = a_k.yz * 0.035;
    float len = max(length(v), 1.0);
    vec2 dir = v / len, nrm = vec2(-dir.y, dir.x);
    wp = a_p.xy - v * (q.x * 0.5 + 0.5) + nrm * q.y * max(a_p.z, 0.6);
  } else {
    float s = a_p.z * (k == 4 || k == 5 || k == 8 ? 0.5 : 1.0) * (k == 7 ? 1.08 : 1.0);
    wp = a_p.xy + q * s;
    // the shadow of a puff falls away from the sun, farther the bigger (the higher) it has grown
    if (u_shadow > 0.5) wp += u_sun.xy * a_p.z * 1.6;
  }
  vec2 sp = (wp - u_cam.xy) * u_cam.z;
  v_q = q;
  v_r = a_p.z * u_cam.z / u_view.y;
  v_a = a_p.w;
  v_k = k;
  v_f = a_k.w;
  gl_Position = vec4(sp.x / u_view.x * 2.0 - 1.0, 1.0 - sp.y / u_view.y * 2.0, 0.0, 1.0);
}
`;

export const PART_FS =
  HEAD +
  glareGlsl() +
  NOISE +
  `
in vec2 v_q;
in float v_a;
flat in int v_k;
in float v_f;
flat in float v_s;
flat in float v_r;
out vec4 o;
uniform sampler2D u_light;  // the light buffer: smoke glows from the fire under it
uniform vec2 u_lightSize;
uniform float u_night;
uniform float u_shadow;     // drawing the smoke's shadow: density only
uniform vec4 u_sun;         // shadow dir x, y, length per height, strength
uniform float u_high;
uniform float u_ultra;
void main() {
  float d = length(v_q);
  vec4 c = vec4(0.0);
  if (u_shadow > 0.5) {
    if ((v_k != 0 && v_k != 1 && v_k != 10) || d >= 1.0) discard;
    float n = vnoise(v_q * 2.3 + v_s);
    float f = smoothstep(1.0, 0.0, d + (n - 0.5) * 0.35);
    float al = (v_k == 0 ? 0.8 : v_k == 1 ? 0.45 : 0.55) * f * v_a;
    o = vec4(0.0, 0.0, 0.0, al);
    return;
  }
  if (v_k == 0 || v_k == 1 || v_k == 10) {
    if (d >= 1.0) discard;
    // a ragged puff: soft, with a little noise in its edge
    float n = vnoise(v_q * 2.3 + v_s);
    float f = smoothstep(1.0, 0.0, d + (n - 0.5) * 0.35);
    // a smoke screen is a mid grey veil, not a white sheet: nine of its puffs overlap, so each is thin
    vec3 col = v_k == 0 ? vec3(0.15, 0.14, 0.13) : v_k == 1 ? vec3(0.65, 0.63, 0.58) : vec3(0.66, 0.67, 0.66);
    float al = (v_k == 0 ? 0.78 : v_k == 1 ? 0.6 : GLARE_SMOKE_ALPHA) * f;
    if (u_high > 0.5) {
      // a volume, not a disc: the side toward the sun lit, the far side in its own shade
      vec2 toSun = -u_sun.xy / max(length(u_sun.xy), 1e-4);
      float lit = dot(v_q, toSun) * (1.0 - 0.3 * d);
      float sunny = min(1.0, u_sun.w * 1.6) * (1.0 - u_night);
      col *= mix(1.0, 0.82 + 0.3 * (0.5 + 0.5 * lit), sunny);
      // on Ultra a thick column has a denser, darker heart
      if (u_ultra > 0.5 && v_k == 0) { col *= 1.0 - 0.3 * f; al = min(1.0, al * (1.0 + 0.25 * f)); }
    }
    vec3 L = texture(u_light, gl_FragCoord.xy / u_lightSize).rgb;
    col += L * (0.35 + 0.5 * u_night) * (v_k == 0 ? 1.4 : 0.8);
    // lit from below: the fire under a column warms the underside of each puff, orange where it is hot. The light
    // is read a little below the puff (the ground it rises from) and only the fire's warmth counts, so headlights
    // and flares do not do it.
    vec3 B = texture(u_light, gl_FragCoord.xy / u_lightSize - vec2(0.0, v_r * 0.9)).rgb;
    float warm = clamp(B.r - B.b, 0.0, 1.5);
    float under = smoothstep(-0.5, 0.85, v_q.y) * (1.0 - 0.4 * f);
    col += vec3(1.0, 0.5, 0.18) * warm * under * (0.55 + 0.9 * u_night) * (v_k == 0 ? 1.3 : 0.9);
    // lit smoke may glow, but never past a pale grey: a bank of it near fires and flares does not white out the field
    col = min(col, vec3(GLARE_SMOKE_MAX));
    c = vec4(col * al, al) * v_a;
  } else if (v_k == 4 || v_k == 5) {
    if (max(abs(v_q.x), abs(v_q.y)) > 1.0) discard;
    vec3 col = v_k == 4 ? vec3(0.15, 0.13, 0.11) : vec3(0.36, 0.29, 0.2);
    c = vec4(col, 1.0) * v_a;
  } else if (v_k == 7) {
    float w = 0.08 + 0.16 * (1.0 - v_f);
    float f = smoothstep(w, 0.0, abs(d - 0.92));
    c = vec4(vec3(0.96, 0.94, 0.89), 1.0) * f * v_a * 0.55;
  } else if (v_k == 2) {
    if (d >= 1.0) discard;
    float f = 1.0 - d;
    vec3 col = mix(vec3(0.47, 0.08, 0.0), mix(vec3(1.0, 0.6, 0.22), vec3(1.0, 0.97, 0.82), smoothstep(0.55, 0.95, f)), smoothstep(0.0, 0.5, f));
    c = vec4(col * f * f * 1.4, 0.0) * v_a * 0.9;
  } else if (v_k == 6) {
    if (d >= 1.0) discard;
    float f = 1.0 - d;
    c = vec4(vec3(1.0, 0.92, 0.7) * f * f * 1.5, 0.0) * v_a;
  } else if (v_k == 9) {
    // a fireball: a hot white core inside a swirl of orange going to smoke at the rim
    if (d >= 1.0) discard;
    float n = fbm(v_q * 2.5 + v_f * 3.0);
    float f = clamp(1.0 - d + (n - 0.5) * 0.5, 0.0, 1.0);
    vec3 col = mix(vec3(0.35, 0.08, 0.02), vec3(1.0, 0.55, 0.15), smoothstep(0.1, 0.55, f));
    col = mix(col, vec3(1.0, 0.95, 0.8), smoothstep(0.6, 0.95, f) * (1.0 - v_f));
    c = vec4(col * f * 1.6, 0.0) * v_a;
  } else if (v_k == 11) {
    // water thrown up by tracks and wheels: a quick white splash, lit like the smoke
    if (d >= 1.0) discard;
    float f = smoothstep(1.0, 0.15, d + (vnoise(v_q * 3.0 + v_s) - 0.5) * 0.4);
    vec3 col = vec3(0.84, 0.88, 0.92) + texture(u_light, gl_FragCoord.xy / u_lightSize).rgb * 0.4;
    float al = 0.7 * f;
    c = vec4(col * al, al) * v_a;
  } else if (v_k == 3) {
    c = vec4(vec3(1.0, 0.85, 0.56) * (1.0 - abs(v_q.y)), 0.0) * v_a;
  } else if (v_k == 8) {
    if (max(abs(v_q.x), abs(v_q.y)) > 1.0) discard;
    c = vec4(vec3(1.0, 0.69, 0.28), 0.0) * v_a;
  }
  o = c;
}
`;

// ------------------------------------------------------------------ blur for the bloom
export const BLUR_FS =
  HEAD +
  `
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_tex;
uniform vec2 u_dir;   // one texel along the blur
void main() {
  vec4 s = texture(u_tex, v_uv) * 0.227;
  s += (texture(u_tex, v_uv + u_dir * 1.385) + texture(u_tex, v_uv - u_dir * 1.385)) * 0.316;
  s += (texture(u_tex, v_uv + u_dir * 3.231) + texture(u_tex, v_uv - u_dir * 3.231)) * 0.070;
  o = s;
}
`;

// ------------------------------------------------------------------ a layer laid over as it is
/** a picture drawn at another size (the half-size smoke, GZ-68) laid over the target, premultiplied */
export const COPY_FS =
  HEAD +
  `
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_tex;
void main() {
  o = texture(u_tex, v_uv);
}
`;

// ------------------------------------------------------------------ light shafts
/**
 * Each pixel marches toward the sun over the scene and averages how bright the way is: open ground lets light
 * through, smoke columns, woods and wrecks do not, so darker lanes run from them away from the sun.
 */
export const RAYS_FS =
  HEAD +
  `
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_tex;
uniform vec2 u_dir;
uniform int u_taps;
void main() {
  vec2 uv = v_uv;
  float acc = 0.0, w = 1.0, tot = 0.0;
  for (int i = 0; i < 40; i++) {
    if (i >= u_taps) break;
    vec3 c = texture(u_tex, uv).rgb;
    float l = dot(c, vec3(0.3, 0.59, 0.11));
    acc += smoothstep(0.18, 0.55, l) * w;
    tot += w;
    w *= 0.95;
    uv += u_dir;
  }
  o = vec4(vec3(acc / tot), 1.0);
}
`;

// ------------------------------------------------------------------ smoothing the edges
/**
 * FXAA (after Timothy Lottes' FXAA 3.11, the small console version): where the brightness changes sharply, blend
 * along the edge, so the lines of buildings, roads and hulls do not stair-step.
 */
export const FXAA_FS =
  HEAD +
  `
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_tex;
uniform vec2 u_texel;
void main() {
  const vec3 LUMA = vec3(0.299, 0.587, 0.114);
  vec3 rgbM = texture(u_tex, v_uv).rgb;
  float lNW = dot(texture(u_tex, v_uv + vec2(-1.0, -1.0) * u_texel).rgb, LUMA);
  float lNE = dot(texture(u_tex, v_uv + vec2(1.0, -1.0) * u_texel).rgb, LUMA);
  float lSW = dot(texture(u_tex, v_uv + vec2(-1.0, 1.0) * u_texel).rgb, LUMA);
  float lSE = dot(texture(u_tex, v_uv + vec2(1.0, 1.0) * u_texel).rgb, LUMA);
  float lM = dot(rgbM, LUMA);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (lMax - lMin < max(0.0312, lMax * 0.125)) { o = vec4(rgbM, 1.0); return; }
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float reduce = max((lNW + lNE + lSW + lSE) * 0.25 * (1.0 / 8.0), 1.0 / 128.0);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * u_texel;
  vec3 a = 0.5 * (texture(u_tex, v_uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture(u_tex, v_uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture(u_tex, v_uv - dir * 0.5).rgb + texture(u_tex, v_uv + dir * 0.5).rgb);
  float lB = dot(b, LUMA);
  o = vec4(lB < lMin || lB > lMax ? a : b, 1.0);
}
`;

// ------------------------------------------------------------------ the last pass: light, fog, weather, the lens
/**
 * the slow fields of the air, at a quarter of the screen's size (GZ-63): each changes over tens to hundreds of map
 * units, so a quarter-size picture, smoothed up, looks the same as working them out for every pixel, at a sixteenth of
 * the cost. r the cloud shadows (fog banks in fog), g the fog of war's drifting edge, b the fog's colour, a the gusts
 * over the fields. The final pass reads them back.
 */
export const AIR_FS =
  HEAD +
  NOISE +
  `
in vec2 v_uv;
out vec4 o;
uniform vec3 u_cam;
uniform vec2 u_view;
uniform float u_time;
uniform vec2 u_wind;
uniform vec2 u_windDrift;
uniform int u_weather;
void main() {
  vec2 wp = u_cam.xy + vec2(v_uv.x, 1.0 - v_uv.y) * u_view / u_cam.z;
  float sky;
  if (u_weather == 3) sky = fbm(wp * 0.004 + u_windDrift * 0.6);
  else {
    vec2 cp = wp * 0.0013 + u_windDrift * 2.4;
    sky = fbm(cp) * 0.7 + fbm(cp * 2.7 + 5.0) * 0.3;
  }
  float edge = fbm(wp * 0.012 + vec2(u_time * 0.02, u_time * 0.012));
  float tint = fbm(wp * 0.004 + u_time * 0.01);
  vec2 wd = normalize(u_wind + vec2(0.001));
  float along = dot(wp, wd) * 0.012 - u_time * 1.1;
  float gust = fbm(vec2(along, dot(wp, vec2(-wd.y, wd.x)) * 0.004) + vec2(0.0, u_time * 0.05));
  o = vec4(sky, edge, tint, gust);
}
`;

export const FINAL_FS =
  HEAD +
  glareGlsl() +
  NOISE +
  `
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_scene;
uniform sampler2D u_light;
uniform sampler2D u_fog;
uniform sampler2D u_bloom;
uniform sampler2D u_hills;   // ground hills hide from every eye, in world cells
uniform sampler2D u_heat;
uniform sampler2D u_air;     // the slow fields of the air, a quarter size (AIR_FS)
uniform vec3 u_cam;
uniform vec2 u_view;
uniform vec3 u_world;        // W, H, H_LAND
uniform vec2 u_hillsSize;    // the hill-shadow grid's size in world units
uniform float u_time;
uniform float u_night;
uniform vec3 u_sunCol;
uniform int u_weather;       // 0 clear, 1 rain, 2 snow, 3 fog
uniform float u_wxShow;      // how strongly the weather is drawn, 0 to 1
uniform float u_high;
uniform float u_ultra;
uniform float u_fogOn;
uniform vec4 u_shock[16];    // screen x, y, radius (px), strength
uniform int u_nShock;
uniform vec4 u_haze[24];     // screen x, y, radius (px), strength
uniform int u_nHaze;
uniform float u_far;         // zoomed far out: leave out detail under a pixel (GZ-63)
uniform float u_shake;
uniform int u_mode;          // 0 plain, 1 thermal, 2 night vision
uniform float u_static;      // analogue video noise, 0 to 1
uniform float u_dive;        // an FPV committed to its dive
uniform float u_pilot;       // flying a drone by hand
uniform vec2 u_windDrift;
uniform sampler2D u_dof;     // the scene blurred, for the cinema's shallow focus
uniform sampler2D u_raysTex; // light shafts
uniform sampler2D u_mask;    // r hill height, g canopy, b water, a road (world)
uniform float u_focus;       // tilt-shift: how much outside the band blurs
uniform float u_focusY;      // the band's middle, 0 top to 1 bottom
uniform int u_grade;         // the cinema's grade: 1 cinematic, 2 alarm, 3 cold night-sight
uniform float u_gradeAmt;
uniform float u_clouds;      // the cloud deck of the opening descent
uniform float u_cloudCover;  // how much of a fair day's sky is cloud, 0 to 1
uniform float u_rays;        // light shafts' strength
uniform float u_flash;       // lightning, 0 to 1
uniform float u_wet;
uniform float u_rainNow;
uniform vec4 u_terr[16];     // Front mode: held towns and headquarters, world x, y, side (0 or 1), weight
uniform int u_nTerr;
uniform float u_front;       // how strongly the territory and the front line show, 0 to 1
uniform sampler2D u_norm;    // units and buildings: normal and height (render/normals.ts), premultiplied
uniform float u_hasNorm;
uniform sampler2D u_shade;   // the shadows the smoke throws (alpha)
uniform float u_shadeOn;
uniform float u_sunA;        // how strong the sun's shadows are now
uniform sampler2D u_mask2;   // r wheat fields, g open grassland (world)
uniform vec2 u_wind;
uniform float u_hdr;         // the scene holds light brighter than white
${WAVES}
/** the height of what stands at this point of the screen: buildings and units from the shape layer */
float standAt(vec2 uv) {
  vec4 n = texture(u_norm, uv);
  return n.a > 0.05 ? n.b / n.a * 48.0 : 0.0;
}

/** a film's shoulder: below the knee as it was, above it bright light rolls off to white instead of clipping */
vec3 shoulder(vec3 x) {
  const float k = 0.78;
  vec3 over = max(x - k, 0.0);
  return min(x, vec3(k)) + (1.0 - k) * (1.0 - exp(-over / (1.0 - k)));
}

vec3 rainLayer(vec2 sp, float cw, float ch, float speed, float len, float dens, float a) {
  vec2 q = vec2(sp.x + sp.y * 0.22, sp.y - u_time * speed);
  vec2 cell = floor(q / vec2(cw, ch));
  float r = hash(cell);
  if (r > dens) return vec3(0.0);
  vec2 f = fract(q / vec2(cw, ch));
  float x0 = 0.2 + 0.6 * hash(cell + 5.3);
  float y0 = hash(cell + 9.1) * (1.0 - len / ch);
  float w = smoothstep(1.4 / cw, 0.0, abs(f.x - x0));
  float s = step(y0, f.y) * step(f.y, y0 + len / ch);
  return vec3(0.78, 0.86, 0.94) * w * s * a;
}

float snowLayer(vec2 sp, float cell, float speed, float size, float sway) {
  vec2 q = vec2(sp.x + sin(u_time * 0.7 + sp.y * 0.01) * sway, sp.y - u_time * speed);
  vec2 c = floor(q / cell);
  vec2 f = fract(q / cell) * cell;
  vec2 p = vec2(hash(c), hash(c + 4.4)) * (cell - size * 2.0) + size;
  if (hash(c + 8.8) > 0.55) return 0.0;
  return smoothstep(size, size * 0.3, length(f - p));
}

void main() {
  vec2 sp = vec2(v_uv.x, 1.0 - v_uv.y) * u_view;
  vec2 off = vec2(0.0);
  // the shock wave of a big blast bends the picture as it runs out
  for (int i = 0; i < 16; i++) {
    if (i >= u_nShock) break;
    vec4 s = u_shock[i];
    vec2 dv = sp - s.xy;
    float d = length(dv);
    float w = max(6.0, s.z * 0.18);
    float ring = exp(-pow((d - s.z) / w, 2.0));
    off += (d > 0.001 ? dv / d : vec2(0.0)) * ring * s.w * 7.0;
  }
  // hot air shimmers over fires and engines: a plume that rises from the source, waving as it climbs
  for (int i = 0; i < 24; i++) {
    if (i >= u_nHaze) break;
    vec4 h = u_haze[i];
    vec2 dv = sp - h.xy;
    // taller than wide, and reaching higher above the source than below it
    vec2 e = vec2(dv.x, dv.y < 0.0 ? dv.y * 0.55 : dv.y * 1.6);
    float d = length(e);
    if (d > h.z) continue;
    float k = (1.0 - d / h.z);
    k = k * k * h.w;
    float rise = sp.y * 0.3 + u_time * 10.0 + h.x * 0.7;
    off += vec2(sin(rise) + 0.5 * sin(rise * 2.3 + sp.x * 0.11), 0.6 * cos(sp.x * 0.27 + u_time * 8.0 + h.y)) * 2.2 * k;
  }
  // a weak link tears the picture: whole lines slide sideways
  if (u_static > 0.0) {
    float line = floor(sp.y / 3.0);
    float tear = (hash(vec2(line, floor(u_time * 24.0))) - 0.5) * 2.0;
    off.x += tear * u_static * u_static * 22.0 * step(0.86 - u_static * 0.3, hash(vec2(line * 0.37, floor(u_time * 9.0))));
  }
  // the FPV's wide lens: a slight fisheye that tightens in the dive
  if (u_pilot > 0.5) {
    vec2 cc = sp / u_view - 0.5;
    float r2 = dot(cc, cc);
    off += cc * u_view * r2 * (0.08 + 0.22 * u_dive);
  }
  vec2 uv = v_uv + vec2(off.x, -off.y) / u_view;
  vec3 col;
  float ca = u_shake * 0.0025 + u_static * 0.004;
  if (ca > 0.0) {
    vec2 dir = (uv - 0.5) * ca;
    col = vec3(texture(u_scene, uv + dir).r, texture(u_scene, uv).g, texture(u_scene, uv - dir).b);
  } else col = texture(u_scene, uv).rgb;
  // the cinema's tilt-shift: sharp in a band across the screen, soft above and below, like a model railway
  if (u_focus > 0.001) {
    float band = abs((1.0 - uv.y) - u_focusY);
    col = mix(col, texture(u_dof, uv).rgb, smoothstep(0.07, 0.36, band) * u_focus);
  }
  vec2 wp = u_cam.xy + vec2(uv.x, 1.0 - uv.y) * u_view / u_cam.z;
  vec4 air = texture(u_air, uv);

  if (u_high > 0.5 && wp.y < u_world.z) {
    vec4 here = texture(u_norm, uv);
    float stand = u_hasNorm > 0.5 ? 1.0 - smoothstep(0.05, 0.5, here.a) : 1.0;
    // the shadows of the smoke drifting over the ground and everything on it
    if (u_shadeOn > 0.5) col *= 1.0 - 0.5 * texture(u_shade, uv).a * u_sunA * (1.0 - u_night);
    // the ground darkens where something taller stands beside it: round buildings, under vehicles, along the woods
    float h0 = u_hasNorm > 0.5 ? standAt(uv) : 0.0, occ = 0.0;
    float c0 = texture(u_mask, wp / u_world.xy).g;
    int taps = u_ultra > 0.5 ? 12 : u_far > 0.5 ? 4 : 8;
    float rad = clamp(9.0 * u_cam.z, 5.0, 28.0);
    for (int i = 0; i < 12; i++) {
      if (i >= taps) break;
      float a = float(i) * 6.2832 / float(taps) + 0.4;
      vec2 o2 = vec2(cos(a), sin(a)) * rad * (0.6 + 0.4 * float(i & 1));
      if (u_hasNorm > 0.5) occ += clamp((standAt(uv + vec2(o2.x, -o2.y) / u_view) - h0) / 10.0, 0.0, 1.0);
      float cn = texture(u_mask, (wp + o2 / u_cam.z * 1.6) / u_world.xy).g;
      occ += clamp((cn - c0) * 1.6, 0.0, 1.0) * 0.7;
    }
    col *= 1.0 - 0.42 * clamp(occ / float(taps), 0.0, 1.0);
    // gusts across the wheat and the grass: bands of sheen running with the wind
    vec4 fm = texture(u_mask2, wp / u_world.xy);
    float field = (fm.r + fm.g * 0.45) * stand;
    if (field > 0.01) {
      vec2 wd = normalize(u_wind + vec2(0.001));
      float gust = air.a;
      float bright = smoothstep(0.5, 0.75, gust), dark = smoothstep(0.42, 0.3, gust);
      float flick = u_far > 0.5 ? 0.0 : vnoise(wp * 0.35 + wd * u_time * 3.0) - 0.5;
      col *= 1.0 + field * (0.16 * bright - 0.07 * dark + 0.05 * flick) * (1.0 - 0.6 * u_night);
    }
  }

  // light: the darkness of the night, with the fires, guns, buildings and headlights lighting it
  vec3 L = texture(u_light, uv).rgb;
  vec3 amb = mix(vec3(1.0), vec3(0.34, 0.4, 0.6), u_night);
  // lightning lights the whole field cold and white for a moment
  amb = mix(amb, vec3(1.25, 1.3, 1.5), u_flash);
  col = col * (amb + L * (0.25 + 1.9 * u_night)) + L * 0.06 * (1.0 - u_night);

  // water mirrors the battle: rivers and puddles carry the fires and lamps above them, and a sheen of the sky
  vec4 mk = texture(u_mask, wp / u_world.xy);
  float water = smoothstep(0.35, 0.8, mk.b);
  float pud = 0.0;
  if (u_wet > 0.01 && wp.y < u_world.z) {
    float pn = fbm(wp * 0.018 + 3.0) + mk.a * 0.18 + (1.0 - mk.r) * 0.06;
    pud = smoothstep(0.66, 0.7, pn) * smoothstep(0.25, 0.9, u_wet) * (1.0 - mk.g) * (1.0 - step(0.5, mk.b));
  }
  float refl = max(water, pud * 0.85);
  if (refl > 0.01) {
    float rip = (vnoise(wp * 0.12 + vec2(0.0, u_time * 1.4)) - 0.5) * (u_rainNow > 0.5 ? 0.02 : 0.008);
    // on a river the mirror breaks on the same waves the ground draws: each tap is pushed by the waves' slope, more
    // the farther down the mirror it reaches, and smeared along the wind, so a fire's reflection runs out in a long
    // broken streak that shivers as the waves pass (light-buffer uv: y up, so the world's wind flips)
    vec2 bendV = vec2(0.0), smear = vec2(0.0);
    if (u_high > 0.5 && water > 0.01) {
      vec2 ws = waveSlope(wp) * vec2(1.0, -1.0);
      bendV = ws * 0.04 * water * (u_rainNow > 0.5 ? 1.6 : 1.0);
      smear = normalize(u_wind + vec2(0.001)) * vec2(1.0, -1.0) * 0.003 * water;
    }
    vec3 R = vec3(0.0);
    for (int i = 1; i <= 4; i++) {
      float fi = float(i);
      R += texture(u_light, uv + vec2(rip, fi * 0.011) + bendV * (1.0 + 0.6 * fi) + smear * fi).rgb * (1.0 - fi * 0.17);
    }
    float fres = 0.55 + 0.45 * vnoise(wp * 0.05 + u_time * 0.3);
    vec3 skyC = mix(vec3(0.35, 0.42, 0.5), u_sunCol * 0.8, 0.4) * (1.0 - u_night * 0.85) + vec3(0.8, 0.85, 1.0) * u_flash;
    col += refl * (R * (0.3 + 0.9 * u_night) * fres + skyC * (0.06 + 0.3 * u_flash));
  }

  // the lit battlefield, before anything in the air: the glare guard below keeps it readable
  vec3 seen = col;
  // light shafts: a low sun through the haze, broken by the smoke
  if (u_rays > 0.001) {
    float r = texture(u_raysTex, uv).r;
    col = col * (1.0 - 0.1 * u_rays) + u_sunCol * r * u_rays * 0.2;
  }

  // the front (Front mode): each side's ground tinted by its held towns, a glowing line where they meet
  if (u_front > 0.001 && u_nTerr > 0 && wp.y < u_world.z) {
    float ua = 0.0, ru = 0.0;
    for (int i = 0; i < 16; i++) {
      if (i >= u_nTerr) break;
      vec4 t = u_terr[i];
      vec2 dv = wp - t.xy;
      float inf = t.w / (dot(dv, dv) + 9.0e4);
      if (t.z < 0.5) ua += inf; else ru += inf;
    }
    float side = (ua - ru) / (ua + ru + 1e-9);
    vec3 tc = side > 0.0 ? vec3(0.23, 0.53, 1.0) : vec3(0.85, 0.12, 0.16);
    col = mix(col, tc, abs(side) * smoothstep(0.0, 0.6, abs(side)) * 0.32 * u_front);
    float px = max(fwidth(side), 1e-4);
    float line = 1.0 - smoothstep(px * 1.2, px * 4.5, abs(side));
    float pulse = 0.85 + 0.15 * sin(u_time * 2.2 + (wp.x + wp.y) * 0.01);
    col += vec3(1.0, 0.86, 0.45) * line * pulse * (0.35 + 0.65 * u_front) * u_front;
  }

  // fog of war over the land: cold and grey where nobody looks, its edge drifting like haze
  if (u_fogOn > 0.5 && wp.y < u_world.z) {
    float v = texture(u_fog, uv).r;
    if (u_high > 0.5) {
      float n = air.g;
      v = clamp(v + (n - 0.5) * 0.6 * v * (1.0 - v) * 4.0, 0.0, 1.0);
    }
    vec4 hs = texture(u_hills, wp / u_hillsSize);
    float fogA = max(0.6 * (1.0 - v), hs.a);
    vec3 fogC = vec3(0.063, 0.086, 0.118) + (u_high > 0.5 ? vec3(0.03) * air.b : vec3(0.0));
    fogC += vec3(0.1, 0.11, 0.14) * u_flash;
    col = mix(col, fogC, fogA);
  }

  // the weather in the air, as strongly as the player wants it drawn
  vec3 preAir = col;
  if (u_weather == 1) {
    col = mix(col, vec3(0.157, 0.204, 0.251), 0.18);
    col += rainLayer(sp, 9.0, 120.0, 520.0, 14.0, 0.55, 0.22 * (1.0 + 2.0 * u_flash));
    if (u_high > 0.5) {
      col += rainLayer(sp + 31.0, 13.0, 150.0, 760.0, 22.0, 0.5, 0.3);
      col += rainLayer(sp + 77.0, 21.0, 190.0, 1050.0, 34.0, 0.45, 0.4);
    }
  } else if (u_weather == 2) {
    col = mix(col, vec3(0.9, 0.925, 0.94), 0.16);
    float s = snowLayer(sp, 26.0, 28.0, 1.0, 8.0);
    if (u_high > 0.5) s += snowLayer(sp + 13.0, 38.0, 46.0, 1.6, 14.0) + snowLayer(sp + 41.0, 60.0, 74.0, 2.5, 22.0);
    col = mix(col, vec3(1.0), clamp(s, 0.0, 1.0) * 0.85);
  } else if (u_weather == 3) {
    float banks = u_high > 0.5 ? air.r : 0.5;
    col = mix(col, vec3(0.84, 0.855, 0.8), 0.3 + 0.3 * smoothstep(0.35, 0.8, banks));
  } else if (u_high > 0.5 && u_night < 0.5) {
    // a fair day: the shadows of clouds drift over the ground with the wind, soft-edged and cool, more of them on a
    // cloudier day; the sunlit ground between them warms a touch
    float cl = air.r;
    float edge = mix(0.6, 0.44, u_cloudCover);
    float sh = smoothstep(edge, edge + 0.07, cl) * clamp(1.0 - 2.0 * u_night, 0.0, 1.0);
    col = mix(col * mix(vec3(1.0), vec3(1.06, 1.03, 0.97), 1.0 - sh), col * vec3(0.55, 0.6, 0.72), sh * 0.9);
  }

  col = mix(preAir, col, u_wxShow);

  // glow: fire, flashes and tracers bloom into the air around them. A barrage stacks glow on glow: past a point it
  // rolls off, and the eye stops down a little under it, so the ground stays readable
  if (u_high > 0.5) {
    vec3 bl = texture(u_bloom, uv).rgb * (u_ultra > 0.5 ? 0.9 : 0.6);
    float bL = dot(bl, vec3(0.3, 0.59, 0.11));
    col *= 1.0 / (1.0 + GLARE_ADAPT * bL);
    col += bl / (1.0 + bL / GLARE_BLOOM_MAX);
  }
  // the glare guard: weather, haze, light shafts and glow together lift the battlefield only so far
  {
    vec3 lift = col - seen;
    float lL = dot(lift, vec3(0.3, 0.59, 0.11));
    if (lL > GLARE_AIR) col = seen + lift * (GLARE_AIR / lL);
  }

  // the cloud deck the opening descent falls through: near the camera, so it swells faster than the ground
  if (u_clouds > 0.001) {
    vec2 cw = u_cam.xy + u_view / (2.0 * u_cam.z) + (sp - u_view * 0.5) / (u_cam.z * 2.4);
    vec2 cp = cw * 0.0011 + vec2(u_time * 0.006, u_time * 0.002);
    float n = fbm(cp) * 0.65 + fbm(cp * 3.1 + 7.0) * 0.35;
    float a = smoothstep(0.62 - 0.36 * u_clouds, 0.76 - 0.3 * u_clouds, n) * min(1.0, u_clouds * 1.6);
    col *= 1.0 - 0.2 * smoothstep(0.45, 0.7, fbm(cp + 0.03)) * u_clouds;
    // lit tops toward the sun, cool grey undersides
    float lit = smoothstep(-0.06, 0.08, n - fbm(cp + vec2(0.012, -0.009)));
    vec3 cc = mix(vec3(0.7, 0.75, 0.82), vec3(1.0, 0.99, 0.97), smoothstep(0.4, 0.8, n) * 0.6 + lit * 0.4);
    cc *= mix(vec3(1.0), u_sunCol, 0.22);
    col = mix(col, cc, a);
  }

  // the grade: the sun's colour, a touch more contrast and colour, cool in rain, grey in snow
  col *= mix(vec3(1.0), u_sunCol, 0.22);
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(vec3(lum), col, u_weather == 2 ? 0.85 : u_weather == 1 ? 0.92 : 1.06);
  if (u_weather == 1) col *= vec3(0.94, 0.98, 1.05);
  // bright fire, flares and lightning roll off to white like film instead of clipping flat
  if (u_hdr > 0.5) col = shoulder(max(col, 0.0));
  col = clamp(col, 0.0, 1.0);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
  // the cinema's grade
  if (u_gradeAmt > 0.001) {
    vec3 gc = col;
    float gl = dot(gc, vec3(0.3, 0.59, 0.11));
    if (u_grade == 1) {
      gc = mix(gc, gc * vec3(1.1, 1.0, 0.86), smoothstep(0.3, 0.9, gl));
      gc = mix(gc, gc * vec3(0.84, 0.97, 1.14), 1.0 - smoothstep(0.05, 0.5, gl));
      gc = mix(vec3(gl), gc, 1.12);
      gc = mix(gc, gc * gc * (3.0 - 2.0 * gc), 0.35);
    } else if (u_grade == 2) {
      gc = mix(gc, vec3(gl * 1.3, gl * 0.5, gl * 0.42), 0.5);
    } else if (u_grade == 3) {
      gc = mix(vec3(gl), gc, 0.4) * vec3(0.82, 0.95, 1.12);
    }
    col = mix(col, clamp(gc, 0.0, 1.0), u_gradeAmt);
  }

  // the drone camera
  if (u_mode == 1) {
    float heat = texture(u_heat, uv).r;
    // a thermal camera does not care about daylight: undo the night's darkness, so the ground reads in mid greys
    float l = dot(col, vec3(0.3, 0.59, 0.11)) / max(0.3, dot(amb, vec3(0.3, 0.59, 0.11)));
    float t = clamp(l * 0.5 + 0.1 + heat * 1.1, 0.0, 1.0);
    col = vec3(t);
  } else if (u_mode == 2) {
    float l = dot(col, vec3(0.3, 0.59, 0.11));
    l = clamp(l * 2.2 + 0.05, 0.0, 1.0);
    l += (hash(sp + fract(u_time) * 91.0) - 0.5) * 0.14;
    col = vec3(0.12, 1.0, 0.3) * l;
  }
  if (u_static > 0.0) {
    float nz = hash(sp * 0.7 + fract(u_time * 13.0) * 113.0);
    float bar = smoothstep(0.0, 0.08, abs(fract(sp.y / u_view.y * 0.7 - u_time * 0.35) - 0.5) - 0.42);
    col = mix(col, vec3(nz), u_static * 0.55);
    col *= 1.0 - (1.0 - bar) * u_static * 0.35;
    col.r += u_static * 0.06 * sin(sp.y * 0.9 + u_time * 40.0);
  }
  // the lens: a vignette, deeper at night and through a drone's camera, and a fine grain
  vec2 cc = sp / u_view - 0.5;
  float vig = smoothstep(0.35, 0.85, length(cc * vec2(1.0, u_view.y / u_view.x) * 1.25));
  col *= 1.0 - vig * (0.16 + 0.3 * u_night + 0.35 * u_pilot);
  if (u_high > 0.5) col += (hash(sp + fract(u_time * 7.0) * 57.0) - 0.5) * 0.025;
  o = vec4(col, 1.0);
}
`;
