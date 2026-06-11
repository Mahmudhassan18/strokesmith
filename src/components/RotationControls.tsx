import type { Rotation } from "@/engine";
import { Slider } from "./controls";

/**
 * Listed in the order the engine applies them (see src/engine/transform.ts):
 * spin around the vertical axis, then tilt, then roll.
 */
const AXES = [
  { key: "y", label: "Spin (Y)" },
  { key: "x", label: "Tilt (X)" },
  { key: "z", label: "Roll (Z)" },
] as const;

interface RotationControlsProps {
  rotation: Rotation;
  onChange: (rotation: Rotation) => void;
}

export function RotationControls({ rotation, onChange }: RotationControlsProps) {
  return (
    <>
      {AXES.map(({ key, label }) => (
        <Slider
          key={key}
          label={label}
          unit="°"
          min={-180}
          max={180}
          value={rotation[key]}
          onChange={(v) => onChange({ ...rotation, [key]: v })}
        />
      ))}
    </>
  );
}
