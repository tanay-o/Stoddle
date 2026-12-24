// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the stationery packages are made of (1.2, F24): paper and card, brass, and cloudy paper, each a
 * Skia shader lit by one lamp. Neon hardly shades; glitter is flakes that each lie their own way,
 * so they flash one after another as a thing turns.
 *
 * A shader reads its pictures before it can end early. Ending first leaves the chip guessing how
 * large the picture is beside an edge, and dots appear there.
 */
import { Skia } from '@shopify/react-native-skia';

/** Every material starts with these uniforms: `facingOf` (9 numbers), then the page's colour over it. */
const HEAD = `
uniform float3 N;
uniform float3 X;
uniform float3 Y;
uniform float4 fog;
const float3 LAMP = float3(-0.3599, -0.4799, 0.7999);

float hash(float2 p) {
  float3 q = fract(float3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(float2 p) {
  float2 i = floor(p);
  float2 f = p - i;
  float2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1, 0)), u.x),
             mix(hash(i + float2(0, 1)), hash(i + float2(1, 1)), u.x), u.y);
}
`;

const PAPER = `${HEAD}
uniform shader image;
// The colour of a note, tab or strip, whose picture holds only its shade (red) and how white it is (green).
uniform float4 tint;
// 0 plain, 1 neon, 2 glitter.
uniform float finish;
uniform float tooth;
uniform float gloss;
uniform float2 middle;

float3 flakes(float3 c, float2 p) {
  float3 o = c * 0.82;
  for (int k = 0; k < 2; k++) {
    float size = k == 0 ? 1.05 : 1.9;
    float2 q = p / size + float(k) * 37.0;
    float2 i = floor(q);
    float2 f = fract(q) - 0.5;
    float a = hash(i);
    float b = hash(i + 91.0);
    float d = hash(i + 17.0);
    float3 lies = normalize(N + X * (a - 0.5) * 1.5 + Y * (b - 0.5) * 1.5);
    float flash = pow(max(0.0, dot(lies, normalize(LAMP + float3(0, 0, 1)))), 46.0);
    float w = smoothstep(0.62, 0.38, max(abs(f.x), abs(f.y)));
    o = mix(o, c * (0.55 + 0.75 * d), w * 0.55);
    o += (c * 0.45 + float3(0.62, 0.6, 0.55)) * flash * w * (k == 0 ? 0.95 : 1.3);
  }
  return o;
}

half4 main(float2 p) {
  float4 t = image.eval(p);
  if (t.a < 0.004) return half4(0);
  float3 c = t.rgb / t.a;
  if (tint.a > 0.5) c = mix(tint.rgb * (0.76 + 0.48 * c.r), float3(1), c.g);
  float grain = noise(p * 2.6) * 0.5 + noise(p * 6.1) * 0.3 + noise(p * float2(0.9, 7.0)) * 0.2;
  c *= 1.0 + (grain - 0.5) * tooth;
  if (finish > 1.5) c = flakes(c, p);
  else if (finish > 0.5) c = min(float3(1), c * 1.08 + 0.02);
  if (gloss > 0.0) {
    // A slanted band that slides across as it turns.
    float v = dot(p - middle, float2(0.8, 0.6)) * 0.013 + N.x * 1.5 - N.y * 0.9;
    float band = smoothstep(0.0, 0.05, v) * smoothstep(0.27, 0.22, v) * 0.3
               + smoothstep(0.32, 0.35, v) * smoothstep(0.42, 0.39, v) * 0.2;
    c = mix(c, float3(1), band * gloss) + pow(1.0 - abs(N.z), 3.0) * gloss * 0.3;
  }
  c = mix(c, fog.rgb, fog.a);
  return half4(half3(clamp(c, 0.0, 1.0) * t.a), half(t.a));
}
`;

