import { describe, expect, it } from "vitest";
import {
  normalizePositions,
  projectToPaper,
  rotatePositions,
  rotationMatrix,
  rotX,
  rotY,
  rotZ,
} from "./transform";

const apply = (m: Float64Array, v: number[]) =>
  Array.from(rotatePositions(new Float32Array(v), m));

describe("rotationMatrix", () => {
  it("stands the model up: model +Z points up on screen, model -Y faces the camera", () => {
    const r = rotationMatrix({ x: 0, y: 0, z: 0 });
    apply(r, [0, 0, 1]).forEach((v, i) => expect(v).toBeCloseTo([0, 1, 0][i]));
    apply(r, [0, -1, 0]).forEach((v, i) => expect(v).toBeCloseTo([0, 0, 1][i]));
  });

  it("applies y, then x, then z (R = Rz · Rx · Ry · B)", () => {
    const rotation = { x: 25, y: 40, z: -15 };
    const p = [0.3, -0.7, 0.5];
    let step = apply(rotX(-90), p);
    step = apply(rotY(rotation.y), step);
    step = apply(rotX(rotation.x), step);
    step = apply(rotZ(rotation.z), step);
    apply(rotationMatrix(rotation), p).forEach((v, i) =>
      expect(v).toBeCloseTo(step[i], 5),
    );
  });

  it("y spins around the model's up axis (heights are unchanged)", () => {
    const p = [0.3, -0.7, 0.5];
    const before = apply(rotationMatrix({ x: 0, y: 0, z: 0 }), p)[1];
    const after = apply(rotationMatrix({ x: 0, y: 73, z: 0 }), p)[1];
    expect(after).toBeCloseTo(before, 5);
  });

  it("is orthonormal", () => {
    const r = rotationMatrix({ x: 12, y: 34, z: 56 });
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const dot =
          r[i * 3] * r[j * 3] + r[i * 3 + 1] * r[j * 3 + 1] + r[i * 3 + 2] * r[j * 3 + 2];
        expect(dot).toBeCloseTo(i === j ? 1 : 0, 10);
      }
  });
});

describe("normalizePositions", () => {
  it("centres the bounding box and scales the longest half-side to 1", () => {
    const out = normalizePositions(new Float32Array([10, 20, 30, 14, 21, 31]));
    expect(Array.from(out)).toEqual([-1, -0.25, -0.25, 1, 0.25, 0.25]);
  });
});

describe("projectToPaper", () => {
  it("fits the drawing inside the margins, centred, with y flipped", () => {
    const view = new Float32Array([-1, -2, 0, 1, 2, 5]); // 2 wide, 4 tall
    const pts = projectToPaper(view, 210, 297, 15);
    // Height limits: 267 mm / 4 units = 66.75 mm per unit.
    expect(pts[0]).toBeCloseTo(105 - 66.75);
    expect(pts[1]).toBeCloseTo(148.5 + 133.5); // y = -2 is at the bottom of the page
    expect(pts[2]).toBeCloseTo(105 + 66.75);
    expect(pts[3]).toBeCloseTo(15);
  });

  it("handles a single point without dividing by zero", () => {
    const pts = projectToPaper(new Float32Array([3, 3, 3]), 210, 297, 15);
    expect(Array.from(pts)).toEqual([105, 148.5]);
  });
});
