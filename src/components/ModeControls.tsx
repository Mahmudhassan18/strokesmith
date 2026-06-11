import type { ModeKind } from "@/engine";
import { Segmented, Slider } from "./controls";
import type { ModeParams } from "./defaults";

const MODES: readonly { value: ModeKind; label: string }[] = [
  { value: "blueprint", label: "Blueprint" },
  { value: "wireframe", label: "Wireframe" },
  { value: "outline", label: "Outline" },
  { value: "slices", label: "Slices" },
  { value: "hatch", label: "Hatch" },
];

interface ModeControlsProps {
  mode: ModeKind;
  params: ModeParams;
  onMode: (mode: ModeKind) => void;
  onParams: (params: ModeParams) => void;
}

export function ModeControls({ mode, params, onMode, onParams }: ModeControlsProps) {
  return (
    <>
      <Segmented
        label="Drawing mode"
        options={MODES}
        value={mode}
        onChange={onMode}
        columns={3}
      />
      {mode === "blueprint" && (
        <Slider
          label="Crease angle"
          unit="°"
          min={1}
          max={90}
          value={params.blueprint.angleThreshold}
          onChange={(angleThreshold) =>
            onParams({ ...params, blueprint: { angleThreshold } })
          }
        />
      )}
      {mode === "slices" && (
        <Slider
          label="Slices"
          min={2}
          max={120}
          value={params.slices.count}
          onChange={(count) => onParams({ ...params, slices: { count } })}
        />
      )}
      {mode === "hatch" && (
        <>
          <Slider
            label="Hatch angle"
            unit="°"
            min={0}
            max={180}
            value={params.hatch.angle}
            onChange={(angle) =>
              onParams({ ...params, hatch: { ...params.hatch, angle } })
            }
          />
          <Slider
            label="Line spacing"
            unit=" mm"
            min={0.3}
            max={6}
            step={0.1}
            value={params.hatch.spacing}
            onChange={(spacing) =>
              onParams({ ...params, hatch: { ...params.hatch, spacing } })
            }
          />
        </>
      )}
    </>
  );
}
