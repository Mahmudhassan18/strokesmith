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

/** Rotation in degrees. See `transform.ts` for the order they are applied in. */
export interface Rotation {
  x: number;
  y: number;
  z: number;
}

export type PaperSize = "A4" | "A3";

/** Portrait paper sizes in millimetres. */
export const PAPER_SIZES: Record<PaperSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
};

export type ModeSettings =
  | { kind: "wireframe" }
  | { kind: "outline" }
  /** angleThreshold: degrees between neighbouring faces before their shared edge is drawn. */
  | { kind: "blueprint"; angleThreshold: number }
  | { kind: "slices"; count: number }
  /** angle: hatch line direction in degrees; spacing: gap between the densest lines in mm. */
  | { kind: "hatch"; angle: number; spacing: number };

export type ModeKind = ModeSettings["kind"];

export interface RenderSettings {
  /** Decimate until the mesh has at most this many faces. */
  targetFaces: number;
  rotation: Rotation;
  mode: ModeSettings;
  paper: PaperSize;
  /** Empty border around the drawing, in mm. Defaults to 15. */
  marginMm?: number;
}

/**
 * Edge -> faces adjacency. Edge `e` joins vertices `a[e]` and `b[e]` (a < b) and is shared
 * by faces `f0[e]` and `f1[e]`; `f1[e]` is -1 for an open (boundary) edge.
 * `faceCount[e]` > 2 means a non-manifold edge (more than two faces meet there).
 */
export interface EdgeTable {
  count: number;
  a: Uint32Array;
  b: Uint32Array;
  f0: Int32Array;
  f1: Int32Array;
  faceCount: Uint8Array;
}

/** Everything a mode needs to draw one view of a prepared mesh. */
export interface View {
  indices: Uint32Array;
  edges: EdgeTable;
  /** Normalized model-space positions (before rotation), xyz per vertex. Used by slices. */
  modelPositions: Float32Array;
  /** Projected vertex positions in paper mm, xy per vertex. */
  points: Float32Array;
  /** Face normals after rotation, xyz per face. The camera looks down -z. */
  normals: Float32Array;
  /** 1 if the face points toward the camera. */
  front: Uint8Array;
}
