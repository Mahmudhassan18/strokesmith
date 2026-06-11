/**
 * Log-scale mapping for the face-count slider. A linear slider over 10…200 000 faces
 * would cram everything useful into its first pixel.
 */
export const MIN_FACES = 10;
export const SLIDER_STEPS = 1000;

/** Slider position (0…SLIDER_STEPS) -> face count (MIN_FACES…max). */
export function positionToFaces(position: number, max: number): number {
  if (max <= MIN_FACES) return max;
  const t = Math.min(Math.max(position / SLIDER_STEPS, 0), 1);
  return Math.round(MIN_FACES * Math.pow(max / MIN_FACES, t));
}

/** Face count -> slider position. */
export function facesToPosition(faces: number, max: number): number {
  if (max <= MIN_FACES) return SLIDER_STEPS;
  const clamped = Math.min(Math.max(faces, MIN_FACES), max);
  return Math.round(
    (Math.log(clamped / MIN_FACES) / Math.log(max / MIN_FACES)) * SLIDER_STEPS,
  );
}
