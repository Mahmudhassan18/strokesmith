import { describe, expect, it } from "vitest";
import { render } from "../render";
import { cube, uvSphere } from "../testing/shapes";
import { FRONT, ISOMETRIC, length, r2, settings } from "../testing/helpers";

describe("wireframe", () => {
  it("draws the 9 visible cube edges plus 3 face diagonals from a corner", () => {
    expect(render(cube(), settings({ kind: "wireframe" }))).toHaveLength(12);
  });

  it("hides back faces: a cube from the front shows a square and its diagonal", () => {
    expect(render(cube(), settings({ kind: "wireframe" }, FRONT))).toHaveLength(5);
  });
});

describe("outline", () => {
  it("is a square for a cube seen straight from the front", () => {
    const segs = render(cube(), settings({ kind: "outline" }, FRONT));
    expect(segs).toHaveLength(4);
    for (const s of segs) {
      const horizontal = r2(s[1]) === r2(s[3]),
        vertical = r2(s[0]) === r2(s[2]);
      expect(horizontal || vertical).toBe(true);
    }
    const lengths = new Set(segs.map((s) => r2(length(s))));
    expect(lengths.size).toBe(1);
  });

  it("is a hexagon for a cube seen corner-on", () => {
    const segs = render(cube(), settings({ kind: "outline" }));
    expect(segs).toHaveLength(6);
    // The 6 silhouette edges form one closed loop: every endpoint is used exactly twice.
    const ends = new Map<string, number>();
    for (const s of segs)
      for (const key of [`${r2(s[0])},${r2(s[1])}`, `${r2(s[2])},${r2(s[3])}`])
        ends.set(key, (ends.get(key) ?? 0) + 1);
    expect(ends.size).toBe(6);
    for (const n of ends.values()) expect(n).toBe(2);
  });

  it("follows the rim of a sphere", () => {
    const segs = render(
      uvSphere(),
      settings({ kind: "outline" }, { x: 20, y: 30, z: 0 }),
    );
    expect(segs.length).toBeGreaterThan(20);
  });
});

describe("blueprint", () => {
  it("draws the 9 visible cube edges and skips the flat face diagonals", () => {
    expect(
      render(cube(), settings({ kind: "blueprint", angleThreshold: 30 })),
    ).toHaveLength(9);
  });

  it("draws only the silhouette when the threshold is above every crease", () => {
    const segs = render(cube(), settings({ kind: "blueprint", angleThreshold: 120 }));
    expect(segs).toHaveLength(6);
  });

  it("gets more lines on a sphere as the threshold drops", () => {
    const at = (angle: number) =>
      render(uvSphere(), settings({ kind: "blueprint", angleThreshold: angle })).length;
    expect(at(5)).toBeGreaterThan(at(40));
  });
});

describe("slices", () => {
  it("cuts the visible face of a cube once per slice", () => {
    const count = 7;
    const segs = render(cube(), settings({ kind: "slices", count }, FRONT));
    // The front face is two triangles, and every horizontal cut crosses both.
    expect(segs).toHaveLength(count * 2);
    const levels = new Set(segs.map((s) => r2(s[1])));
    expect(levels.size).toBe(count);
    for (const s of segs) expect(r2(s[1])).toBe(r2(s[3]));
  });

  it("follows the model's up axis, so a turntable spin keeps contours horizontal", () => {
    const count = 10;
    const segs = render(
      uvSphere(),
      settings({ kind: "slices", count }, { x: 0, y: 63, z: 0 }),
    );
    for (const s of segs) expect(r2(s[1])).toBe(r2(s[3]));
    expect(new Set(segs.map((s) => r2(s[1]))).size).toBe(count);
  });

  it("tilts with the model", () => {
    const segs = render(
      uvSphere(),
      settings({ kind: "slices", count: 10 }, { x: 0, y: 0, z: 30 }),
    );
    const tilted = segs.filter((s) => Math.abs(s[1] - s[3]) > 0.01);
    expect(tilted.length).toBe(segs.length);
  });
});

describe("hatch", () => {
  it("adds hatch lines on top of the silhouette", () => {
    const outline = render(uvSphere(), settings({ kind: "outline" })).length;
    const hatched = render(
      uvSphere(),
      settings({ kind: "hatch", angle: 45, spacing: 2 }),
    ).length;
    expect(hatched).toBeGreaterThan(outline);
  });

  it("draws fewer lines with wider spacing", () => {
    const at = (spacing: number) =>
      render(uvSphere(), settings({ kind: "hatch", angle: 30, spacing })).length;
    expect(at(1)).toBeGreaterThan(at(4));
  });

  it("runs lines at the requested angle", () => {
    const outlineCount = render(cube(), settings({ kind: "outline" })).length;
    const segs = render(cube(), settings({ kind: "hatch", angle: 0, spacing: 3 })).slice(
      0,
      -outlineCount,
    );
    expect(segs.length).toBeGreaterThan(0);
    for (const s of segs) expect(r2(s[1])).toBe(r2(s[3]));
  });
});

describe("all modes", () => {
  it("keep every point inside the paper margins", () => {
    for (const mode of [
      { kind: "wireframe" },
      { kind: "outline" },
      { kind: "blueprint", angleThreshold: 20 },
      { kind: "slices", count: 15 },
      { kind: "hatch", angle: 45, spacing: 1.5 },
    ] as const) {
      for (const s of render(uvSphere(), settings(mode, ISOMETRIC))) {
        for (const x of [s[0], s[2]]) expect(x).toBeGreaterThanOrEqual(15 - 1e-3);
        for (const x of [s[0], s[2]]) expect(x).toBeLessThanOrEqual(195 + 1e-3);
        for (const y of [s[1], s[3]]) expect(y).toBeGreaterThanOrEqual(15 - 1e-3);
        for (const y of [s[1], s[3]]) expect(y).toBeLessThanOrEqual(282 + 1e-3);
      }
    }
  });
});

describe("open and non-manifold meshes", () => {
  // A single square facing the camera in the default front view (model -Y faces it).
  const square = {
    positions: new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  };

  it("outlines the open border of a front-facing sheet", () => {
    expect(render(square, settings({ kind: "outline" }, FRONT))).toHaveLength(4);
  });

  it("always draws non-manifold edges in blueprint", () => {
    // Three front-facing triangles share the edge 0-1 (a "fin" mesh).
    const fins = {
      positions: new Float32Array([
        0, 0, 0, 0, 0, 1, -1, -0.1, 0.5, 1, -0.1, 0.5, 0.5, -1, 0.5,
      ]),
      indices: new Uint32Array([0, 1, 2, 1, 0, 3, 0, 1, 4]),
    };
    const segs = render(
      fins,
      settings({ kind: "blueprint", angleThreshold: 179 }, FRONT),
    );
    const vertical = segs.filter((s) => r2(s[0]) === r2(s[2]));
    expect(vertical.length).toBeGreaterThanOrEqual(1);
  });
});
