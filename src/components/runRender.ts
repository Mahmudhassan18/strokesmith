import { prepareMesh, render, type Mesh, type Segment } from "@/engine";
import { modeSettings, type Settings } from "./defaults";

export interface RenderOutput {
  segments: Segment[];
  /** Faces after decimation. */
  faces: number;
  /** Wall-clock time of the render call, for the stats readout. */
  ms: number;
}

/** Calls the engine once and times it. The preview and the export share the result. */
export function runRender(mesh: Mesh, settings: Settings): RenderOutput {
  const start = performance.now();
  const segments = render(mesh, {
    targetFaces: settings.targetFaces,
    rotation: settings.rotation,
    mode: modeSettings(settings),
    paper: settings.paper,
  });
  const ms = performance.now() - start;
  // Cached by render() above, so this costs nothing.
  const faces = prepareMesh(mesh, settings.targetFaces).faceCount;
  return { segments, faces, ms };
}
