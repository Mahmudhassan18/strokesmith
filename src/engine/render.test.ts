import { describe, expect, it } from "vitest";
import { prepareMesh, render } from "./render";
import { buildSvg } from "./svg";
import { settings } from "./testing/helpers";
import { cube, uvSphere } from "./testing/shapes";

describe("render", () => {
  it("is deterministic", () => {
    const mesh = uvSphere(24, 48);
    const s = {
      ...settings({ kind: "blueprint", angleThreshold: 15 } as const),
      targetFaces: 400,
    };
    expect(render(mesh, s)).toEqual(render(mesh, s));
    expect(render(uvSphere(24, 48), s)).toEqual(render(mesh, s));
  });

  it("decimates to the target face count", () => {
    const mesh = uvSphere(32, 64);
    expect(prepareMesh(mesh, 300).faceCount).toBeLessThanOrEqual(300);
    expect(prepareMesh(mesh, 1e9).faceCount).toBe(mesh.indices.length / 3);
  });

  it("reuses the prepared mesh while the target stays the same", () => {
    const mesh = uvSphere();
    expect(prepareMesh(mesh, 200)).toBe(prepareMesh(mesh, 200));
    expect(prepareMesh(mesh, 300)).not.toBe(prepareMesh(mesh, 200));
  });

  it("scales to the paper size", () => {
    const a4 = render(cube(), settings({ kind: "outline" }));
    const a3 = render(cube(), { ...settings({ kind: "outline" }), paper: "A3" });
    const width = (segs: number[][]) =>
      Math.max(...segs.flatMap((s) => [s[0], s[2]])) -
      Math.min(...segs.flatMap((s) => [s[0], s[2]]));
    expect(width(a3)).toBeGreaterThan(width(a4));
  });

  it("feeds the same segments to the SVG that the preview draws", () => {
    const segs = render(cube(), settings({ kind: "wireframe" }));
    const svg = buildSvg(segs);
    expect(svg.match(/<path /g)).toHaveLength(segs.length);
  });
});
