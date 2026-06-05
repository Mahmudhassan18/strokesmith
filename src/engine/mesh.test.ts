import { describe, expect, it } from "vitest";
import {
  buildEdges,
  classifyFrontFaces,
  computeFaceNormals,
  removeUnusedVertices,
} from "./mesh";
import { cube, tetrahedron, uvSphere } from "./testing/shapes";

describe("computeFaceNormals", () => {
  it("gives unit normals that point away from the centre", () => {
    for (const mesh of [cube(), tetrahedron(), uvSphere()]) {
      const normals = computeFaceNormals(mesh.positions, mesh.indices);
      for (let f = 0; f < mesh.indices.length / 3; f++) {
        const n = [normals[f * 3], normals[f * 3 + 1], normals[f * 3 + 2]];
        expect(Math.hypot(...n)).toBeCloseTo(1, 5);
        const a = mesh.indices[f * 3] * 3;
        const outward =
          n[0] * mesh.positions[a] +
          n[1] * mesh.positions[a + 1] +
          n[2] * mesh.positions[a + 2];
        expect(outward).toBeGreaterThan(0);
      }
    }
  });

  it("gives axis-aligned normals for the cube", () => {
    const m = cube();
    const normals = computeFaceNormals(m.positions, m.indices);
    for (const value of normals)
      expect([0, 1].includes(Math.abs(Math.round(value)))).toBe(true);
    const ups = Array.from({ length: 12 }, (_, f) => normals[f * 3 + 2]).filter(
      (z) => z > 0.99,
    );
    expect(ups).toHaveLength(2);
  });

  it("returns a zero normal for a zero-area face", () => {
    const n = computeFaceNormals(
      new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]),
      new Uint32Array([0, 1, 2]),
    );
    expect(Array.from(n)).toEqual([0, 0, 0]);
  });
});

describe("buildEdges", () => {
  it("finds 18 shared edges on a cube (12 sides + 6 face diagonals)", () => {
    const m = cube();
    const edges = buildEdges(m.indices, 8);
    expect(edges.count).toBe(18);
    for (let e = 0; e < edges.count; e++) {
      expect(edges.f1[e]).toBeGreaterThanOrEqual(0);
      expect(edges.faceCount[e]).toBe(2);
      expect(edges.a[e]).toBeLessThan(edges.b[e]);
    }
  });

  it("has E = 3F/2 on a closed sphere", () => {
    const m = uvSphere();
    const edges = buildEdges(m.indices, m.positions.length / 3);
    expect(edges.count).toBe((m.indices.length / 3) * 1.5);
  });

  it("marks open and non-manifold edges", () => {
    // Three triangles fanning around the edge 0-1.
    const indices = new Uint32Array([0, 1, 2, 1, 0, 3, 0, 1, 4]);
    const edges = buildEdges(indices, 5);
    const shared = Array.from({ length: edges.count }, (_, e) => e).find(
      (e) => edges.a[e] === 0 && edges.b[e] === 1,
    )!;
    expect(edges.faceCount[shared]).toBe(3);
    const open = Array.from(edges.f1).filter((f) => f === -1);
    expect(open).toHaveLength(6);
  });
});

describe("classifyFrontFaces", () => {
  it("treats faces seen exactly edge-on as back faces", () => {
    const front = classifyFrontFaces(new Float32Array([0, 0, 1, 0, 0, -1, 1, 0, 1e-17]));
    expect(Array.from(front)).toEqual([1, 0, 0]);
  });
});

describe("removeUnusedVertices", () => {
  it("compacts and renumbers", () => {
    const m = removeUnusedVertices({
      positions: new Float32Array([9, 9, 9, 0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint32Array([1, 2, 3]),
    });
    expect(Array.from(m.indices)).toEqual([0, 1, 2]);
    expect(m.positions.length).toBe(9);
  });
});
