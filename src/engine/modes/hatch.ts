import type { Segment, View } from "../types";
import { outline } from "./outline";

/** Light direction in view space: from the upper right, toward the viewer. */
const LIGHT = (() => {
  const l = [0.4, 0.6, 1];
  const len = Math.hypot(l[0], l[1], l[2]);
  return [l[0] / len, l[1] / len, l[2] / len];
})();

/** Faces lighter than this (every n-th line, n above it) get no hatching. */
const MAX_LINE_STEP = 12;

/**
 * Light-based shading with parallel lines, plus the silhouette on top.
 *
 * All hatch lines sit on one shared grid (`spacing` mm apart, at `angle` degrees).
 * A face keeps every n-th grid line, where n grows as the face gets brighter, so the
 * darkest faces are hatched at `spacing` and lines continue across neighbouring faces
 * that have similar shade instead of breaking at every triangle edge.
 */
export function hatch(view: View, angle: number, spacing: number): Segment[] {
  const { indices, points, normals, front } = view;
  const gap = Math.max(spacing, 0.05);
  const a = (angle * Math.PI) / 180;
  const ca = Math.cos(a),
    sa = Math.sin(a);
  const out: Segment[] = [];

  for (let f = 0; f < front.length; f++) {
    if (!front[f]) continue;
    const light =
      normals[f * 3] * LIGHT[0] +
      normals[f * 3 + 1] * LIGHT[1] +
      normals[f * 3 + 2] * LIGHT[2];
    const darkness = 1 - Math.max(0, light);
    const step = Math.max(1, Math.round(1 / Math.max(darkness, 1e-6)));
    if (step > MAX_LINE_STEP) continue;
    const lineGap = gap * step;

    // Rotate the triangle into hatch coordinates: v runs along the lines, u across them.
    const i0 = indices[f * 3] * 2,
      i1 = indices[f * 3 + 1] * 2,
      i2 = indices[f * 3 + 2] * 2;
    const u0 = -sa * points[i0] + ca * points[i0 + 1],
      v0 = ca * points[i0] + sa * points[i0 + 1];
    const u1 = -sa * points[i1] + ca * points[i1 + 1],
      v1 = ca * points[i1] + sa * points[i1 + 1];
    const u2 = -sa * points[i2] + ca * points[i2 + 1],
      v2 = ca * points[i2] + sa * points[i2 + 1];
    const uMin = Math.min(u0, u1, u2),
      uMax = Math.max(u0, u1, u2);

    for (let k = Math.ceil(uMin / lineGap); k * lineGap <= uMax; k++) {
      const u = k * lineGap;
      let found = 0,
        vA = 0,
        vB = 0;
      for (let s = 0; s < 3; s++) {
        const ua = s === 0 ? u0 : s === 1 ? u1 : u2,
          ub = s === 0 ? u1 : s === 1 ? u2 : u0;
        const va = s === 0 ? v0 : s === 1 ? v1 : v2,
          vb = s === 0 ? v1 : s === 1 ? v2 : v0;
        if (ua < u === ub < u) continue;
        const v = va + ((u - ua) / (ub - ua)) * (vb - va);
        if (found === 0) vA = v;
        else vB = v;
        found++;
      }
      // Back to paper coordinates: x = v·cos − u·sin, y = v·sin + u·cos.
      if (found === 2)
        out.push([
          ca * vA - sa * u,
          sa * vA + ca * u,
          ca * vB - sa * u,
          sa * vB + ca * u,
        ]);
    }
  }
  return out.concat(outline(view));
}
