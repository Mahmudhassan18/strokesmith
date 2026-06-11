import { describe, expect, it } from "vitest";
import { facesToPosition, MIN_FACES, positionToFaces, SLIDER_STEPS } from "./faceScale";

describe("face-count slider scale", () => {
  it("spans MIN_FACES to the model's face count", () => {
    expect(positionToFaces(0, 200_000)).toBe(MIN_FACES);
    expect(positionToFaces(SLIDER_STEPS, 200_000)).toBe(200_000);
  });

  it("is logarithmic: the midpoint is the geometric mean", () => {
    expect(positionToFaces(SLIDER_STEPS / 2, 100_000)).toBe(1000);
  });

  it("round-trips to within one slider step (under 1%)", () => {
    for (const faces of [10, 123, 5000, 99_999]) {
      const back = positionToFaces(facesToPosition(faces, 100_000), 100_000);
      expect(Math.abs(back - faces) / faces).toBeLessThan(0.01);
    }
  });

  it("clamps targets above the model's face count to the end of the slider", () => {
    expect(facesToPosition(1e9, 500)).toBe(SLIDER_STEPS);
  });

  it("handles tiny models", () => {
    expect(positionToFaces(0, 4)).toBe(4);
    expect(facesToPosition(4, 4)).toBe(SLIDER_STEPS);
  });
});
