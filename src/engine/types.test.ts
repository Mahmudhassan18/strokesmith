import { describe, expect, it } from "vitest";
import type { Mesh } from "./types";

describe("engine types", () => {
  it("describes a mesh with typed arrays", () => {
    const mesh: Mesh = {
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint32Array([0, 1, 2]),
    };
    expect(mesh.indices.length / 3).toBe(1);
  });
});
