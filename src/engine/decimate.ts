/**
 * Vertex-clustering decimation (ported from the prototype's core.py).
 *
 * Lay a grid of g×g×g cubic cells over the model, merge all vertices in a cell into
 * their average, and drop faces that collapse. Coarser grid = fewer faces. We binary
 * search the grid resolution for the finest one whose result fits the target face count.
 * Everything runs in a fixed order, so the same input always gives the same output.
 */
import { dropDegenerateFaces, removeUnusedVertices } from "./mesh";
import type { Mesh } from "./types";

const MAX_GRID = 1024;

export function decimate(mesh: Mesh, targetFaces: number): Mesh {
  const target = Math.max(1, Math.floor(targetFaces));
  if (mesh.indices.length / 3 <= target) return mesh;

  const grid = makeGrid(mesh.positions);
  // Face count isn't perfectly monotonic in g, but the search is deterministic and
  // close enough: we only need "about the target, never above it".
  let lo = 1,
    hi = MAX_GRID;
  if (countFaces(mesh.indices, cluster(grid, hi).ids) <= target) lo = hi;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (countFaces(mesh.indices, cluster(grid, mid).ids) <= target) lo = mid;
    else hi = mid - 1;
  }
  // A tiny target can make every face collapse. Slightly over the target beats an empty
  // drawing, so use the coarsest grid that still leaves some faces.
  while (lo < MAX_GRID && countFaces(mesh.indices, cluster(grid, lo).ids) === 0) lo++;
  return build(mesh, cluster(grid, lo));
}

interface Grid {
  positions: Float32Array;
  min: [number, number, number];
  size: number;
}

function makeGrid(positions: Float32Array): Grid {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
  return { positions, min, size };
}

/** Map each vertex to a cluster id (cells numbered in first-seen vertex order). */
function cluster(grid: Grid, g: number): { ids: Int32Array; count: number } {
  const { positions, min, size } = grid;
  const vertexCount = positions.length / 3;
  const ids = new Int32Array(vertexCount);
  const cellToCluster = new Map<number, number>();
  const cell = size / g;
  for (let v = 0; v < vertexCount; v++) {
    const ix = Math.min(g - 1, Math.floor((positions[v * 3] - min[0]) / cell));
    const iy = Math.min(g - 1, Math.floor((positions[v * 3 + 1] - min[1]) / cell));
    const iz = Math.min(g - 1, Math.floor((positions[v * 3 + 2] - min[2]) / cell));
    const key = ix + g * (iy + g * iz);
    let id = cellToCluster.get(key);
    if (id === undefined) {
      id = cellToCluster.size;
      cellToCluster.set(key, id);
    }
    ids[v] = id;
  }
  return { ids, count: cellToCluster.size };
}

/** Faces that survive clustering (duplicates still counted, so this is an upper bound). */
function countFaces(indices: Uint32Array, ids: Int32Array): number {
  let n = 0;
  for (let f = 0; f < indices.length; f += 3) {
    const a = ids[indices[f]],
      b = ids[indices[f + 1]],
      c = ids[indices[f + 2]];
    if (a !== b && b !== c && a !== c) n++;
  }
  return n;
}

function build(mesh: Mesh, { ids, count }: { ids: Int32Array; count: number }): Mesh {
  // Representative vertex = average of the cluster.
  const sums = new Float64Array(count * 3);
  const hits = new Uint32Array(count);
  for (let v = 0; v < ids.length; v++) {
    const c = ids[v];
    sums[c * 3] += mesh.positions[v * 3];
    sums[c * 3 + 1] += mesh.positions[v * 3 + 1];
    sums[c * 3 + 2] += mesh.positions[v * 3 + 2];
    hits[c]++;
  }
  const positions = new Float32Array(count * 3);
  for (let c = 0; c < count; c++)
    for (let k = 0; k < 3; k++) positions[c * 3 + k] = sums[c * 3 + k] / hits[c];

  const remapped = new Uint32Array(mesh.indices.length);
  for (let i = 0; i < remapped.length; i++) remapped[i] = ids[mesh.indices[i]];
  const indices = dropDuplicateFaces(dropDegenerateFaces(remapped));
  return removeUnusedVertices({ positions, indices });
}

/**
 * Two faces on the same three vertices (in any order) are duplicates after clustering.
 * Sort face numbers by their sorted corner triple, keep the first of each run, and
 * return the survivors in their original order.
 */
function dropDuplicateFaces(indices: Uint32Array): Uint32Array {
  const faces = indices.length / 3;
  const sorted = new Uint32Array(indices.length);
  for (let f = 0; f < faces; f++) {
    let a = indices[f * 3],
      b = indices[f * 3 + 1],
      c = indices[f * 3 + 2],
      t;
    if (a > b) {
      t = a;
      a = b;
      b = t;
    }
    if (b > c) {
      t = b;
      b = c;
      c = t;
    }
    if (a > b) {
      t = a;
      a = b;
      b = t;
    }
    sorted[f * 3] = a;
    sorted[f * 3 + 1] = b;
    sorted[f * 3 + 2] = c;
  }
  const order = new Uint32Array(faces);
  for (let f = 0; f < faces; f++) order[f] = f;
  order.sort(
    (p, q) =>
      sorted[p * 3] - sorted[q * 3] ||
      sorted[p * 3 + 1] - sorted[q * 3 + 1] ||
      sorted[p * 3 + 2] - sorted[q * 3 + 2] ||
      p - q,
  );
  const keep = new Uint8Array(faces);
  for (let i = 0; i < faces; i++) {
    const f = order[i],
      prev = i > 0 ? order[i - 1] : -1;
    const same =
      prev >= 0 &&
      sorted[f * 3] === sorted[prev * 3] &&
      sorted[f * 3 + 1] === sorted[prev * 3 + 1] &&
      sorted[f * 3 + 2] === sorted[prev * 3 + 2];
    if (!same) keep[f] = 1;
  }
  const out: number[] = [];
  for (let f = 0; f < faces; f++)
    if (keep[f]) out.push(indices[f * 3], indices[f * 3 + 1], indices[f * 3 + 2]);
  return out.length === indices.length ? indices : new Uint32Array(out);
}
