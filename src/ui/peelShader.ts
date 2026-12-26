// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The old cover coming off a book (1.2), drawn as one Skia shader over the new cover: the part still
 * stuck down, the roll, and the sheet's paper back lying over it, with the shade each throws.
 * Where the roll is comes from `domain/peel`. What it doesn't cover is left clear.
 */
export const PEEL_SHADER = `
uniform shader sheet;
// The cover's place on the canvas and its size.
uniform float2 at;
uniform float2 size;
// How round its corners are: at the spine, at the fore edge.
uniform float2 corners;
uniform float2 dir;
uniform float fold;
uniform float roll;
uniform half3 back;
uniform half4 spine;

const float PI = 3.14159265;

// How far inside the cover a point is: under 0, outside it.
float inside(float2 p) {
  float2 q = p - size * 0.5;
  float r = q.x < 0.0 ? corners.x : corners.y;
  float2 a = abs(q) - size * 0.5 + r;
  return r - min(max(a.x, a.y), 0.0) - length(max(a, 0.0));
}

float edge(float2 p) { return clamp(inside(p) + 0.5, 0.0, 1.0); }

half4 face(float2 p) {
  half3 c = sheet.eval(clamp(p, float2(0.5), size - 0.5)).rgb;
  float line = step(3.0, p.x) * step(p.x, 4.0);
  c = mix(c, spine.rgb, spine.a * line);
  return half4(c, 1.0) * edge(p);
}

half4 over(half4 top, half4 under) { return top + under * (1.0 - top.a); }

half4 main(float2 xy) {
  float2 p = xy - at;
  float s = dot(p, dir);
  float a = s - fold;

  // Past the roll there is no sheet, only its shade on the new cover.
  if (a > roll) {
    float deep = inside(p + dir * (fold + roll * PI * 0.5 - s));
    float shade = 0.34 * (1.0 - smoothstep(roll, roll + 26.0, a))
      * smoothstep(-10.0, 6.0, deep);
    return half4(0.0, 0.0, 0.0, shade);
  }

  float2 topAt;
  float2 lowAt;
  float topLight;
  float lowLight = 1.0;
  if (a > 0.0) {
    float t = asin(clamp(a / roll, 0.0, 1.0));
    topAt = p + dir * (fold + roll * (PI - t) - s);
    lowAt = p + dir * (fold + roll * t - s);
    // The roll turns away from the light at its edge.
    topLight = mix(1.0, 0.66, pow(a / roll, 2.0));
    lowLight = 1.0 - 0.45 * (a / roll);
  } else {
    topAt = p + dir * (fold + PI * roll - a - s);
    lowAt = p;
    topLight = mix(1.0, 0.9, smoothstep(0.0, 70.0, -a));
  }

  half4 low = face(lowAt);
  low.rgb *= lowLight;
  float shade = 0.24 * smoothstep(-18.0, 0.0, inside(topAt));
  half4 top = half4(back * topLight, 1.0) * edge(topAt);
  return over(top, over(half4(0.0, 0.0, 0.0, shade), low));
}
`;
