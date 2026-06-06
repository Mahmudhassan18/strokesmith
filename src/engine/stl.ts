/** STL parsing (binary + ASCII) into an indexed mesh with shared vertices. */
import { dropDegenerateFaces, removeUnusedVertices } from "./mesh";
import type { Mesh } from "./types";

export class StlParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StlParseError";
  }
}

export interface ParseOptions {
  /**
   * Size of the snapping grid: corners that round to the same grid point merge. Defaults
   * to a millionth of the model's bounding-box diagonal, which absorbs float noise
   * without merging real detail.
   */
  tolerance?: number;
}

export function parseStl(
  data: ArrayBuffer | Uint8Array,
  options: ParseOptions = {},
): Mesh {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const soup = looksBinary(bytes) ? readBinary(bytes) : readAscii(bytes);
  if (soup.length === 0) throw new StlParseError("The file contains no triangles.");
  const mesh = indexTriangles(soup, options.tolerance);
  if (mesh.indices.length === 0)
    throw new StlParseError("Every triangle in the file has zero area.");
  return mesh;
}

/**
 * Binary STL: 80-byte header, uint32 triangle count, then 50 bytes per triangle.
 * Many binary files start their header with "solid" too, so the size check comes first.
 */
function looksBinary(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 84) return false;
  const count = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(
    80,
    true,
  );
  const expected = 84 + count * 50;
  if (expected === bytes.byteLength) return true;
  const head = new TextDecoder().decode(bytes.subarray(0, 5)).toLowerCase();
  // Some exporters append padding after the triangles.
  return head !== "solid" && count > 0 && expected < bytes.byteLength;
}

function readBinary(bytes: Uint8Array): Float32Array {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = dv.getUint32(80, true);
  const soup = new Float32Array(count * 9);
  for (let t = 0; t < count; t++) {
    const base = 84 + t * 50 + 12; // skip the stored normal; we recompute it
    for (let k = 0; k < 9; k++) {
      const value = dv.getFloat32(base + k * 4, true);
      if (!Number.isFinite(value))
        throw new StlParseError(`Triangle ${t} has an invalid coordinate.`);
      soup[t * 9 + k] = value;
    }
  }
  return soup;
}

function readAscii(bytes: Uint8Array): Float32Array {
  const text = new TextDecoder().decode(bytes);
  if (!/^\s*solid/i.test(text)) throw new StlParseError("This is not an STL file.");
  const values: number[] = [];
  const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    for (let k = 1; k <= 3; k++) {
      const value = Number(m[k]);
      if (!Number.isFinite(value))
        throw new StlParseError(`Invalid vertex value "${m[k]}".`);
      values.push(value);
    }
  }
  if (values.length % 9 !== 0)
    throw new StlParseError("A facet does not have exactly 3 vertices.");
  return new Float32Array(values);
}

/**
 * Turn a triangle soup (9 floats per triangle) into an indexed mesh. STL stores every
 * triangle's corners separately; merging equal corners is what lets neighbouring faces
 * share edges, which blueprint/outline/wireframe all depend on.
 *
 * Each vertex is snapped to a grid of `tolerance`-sized cells and looked up in an
 * open-addressing hash table made of typed arrays (no per-vertex objects).
 */
export function indexTriangles(soup: Float32Array, tolerance?: number): Mesh {
  const corners = soup.length / 3;
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < soup.length; i += 3) {
    minX = Math.min(minX, soup[i]);
    maxX = Math.max(maxX, soup[i]);
    minY = Math.min(minY, soup[i + 1]);
    maxY = Math.max(maxY, soup[i + 1]);
    minZ = Math.min(minZ, soup[i + 2]);
    maxZ = Math.max(maxZ, soup[i + 2]);
  }
  const diagonal = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ);
  const tol = tolerance ?? (diagonal > 0 ? diagonal * 1e-6 : 1e-9);

  let size = 1;
  while (size < corners * 2) size <<= 1;
  const mask = size - 1;
  const table = new Int32Array(size).fill(-1); // slot -> unique vertex id
  const keys = new Float64Array(corners * 3); // snapped coordinates per unique vertex
  const positions = new Float32Array(corners * 3);
  const indices = new Uint32Array(corners);
  let unique = 0;

  for (let c = 0; c < corners; c++) {
    const qx = Math.round((soup[c * 3] - minX) / tol);
    const qy = Math.round((soup[c * 3 + 1] - minY) / tol);
    const qz = Math.round((soup[c * 3 + 2] - minZ) / tol);
    let slot =
      (Math.imul(qx | 0, 73856093) ^
        Math.imul(qy | 0, 19349663) ^
        Math.imul(qz | 0, 83492791)) &
      mask;
    for (;;) {
      const id = table[slot];
      if (id === -1) {
        table[slot] = unique;
        keys[unique * 3] = qx;
        keys[unique * 3 + 1] = qy;
        keys[unique * 3 + 2] = qz;
        positions[unique * 3] = soup[c * 3];
        positions[unique * 3 + 1] = soup[c * 3 + 1];
        positions[unique * 3 + 2] = soup[c * 3 + 2];
        indices[c] = unique++;
        break;
      }
      if (keys[id * 3] === qx && keys[id * 3 + 1] === qy && keys[id * 3 + 2] === qz) {
        indices[c] = id;
        break;
      }
      slot = (slot + 1) & mask;
    }
  }

  return removeUnusedVertices({
    positions: positions.slice(0, unique * 3),
    indices: dropDegenerateFaces(indices),
  });
}
