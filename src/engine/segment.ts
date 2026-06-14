import type { Segment } from "./types";

/**
 * Segments shorter than this (mm, on both axes) are dropped. They come from cuts that
 * pass exactly through a vertex, and a plotter would only dab a dot. One shared rule,
 * so the preview, the line count and the SVG always contain the same segments.
 */
export const MIN_SEGMENT_LENGTH = 0.01;

export function isDrawable([x1, y1, x2, y2]: Segment): boolean {
  return (
    Math.abs(x2 - x1) >= MIN_SEGMENT_LENGTH || Math.abs(y2 - y1) >= MIN_SEGMENT_LENGTH
  );
}
