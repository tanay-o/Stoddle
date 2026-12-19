// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The mist behind the nav dial, drawn as one Skia shader (`DialMist`). The paper mist is four
 * layers of cloud-like noise that drift left at their own speeds inside a fixed dome, tallest round
 * the dial and thick at the bottom edge. The colour lives inside it as two ribbons in one band
 * (user's decision 2026-12-14, "Tide"): they ripple left, cross over and under each other, blend
 * where they meet, and swell up and down together.
 *
 * Every movement comes round again after `MIST_LOOP_S`, so the clock can wrap without a jump and
 * the numbers stay small enough for a phone's GPU: each speed moves the noise a whole number of its
 * periods in one loop, and each wave turns a whole number of times.
 */

/** Seconds until the mist's movement repeats exactly. */
export const MIST_LOOP_S = 600;

/** How strong each colour shows in the ribbons: the usual leaf in full, the signals a little less. */
export const MIST_TONE_STRENGTH = { usual: 1, signal: 0.62 } as const;

/** How high the dome is at the screen's sides, as a share of the mist's height. */
export const MIST_SIDES = 122 / 162;

export const MIST_SHADER = `
uniform float2 size;
// How far down the canvas the mist starts: 0 when it fills it.
uniform float drop;
uniform float time;
uniform float amount;
uniform half3 paper;
uniform half3 usual;
uniform half3 alarm;
uniform half3 struggle;
uniform half3 recovered;
uniform half3 seeking;
uniform half4 tone;
uniform float seek;
// 1 while it stands behind the open dial's name: thin below the name, so the foot is never solid.
uniform float lifted;

const float TAU = 6.2831853;
const float LOOP = ${MIST_LOOP_S.toFixed(1)};
const float SIDES = ${MIST_SIDES.toFixed(6)};
const float USUAL = ${MIST_TONE_STRENGTH.usual.toFixed(2)};
const float SIGNAL = ${MIST_TONE_STRENGTH.signal.toFixed(2)};

// Turns per loop, as an angle per second.
float w(float turns) { return TAU * turns / LOOP; }

float hash(float2 p, float s) {
  p += s * float2(17.13, 31.71);
  float3 q = fract(float3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// Value noise that repeats every n cells across.
float noise(float2 p, float s, float n) {
  float2 i = floor(p);
  float2 f = p - i;
  float2 u = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, n);
  float x1 = mod(i.x + 1.0, n);
  float a = hash(float2(x0, i.y), s);
  float b = hash(float2(x1, i.y), s);
  float c = hash(float2(x0, i.y + 1.0), s);
  float d = hash(float2(x1, i.y + 1.0), s);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Puffs of three sizes, 0 to 1, repeating every 780 points across.
float puff(float2 p, float s) {
  float v = noise(float2(p.x / 97.5, p.y / 60.0 + 0.1), s, 8.0)
    + 0.5 * noise(float2(p.x / 48.75 + 0.3, p.y / 30.0 + 0.4), s + 1.0, 16.0)
    + 0.25 * noise(float2(p.x / 24.375, p.y / 15.0 + 0.7), s + 2.0, 32.0);
  return clamp((v / 1.75 - 0.22) / 0.56, 0.0, 1.0);
}

float ease(float t) {
  t = clamp(t, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

// One layer's thickness at depth d (0 at the dome's top, 1 at the bottom edge).
float fog(float d, float g, float low, float patchy) {
  float gap = 1.0 - g;
  float from = low / 2.0;
  float body = ease(((d - from) * 2.9) / (1.0 - from) - 0.35 * gap);
  return 0.72 * body * (1.0 - patchy * 0.6 * gap * (1.0 - d));
}

// How much of a layer has gathered, coming in over its own part of the gathering.
float reveal(float from, float to) { return ease((amount - from) / (to - from)); }

float ribbon(float y, float at, float width) {
  float k = (y - at) / width;
  return exp(-k * k);
}

half4 main(float2 pos) {
  float x = pos.x;
  float y = pos.y - drop;
  if (y < 0.0) return half4(0.0);
  float h = size.y;
  float side = clamp(abs(x - size.x / 2.0) / (size.x / 2.0), 0.0, 1.0);
  float top = h * SIDES + h * (1.0 - SIDES) * pow(cos(side * TAU / 4.0), 1.4);
  float d = clamp(1.0 - (h - y) / top, 0.0, 1.0);
  if (d <= 0.0) return half4(0.0);
  float t = time;

  // The paper mist: four layers drifting left, a whole number of 780-point periods a loop.
  float keep = 1.0;
  keep *= 1.0 - fog(d, puff(float2(x + 3.9 * t, y), 29.0), 0.45, 0.9) * reveal(0.0, 0.6);
  keep *= 1.0 - fog(d, puff(float2(x + 6.5 * t, y), 53.0), 0.2, 0.7) * reveal(0.12, 0.75);
  keep *= 1.0 - fog(d, puff(float2(x + 9.1 * t, y), 71.0), 0.08, 0.35) * reveal(0.28, 0.9);
  keep *= 1.0 - fog(d, puff(float2(x + 11.7 * t, y), 97.0), 0.0, 0.15) * reveal(0.42, 1.0);
  float alpha = 1.0 - keep;
  if (alpha <= 0.0) return half4(0.0);

  // The tide: two ribbons in one band that swell together and cross as they ripple left.
  float swell = 0.08 * sin(w(43.0) * t);
  float y1 = h - top * (0.46 + swell + 0.1 * sin(x / 62.0 + w(86.0) * t)
    + 0.03 * sin(x / 23.0 + w(153.0) * t + 1.0));
  float y2 = h - top * (0.46 + 0.85 * swell + 0.1 * sin(x / 78.0 + w(62.0) * t + 2.6)
    + 0.03 * sin(x / 29.0 + w(124.0) * t));
  float g1 = ribbon(y, y1, 11.0 + 3.0 * sin(x / 40.0 + w(48.0) * t));
  float g2 = 0.85 * ribbon(y, y2, 10.0 + 3.0 * sin(x / 35.0 + w(76.0) * t + 1.0));
  float colour = (1.0 - (1.0 - g1) * (1.0 - g2))
    * (0.55 + 0.45 * puff(float2(x + 10.4 * t, y), 11.0))
    * ease((amount - 0.2) / 0.8);

  float sum = max(0.001, tone.x + tone.y + tone.z + tone.w + seek);
  half3 hue = (usual * tone.x + alarm * tone.y + struggle * tone.z + recovered * tone.w
    + seeking * seek) / sum;
  float strength = (USUAL * tone.x + SIGNAL * (tone.y + tone.z + tone.w + seek)) / sum;
  half3 rgb = mix(paper, hue, colour * strength);
  if (lifted > 0.0) {
    float wisps = puff(float2(x + 6.5 * t, y), 41.0);
    float body = smoothstep(0.1, 0.48, (h - y) / h);
    float thin = mix(0.2 + 0.5 * wisps, 0.9 + 0.08 * wisps, body);
    alpha *= mix(1.0, thin, min(lifted, 1.0));
  }
  return half4(rgb * alpha, alpha);
}
`;
