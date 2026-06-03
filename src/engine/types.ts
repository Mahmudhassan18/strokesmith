/**
 * Shared engine types. Nothing in `src/engine/` may import React, the DOM or Three.js:
 * the same code must run in the preview, in the SVG export and in tests.
 */

/** Triangle mesh with shared vertices. */
export interface Mesh {
  /** xyz triplets, one per vertex. */
  positions: Float32Array;
  /** Three vertex indices per triangle. */
  indices: Uint32Array;
}

/** A 2D line segment in paper millimetres: [x1, y1, x2, y2]. Origin top-left, y down. */
export type Segment = [number, number, number, number];
