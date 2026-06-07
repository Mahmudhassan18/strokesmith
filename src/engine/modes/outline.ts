import type { Segment, View } from "../types";
import { edgeSegment } from "./edge";

/** True if edge `e` is on the silhouette: a front face meets a back face, or an open edge of a front face. */
export function isSilhouette(view: View, e: number): boolean {
  const { edges, front } = view;
  const f1 = edges.f1[e];
  if (f1 < 0) return front[edges.f0[e]] === 1;
  return front[edges.f0[e]] !== front[f1];
}

/** Silhouette edges only. */
export function outline(view: View): Segment[] {
  const out: Segment[] = [];
  for (let e = 0; e < view.edges.count; e++)
    if (isSilhouette(view, e)) out.push(edgeSegment(view, e));
  return out;
}
