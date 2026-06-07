import type { Segment, View } from "../types";

/** The projected 2D segment for edge `e`. */
export function edgeSegment(view: View, e: number): Segment {
  const a = view.edges.a[e] * 2,
    b = view.edges.b[e] * 2;
  return [view.points[a], view.points[a + 1], view.points[b], view.points[b + 1]];
}
