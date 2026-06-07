import type { Segment, View } from "../types";

/**
 * Contour lines: cut the model with `count` evenly spaced planes perpendicular to a
 * model-space axis (default 2 = the model's own up axis, Z for STL). Because the cut
 * happens before rotation, the contours stay attached to the model when you rotate it.
 *
 * Only front faces are cut, so the back of the model stays hidden. Orthographic
 * projection is linear, so interpolating the already-projected 2D points is exact.
 */
export function slices(view: View, count: number, axis: 0 | 1 | 2 = 2): Segment[] {
  const { indices, modelPositions: pos, points, front } = view;
  const n = Math.max(1, Math.floor(count));
  let min = Infinity,
    max = -Infinity;
  for (let i = axis; i < pos.length; i += 3) {
    if (pos[i] < min) min = pos[i];
    if (pos[i] > max) max = pos[i];
  }
  const step = (max - min) / n;
  if (!(step > 0)) return [];

  const out: Segment[] = [];
  for (let f = 0; f < front.length; f++) {
    if (!front[f]) continue;
    const i0 = indices[f * 3],
      i1 = indices[f * 3 + 1],
      i2 = indices[f * 3 + 2];
    const h0 = pos[i0 * 3 + axis],
      h1 = pos[i1 * 3 + axis],
      h2 = pos[i2 * 3 + axis];
    const lo = Math.min(h0, h1, h2),
      hi = Math.max(h0, h1, h2);
    // Plane k sits at min + (k + 0.5) * step. Visit only planes inside this face's range.
    const kStart = Math.max(0, Math.ceil((lo - min) / step - 0.5));
    for (let k = kStart; k < n; k++) {
      const level = min + (k + 0.5) * step;
      if (level > hi) break;
      // "Below" is strict and "above" includes equality, so a triangle is crossed on
      // exactly 0 or 2 edges even when a vertex lies right on the plane.
      let found = 0,
        x0 = 0,
        y0 = 0,
        x1 = 0,
        y1 = 0;
      for (let s = 0; s < 3; s++) {
        const va = s === 0 ? i0 : s === 1 ? i1 : i2;
        const vb = s === 0 ? i1 : s === 1 ? i2 : i0;
        const ha = s === 0 ? h0 : s === 1 ? h1 : h2;
        const hb = s === 0 ? h1 : s === 1 ? h2 : h0;
        if (ha < level === hb < level) continue;
        const t = (level - ha) / (hb - ha);
        const x = points[va * 2] + t * (points[vb * 2] - points[va * 2]);
        const y = points[va * 2 + 1] + t * (points[vb * 2 + 1] - points[va * 2 + 1]);
        if (found === 0) {
          x0 = x;
          y0 = y;
        } else {
          x1 = x;
          y1 = y;
        }
        found++;
      }
      if (found === 2) out.push([x0, y0, x1, y1]);
    }
  }
  return out;
}
