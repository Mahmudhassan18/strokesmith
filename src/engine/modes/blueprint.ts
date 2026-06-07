import type { Segment, View } from "../types";
import { edgeSegment } from "./edge";
import { isSilhouette } from "./outline";

/**
 * Silhouette plus "feature" edges: creases where two visible faces meet at more than
 * `angleThreshold` degrees. Flat or gently curved areas get no lines, which gives the
 * clean technical-drawing look. Non-manifold edges (3+ faces) always count as features.
 */
export function blueprint(view: View, angleThreshold: number): Segment[] {
  const { edges, front, normals } = view;
  const cosThreshold = Math.cos((angleThreshold * Math.PI) / 180);
  const out: Segment[] = [];
  for (let e = 0; e < edges.count; e++) {
    if (isSilhouette(view, e)) {
      out.push(edgeSegment(view, e));
      continue;
    }
    const f0 = edges.f0[e],
      f1 = edges.f1[e];
    if (f1 < 0 || !front[f0] || !front[f1]) continue;
    if (edges.faceCount[e] > 2) {
      out.push(edgeSegment(view, e));
      continue;
    }
    const dot =
      normals[f0 * 3] * normals[f1 * 3] +
      normals[f0 * 3 + 1] * normals[f1 * 3 + 1] +
      normals[f0 * 3 + 2] * normals[f1 * 3 + 2];
    if (dot < cosThreshold) out.push(edgeSegment(view, e));
  }
  return out;
}
