import type { ModeSettings, RenderSettings, Rotation, Segment } from "../types";

/** Rotation that looks at a cube corner-on, so the top and two sides are visible. */
export const ISOMETRIC: Rotation = {
  x: (Math.atan(1 / Math.SQRT2) * 180) / Math.PI,
  y: 45,
  z: 0,
};
export const FRONT: Rotation = { x: 0, y: 0, z: 0 };

export function settings(
  mode: ModeSettings,
  rotation: Rotation = ISOMETRIC,
): RenderSettings {
  return { targetFaces: 1_000_000, rotation, mode, paper: "A4" };
}

/** Round to 0.01 mm so float noise doesn't split equal values. */
export const r2 = (n: number) => Math.round(n * 100) / 100;

export function length(s: Segment): number {
  return Math.hypot(s[2] - s[0], s[3] - s[1]);
}
