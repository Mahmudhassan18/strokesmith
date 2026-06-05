/**
 * Tiny generated meshes for tests. All are closed, centred on the origin and wound
 * counter-clockwise when seen from outside (so face normals point outward).
 */
import type { Mesh } from "../types";

/** Flip any triangle whose normal points toward the origin. Only valid for convex shapes. */
function orientOutward(positions: number[], indices: number[]): Mesh {
  for (let f = 0; f < indices.length; f += 3) {
    const [a, b, c] = [indices[f], indices[f + 1], indices[f + 2]];
    const p = (i: number, k: number) => positions[i * 3 + k];
    const ux = p(b, 0) - p(a, 0),
      uy = p(b, 1) - p(a, 1),
      uz = p(b, 2) - p(a, 2);
    const vx = p(c, 0) - p(a, 0),
      vy = p(c, 1) - p(a, 1),
      vz = p(c, 2) - p(a, 2);
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const cx = p(a, 0) + p(b, 0) + p(c, 0);
    const cy = p(a, 1) + p(b, 1) + p(c, 1);
    const cz = p(a, 2) + p(b, 2) + p(c, 2);
    if (nx * cx + ny * cy + nz * cz < 0) {
      indices[f + 1] = c;
      indices[f + 2] = b;
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/** Axis-aligned cube from -1 to 1: 8 vertices, 12 triangles. */
export function cube(): Mesh {
  const positions: number[] = [];
  for (let i = 0; i < 8; i++)
    positions.push(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1);
  const quads = [
    [0, 2, 6, 4], // -x
    [1, 3, 7, 5], // +x
    [0, 1, 5, 4], // -y
    [2, 3, 7, 6], // +y
    [0, 1, 3, 2], // -z
    [4, 5, 7, 6], // +z
  ];
  const indices = quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  return orientOutward(positions, indices);
}

/** Regular tetrahedron: 4 vertices, 4 triangles. */
export function tetrahedron(): Mesh {
  const positions = [1, 1, 1, -1, -1, 1, -1, 1, -1, 1, -1, -1];
  return orientOutward(positions, [0, 1, 2, 0, 1, 3, 0, 2, 3, 1, 2, 3]);
}

/** UV sphere of radius 1 with poles on the z axis: 2 * segments * (rings - 1) triangles. */
export function uvSphere(rings = 16, segments = 32): Mesh {
  const positions: number[] = [0, 0, 1];
  for (let r = 1; r < rings; r++) {
    const theta = (Math.PI * r) / rings;
    for (let s = 0; s < segments; s++) {
      const phi = (2 * Math.PI * s) / segments;
      positions.push(
        Math.sin(theta) * Math.cos(phi),
        Math.sin(theta) * Math.sin(phi),
        Math.cos(theta),
      );
    }
  }
  positions.push(0, 0, -1);
  const bottom = positions.length / 3 - 1;
  const ring = (r: number, s: number) => 1 + (r - 1) * segments + (s % segments);
  const indices: number[] = [];
  for (let s = 0; s < segments; s++) {
    indices.push(0, ring(1, s), ring(1, s + 1));
    indices.push(bottom, ring(rings - 1, s + 1), ring(rings - 1, s));
    for (let r = 1; r < rings - 1; r++) {
      const a = ring(r, s),
        b = ring(r, s + 1),
        c = ring(r + 1, s + 1),
        d = ring(r + 1, s);
      indices.push(a, b, c, a, c, d);
    }
  }
  return orientOutward(positions, indices);
}
