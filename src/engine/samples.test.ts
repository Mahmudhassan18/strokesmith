import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildEdges } from "./mesh";
import { render } from "./render";
import { buildSvg } from "./svg";
import { parseStl } from "./stl";
import { settings } from "./testing/helpers";
import type { Mesh } from "./types";

const load = (name: string) =>
  parseStl(readFileSync(new URL(`../../public/samples/${name}`, import.meta.url)));

/** Signed volume is positive only if the faces are wound outward. */
function signedVolume(m: Mesh): number {
  let v = 0;
  for (let f = 0; f < m.indices.length; f += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.indices[f + k] * 3);
    const p = m.positions;
    v +=
      p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) -
      p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) +
      p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

describe.each(["gear.stl", "torus.stl", "vase.stl"])("sample %s", (name) => {
  const mesh = load(name);

  it("is closed and wound outward", () => {
    const edges = buildEdges(mesh.indices, mesh.positions.length / 3);
    expect(Array.from(edges.faceCount).every((n) => n === 2)).toBe(true);
    expect(signedVolume(mesh)).toBeGreaterThan(0);
  });

  it("renders in every mode", () => {
    for (const mode of [
      { kind: "wireframe" },
      { kind: "outline" },
      { kind: "blueprint", angleThreshold: 30 },
      { kind: "slices", count: 20 },
      { kind: "hatch", angle: 45, spacing: 1.5 },
    ] as const)
      expect(render(mesh, settings(mode, { x: 25, y: 30, z: 0 })).length).toBeGreaterThan(
        10,
      );
  });

  it("exports exactly the segments it previews (no dots the SVG would drop)", () => {
    for (const mode of [
      { kind: "wireframe" },
      { kind: "outline" },
      { kind: "blueprint", angleThreshold: 30 },
      { kind: "slices", count: 30 },
      { kind: "hatch", angle: 45, spacing: 1.2 },
    ] as const) {
      const segs = render(mesh, settings(mode, { x: 25, y: 30, z: 0 }));
      expect(buildSvg(segs).match(/<path /g)?.length ?? 0).toBe(segs.length);
    }
  });
});
