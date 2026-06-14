/**
 * The single entry point. The on-screen preview and the SVG export both call `render()`,
 * so what you see is exactly what gets plotted (the prototype used two different engines).
 */
import { decimate } from "./decimate";
import {
  buildEdges,
  classifyFrontFaces,
  computeFaceNormals,
  rotateNormals,
} from "./mesh";
import { blueprint } from "./modes/blueprint";
import { hatch } from "./modes/hatch";
import { outline } from "./modes/outline";
import { slices } from "./modes/slices";
import { isDrawable } from "./segment";
import { wireframe } from "./modes/wireframe";
import {
  normalizePositions,
  projectToPaper,
  rotatePositions,
  rotationMatrix,
} from "./transform";
import {
  PAPER_SIZES,
  type EdgeTable,
  type Mesh,
  type RenderSettings,
  type Segment,
  type View,
} from "./types";

export const DEFAULT_MARGIN_MM = 15;

/** Rotation-independent data: decimated, normalized mesh with normals and edges. */
export interface PreparedMesh {
  positions: Float32Array;
  indices: Uint32Array;
  normals: Float32Array;
  edges: EdgeTable;
  faceCount: number;
}

// Decimation and the edge map only depend on (mesh, targetFaces), not on rotation or
// mode, so keep the last result per mesh. Dragging a slider then skips that work.
const cache = new WeakMap<Mesh, { targetFaces: number; prepared: PreparedMesh }>();

export function prepareMesh(mesh: Mesh, targetFaces: number): PreparedMesh {
  const hit = cache.get(mesh);
  if (hit && hit.targetFaces === targetFaces) return hit.prepared;
  const reduced = decimate(mesh, targetFaces);
  const positions = normalizePositions(reduced.positions);
  const prepared: PreparedMesh = {
    positions,
    indices: reduced.indices,
    normals: computeFaceNormals(positions, reduced.indices),
    edges: buildEdges(reduced.indices, positions.length / 3),
    faceCount: reduced.indices.length / 3,
  };
  cache.set(mesh, { targetFaces, prepared });
  return prepared;
}

export function render(mesh: Mesh, settings: RenderSettings): Segment[] {
  return drawMode(mesh, settings).filter(isDrawable);
}

function drawMode(mesh: Mesh, settings: RenderSettings): Segment[] {
  const prepared = prepareMesh(mesh, settings.targetFaces);
  if (prepared.faceCount === 0) return [];

  const r = rotationMatrix(settings.rotation);
  const paper = PAPER_SIZES[settings.paper];
  const normals = rotateNormals(prepared.normals, r);
  const view: View = {
    indices: prepared.indices,
    edges: prepared.edges,
    modelPositions: prepared.positions,
    points: projectToPaper(
      rotatePositions(prepared.positions, r),
      paper.width,
      paper.height,
      settings.marginMm ?? DEFAULT_MARGIN_MM,
    ),
    normals,
    front: classifyFrontFaces(normals),
  };

  const mode = settings.mode;
  switch (mode.kind) {
    case "wireframe":
      return wireframe(view);
    case "outline":
      return outline(view);
    case "blueprint":
      return blueprint(view, mode.angleThreshold);
    case "slices":
      return slices(view, mode.count);
    case "hatch":
      return hatch(view, mode.angle, mode.spacing);
  }
}
