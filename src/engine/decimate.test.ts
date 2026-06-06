import { describe, expect, it } from "vitest";
import { decimate } from "./decimate";
import { buildEdges } from "./mesh";
import { cube, uvSphere } from "./testing/shapes";

const faces = (m: { indices: Uint32Array }) => m.indices.length / 3;

describe("decimate", () => {
  it("returns the same mesh when already under the target", () => {
    const m = cube();
    expect(decimate(m, 100)).toBe(m);
  });

  it("gets close to the target without going over", () => {
    const sphere = uvSphere(32, 64); // 3968 faces
    for (const target of [2000, 500, 100]) {
      const out = decimate(sphere, target);
      expect(faces(out)).toBeLessThanOrEqual(target);
      expect(faces(out)).toBeGreaterThan(target * 0.25);
    }
  });

  it("goes down to about 10 faces, but never to an empty mesh", () => {
    // The coarsest non-empty grid (2x2x2) leaves 12 faces of the sphere.
    for (const target of [1, 10]) {
      const n = faces(decimate(uvSphere(32, 64), target));
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThanOrEqual(16);
    }
  });

  it("is deterministic", () => {
    const sphere = uvSphere(24, 48);
    const a = decimate(sphere, 300),
      b = decimate(sphere, 300);
    expect(Array.from(a.indices)).toEqual(Array.from(b.indices));
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
  });

  it("leaves no degenerate faces, duplicate faces or unused vertices", () => {
    const out = decimate(uvSphere(32, 64), 400);
    const seen = new Set<string>();
    const used = new Set<number>();
    for (let f = 0; f < faces(out); f++) {
      const tri = [out.indices[f * 3], out.indices[f * 3 + 1], out.indices[f * 3 + 2]];
      expect(new Set(tri).size).toBe(3);
      const key = [...tri].sort((x, y) => x - y).join(",");
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      tri.forEach((v) => used.add(v));
    }
    expect(used.size).toBe(out.positions.length / 3);
    expect(buildEdges(out.indices, used.size).count).toBeGreaterThan(0);
  });
});
