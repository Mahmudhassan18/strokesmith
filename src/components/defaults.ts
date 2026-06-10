import type { ModeKind, ModeSettings, PaperSize, Rotation } from "@/engine";

/** Each mode keeps its own parameters, so switching modes doesn't reset them. */
export interface ModeParams {
  blueprint: { angleThreshold: number };
  slices: { count: number };
  hatch: { angle: number; spacing: number };
}

export interface Settings {
  mode: ModeKind;
  params: ModeParams;
  rotation: Rotation;
  targetFaces: number;
  paper: PaperSize;
  strokeColor: string;
  strokeWidth: number;
}

export const DEFAULT_SETTINGS: Settings = {
  mode: "blueprint",
  params: {
    blueprint: { angleThreshold: 30 },
    slices: { count: 30 },
    hatch: { angle: 45, spacing: 1.2 },
  },
  rotation: { x: 25, y: 30, z: 0 },
  targetFaces: 20_000,
  paper: "A4",
  strokeColor: "#111111",
  strokeWidth: 0.4,
};

export function modeSettings(s: Settings): ModeSettings {
  switch (s.mode) {
    case "blueprint":
      return { kind: "blueprint", ...s.params.blueprint };
    case "slices":
      return { kind: "slices", ...s.params.slices };
    case "hatch":
      return { kind: "hatch", ...s.params.hatch };
    default:
      return { kind: s.mode };
  }
}
