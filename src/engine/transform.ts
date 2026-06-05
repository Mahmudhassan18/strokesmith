/**
 * Centering, the ONE rotation convention, and orthographic projection onto paper.
 *
 * View space: x right, y up, the camera sits on +z looking toward -z (orthographic).
 *
 * STL files are Z-up (3D-printing convention), so the model is first stood upright:
 *   B = Rx(-90°) maps model +Z to view +Y, and model -Y faces the camera (CAD "front").
 * Then the user rotation is applied in this order:
 *   1. y — spin around the vertical axis (turntable)
 *   2. x — tilt; positive brings the top toward the viewer
 *   3. z — roll in the picture plane
 * Full matrix: R = Rz(z) · Rx(x) · Ry(y) · B.
 * (Three.js equivalent: Euler order "ZXY" on a parent of an object already rotated by B.)
 */
import type { Rotation } from "./types";

/** Row-major 3x3 matrix. */
export type Mat3 = Float64Array;

const DEG = Math.PI / 180;

function multiply(a: Mat3, b: Mat3): Mat3 {
  const out = new Float64Array(9);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      out[r * 3 + c] =
        a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return out;
}

export function rotX(deg: number): Mat3 {
  const c = Math.cos(deg * DEG),
    s = Math.sin(deg * DEG);
  return new Float64Array([1, 0, 0, 0, c, -s, 0, s, c]);
}

export function rotY(deg: number): Mat3 {
  const c = Math.cos(deg * DEG),
    s = Math.sin(deg * DEG);
  return new Float64Array([c, 0, s, 0, 1, 0, -s, 0, c]);
}

export function rotZ(deg: number): Mat3 {
  const c = Math.cos(deg * DEG),
    s = Math.sin(deg * DEG);
  return new Float64Array([c, -s, 0, s, c, 0, 0, 0, 1]);
}

/** Model space -> view space. See the header comment for the order. */
export function rotationMatrix(r: Rotation): Mat3 {
  return multiply(rotZ(r.z), multiply(rotX(r.x), multiply(rotY(r.y), rotX(-90))));
}

/** Move the bounding-box centre to the origin and scale so the longest half-side is 1. */
export function normalizePositions(positions: Float32Array): Float32Array {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  const center = [0, 1, 2].map((k) => (min[k] + max[k]) / 2);
  const half = Math.max(...[0, 1, 2].map((k) => (max[k] - min[k]) / 2));
  const scale = half > 0 ? 1 / half : 1;
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3)
    for (let k = 0; k < 3; k++) out[i + k] = (positions[i + k] - center[k]) * scale;
  return out;
}

export function rotatePositions(positions: Float32Array, r: Mat3): Float32Array {
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1],
      z = positions[i + 2];
    out[i] = r[0] * x + r[1] * y + r[2] * z;
    out[i + 1] = r[3] * x + r[4] * y + r[5] * z;
    out[i + 2] = r[6] * x + r[7] * y + r[8] * z;
  }
  return out;
}

/**
 * Orthographic projection onto paper: drop view z, flip y (paper y grows downward), then
 * scale and centre so the projected model fills the area inside the margin.
 * Returns xy in millimetres per vertex.
 */
export function projectToPaper(
  viewPositions: Float32Array,
  paperWidth: number,
  paperHeight: number,
  margin: number,
): Float32Array {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (let i = 0; i < viewPositions.length; i += 3) {
    const x = viewPositions[i],
      y = -viewPositions[i + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const w = maxX - minX,
    h = maxY - minY;
  const availW = Math.max(paperWidth - 2 * margin, 1),
    availH = Math.max(paperHeight - 2 * margin, 1);
  const scale =
    w > 0 || h > 0
      ? Math.min(w > 0 ? availW / w : Infinity, h > 0 ? availH / h : Infinity)
      : 1;
  const offX = paperWidth / 2 - ((minX + maxX) / 2) * scale;
  const offY = paperHeight / 2 - ((minY + maxY) / 2) * scale;
  const points = new Float32Array((viewPositions.length / 3) * 2);
  for (let v = 0; v < points.length / 2; v++) {
    points[v * 2] = offX + viewPositions[v * 3] * scale;
    points[v * 2 + 1] = offY - viewPositions[v * 3 + 1] * scale;
  }
  return points;
}
