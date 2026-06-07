import type { Segment, View } from "../types";
import { edgeSegment } from "./edge";

/** Every triangle edge that touches at least one front-facing face. */
export function wireframe(view: View): Segment[] {
  const { edges, front } = view;
  const out: Segment[] = [];
  for (let e = 0; e < edges.count; e++) {
    const f1 = edges.f1[e];
    if (front[edges.f0[e]] || (f1 >= 0 && front[f1])) out.push(edgeSegment(view, e));
  }
  return out;
}