/** A snap: a beaded ring, a groove, and a stud or a hollow in the middle. */
const BRASS = `${HEAD}
uniform float radius;
uniform float stud;

half4 main(float2 p) {
  float d = length(p) / radius;
  float a = smoothstep(1.0, 1.0 - 0.9 / radius, d);
  if (a <= 0.0) return half4(0);
  float2 o = p / max(length(p), 0.001);
  float s = 0.0;
  if (d > 0.62) s = (d - 0.81) / 0.19;
  else if (d > 0.5) s = -0.9 * (1.0 - abs(d - 0.56) / 0.06);
  else if (d > 0.3) s = 0.12;
  else s = stud > 0.5 ? d / 0.3 * 0.95 : -0.8 * d / 0.3;
  s = clamp(s, -1.0, 1.0);
  float bead = d > 0.62 ? sin(atan(o.y, o.x) * 22.0) * 0.16 : 0.0;
  float3 n = normalize(N * sqrt(max(0.05, 1.0 - s * s * 0.86))
    + (X * o.x + Y * o.y) * s * 0.93 + (Y * o.x - X * o.y) * bead);
  float3 r = 2.0 * n.z * n - float3(0, 0, 1);
  float v = r.y * 0.62 + r.x * 0.35;
  float3 c = mix(float3(0.99, 0.9, 0.62), float3(0.72, 0.5, 0.2), smoothstep(-0.7, 0.1, v));
  c = mix(c, float3(0.33, 0.2, 0.07), smoothstep(0.05, 0.62, v));
  c = mix(c, float3(0.86, 0.68, 0.36), smoothstep(0.62, 0.95, v));
  c += float3(1.0, 0.95, 0.8) * pow(max(0.0, dot(r, LAMP)), 24.0) * 0.9;
  c *= 1.0 - 0.45 * smoothstep(0.05, 0.0, abs(d - 0.6)) - 0.35 * smoothstep(0.04, 0.0, abs(d - 0.3));
  c = mix(c, fog.rgb, fog.a);
  return half4(half3(clamp(c, 0.0, 1.0) * a), half(a));
}
`;

/** Paper you see through: what is behind is blurred, and clearer where the paper touches it. */
const CLOUDY = `${HEAD}
uniform shader blurred;
uniform shader sharp;
uniform shader outline;
// How far what is in the bag has slid up, and how the slant moves it against the paper.
uniform float slid;
uniform float2 lean;
uniform float thick;
uniform float holds;

float crease(float2 p, float2 way, float at, float wide) {
  float v = (dot(p, way) - at) / wide;
  return v * exp(-v * v);
}

half4 main(float2 p) {
  float edge = outline.eval(p).a;
  float2 q = p - lean + float2(0, slid);
  float4 soft = blurred.eval(q);
  float4 clear = sharp.eval(q);
  if (edge < 0.004) return half4(0);
  float some = smoothstep(0.35, 0.75, noise(p * 0.055 + 3.0));
  float2 bump = float2(0.94, 0.34) * crease(p, float2(0.94, 0.34), 64.0, 3.4) * 0.5
    + float2(0.5, -0.866) * crease(p, float2(0.5, -0.866), -22.0, 2.6) * 0.42 * some
    + float2(0.2, 0.98) * crease(p, float2(0.2, 0.98), 88.0, 4.0) * 0.32
    + float2(0.87, -0.5) * crease(p, float2(0.87, -0.5), 12.0, 2.2) * 0.3
    + (float2(noise(p * 0.07), noise(p * 0.07 + 40.0)) - 0.5) * 0.34;
  float3 n = normalize(N + X * bump.x + Y * bump.y);
  float haze = thick * (0.9 + 0.2 * noise(p * 0.5)) + 0.05 * (noise(p * float2(1.7, 9.0)) - 0.5)
    + 0.03 * (hash(floor(p * 2.6)) - 0.5);
  haze = clamp(haze, 0.0, 1.0);
  float touch = smoothstep(0.45, 0.8, noise(p * 0.045 + float2(9.0, 2.0)));
  float4 inside = mix(soft, clear, touch * 0.42) * holds;
  float light = 0.7 + 0.36 * max(0.0, dot(n, LAMP));
  float3 c = float3(0.955, 0.962, 0.97) * light * haze
    + inside.rgb * (0.86 + 0.14 * light) * (1.0 - haze);
  float a = haze + inside.a * (1.0 - haze);
  c += pow(max(0.0, dot(n, normalize(LAMP + float3(0, 0, 1)))), 38.0) * 0.16 * a;
  c = mix(c, fog.rgb * a, fog.a);
  return half4(half3(clamp(c, 0.0, a) * edge), half(a * edge));
}
`;

export const STATIONERY_SHADERS = {
  paper: PAPER,
  brass: BRASS,
  cloudy: CLOUDY,
};

export const stationeryMaterials = {
  paper: Skia.RuntimeEffect.Make(PAPER),
  brass: Skia.RuntimeEffect.Make(BRASS),
  cloudy: Skia.RuntimeEffect.Make(CLOUDY),
};
