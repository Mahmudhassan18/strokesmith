/** Mesh topology helpers: normals, edge adjacency, back-face classification. */
import type { EdgeTable, Mesh } from "./types";
import type { Mat3 } from "./transform";

/**
 * Faces whose rotated normal has z at or below this count as back-facing. A small positive
 * value keeps faces seen exactly edge-on (z ≈ 1e-17 from float noise) out of the front set.
 */
const FRONT_EPSILON = 1e-6;

/** Unit normal per face (right-hand rule on the winding). Zero-area faces get (0, 0, 0). */
export function computeFaceNormals(
  positions: Float32Array,
  indices: Uint32Array,
): Float32Array {
  const faces = indices.length / 3;
  const normals = new Float32Array(faces * 3);
  for (let f = 0; f < faces; f++) {
    const a = indices[f * 3] * 3,
      b = indices[f * 3 + 1] * 3,
      c = indices[f * 3 + 2] * 3;
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 0) {
      normals[f * 3] = nx / len;
      normals[f * 3 + 1] = ny / len;
      normals[f * 3 + 2] = nz / len;
    }
  }
  return normals;
}

/** Build the edge -> faces map once; every mode reuses it. */
export function buildEdges(indices: Uint32Array, vertexCount: number): EdgeTable {
  const faces = indices.length / 3;
  const max = faces * 3;
  const a = new Uint32Array(max),
    b = new Uint32Array(max);
  const f0 = new Int32Array(max),
    f1 = new Int32Array(max).fill(-1);
  const faceCount = new Uint8Array(max);
  // Key = lo * vertexCount + hi. Fits a double exactly for any mesh that fits in memory.
  const lookup = new Map<number, number>();
  let count = 0;
  for (let f = 0; f < faces; f++) {
    for (let k = 0; k < 3; k++) {
      const v0 = indices[f * 3 + k],
        v1 = indices[f * 3 + ((k + 1) % 3)];
      const lo = v0 < v1 ? v0 : v1,
        hi = v0 < v1 ? v1 : v0;
      const key = lo * vertexCount + hi;
      const e = lookup.get(key);
      if (e === undefined) {
        lookup.set(key, count);
        a[count] = lo;
        b[count] = hi;
        f0[count] = f;
        faceCount[count] = 1;
        count++;
      } else {
        if (faceCount[e] === 1) f1[e] = f;
        if (faceCount[e] < 255) faceCount[e]++;
      }
    }
  }
  return {
    count,
    a: a.slice(0, count),
    b: b.slice(0, count),
    f0: f0.slice(0, count),
    f1: f1.slice(0, count),
    faceCount: faceCount.slice(0, count),
  };
}

/** Rotate unit face normals by `r` (row-major 3x3). */
export function rotateNormals(normals: Float32Array, r: Mat3): Float32Array {
  const out = new Float32Array(normals.length);
  for (let i = 0; i < normals.length; i += 3) {
    const x = normals[i],
      y = normals[i + 1],
      z = normals[i + 2];
    out[i] = r[0] * x + r[1] * y + r[2] * z;
    out[i + 1] = r[3] * x + r[4] * y + r[5] * z;
    out[i + 2] = r[6] * x + r[7] * y + r[8] * z;
  }
  return out;
}

/** 1 for faces that point toward the camera (view normal z > 0), else 0. */
export function classifyFrontFaces(viewNormals: Float32Array): Uint8Array {
  const front = new Uint8Array(viewNormals.length / 3);
  for (let f = 0; f < front.length; f++)
    front[f] = viewNormals[f * 3 + 2] > FRONT_EPSILON ? 1 : 0;
  return front;
}

/** Drop vertices no face refers to and renumber the indices. */
export function removeUnusedVertices(mesh: Mesh): Mesh {
  const vertexCount = mesh.positions.length / 3;
  const remap = new Int32Array(vertexCount).fill(-1);
  let used = 0;
  for (let i = 0; i < mesh.indices.length; i++) {
    const v = mesh.indices[i];
    if (remap[v] === -1) remap[v] = used++;
  }
  if (used === vertexCount) return mesh;
  const positions = new Float32Array(used * 3);
  for (let v = 0; v < vertexCount; v++) {
    const n = remap[v];
    if (n === -1) continue;
    positions[n * 3] = mesh.positions[v * 3];
    positions[n * 3 + 1] = mesh.positions[v * 3 + 1];
    positions[n * 3 + 2] = mesh.positions[v * 3 + 2];
  }
  const indices = new Uint32Array(mesh.indices.length);
  for (let i = 0; i < indices.length; i++) indices[i] = remap[mesh.indices[i]];
  return { positions, indices };
}

/** Keep only faces whose three corners are distinct vertices. */
export function dropDegenerateFaces(indices: Uint32Array): Uint32Array {
  const out = new Uint32Array(indices.length);
  let n = 0;
  for (let f = 0; f < indices.length; f += 3) {
    const a = indices[f],
      b = indices[f + 1],
      c = indices[f + 2];
    if (a === b || b === c || a === c) continue;
    out[n++] = a;
    out[n++] = b;
    out[n++] = c;
  }
  return n === indices.length ? indices : out.slice(0, n);
}
