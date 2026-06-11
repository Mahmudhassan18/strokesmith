import { useId } from "react";
import type { PaperSize } from "@/engine";
import { Segmented, Slider } from "./controls";

const PAPERS: readonly { value: PaperSize; label: string }[] = [
  { value: "A4", label: "A4" },
  { value: "A3", label: "A3" },
];

interface OutputControlsProps {
  paper: PaperSize;
  strokeColor: string;
  strokeWidth: number;
  onPaper: (paper: PaperSize) => void;
  onStrokeColor: (color: string) => void;
  onStrokeWidth: (width: number) => void;
}

export function OutputControls(props: OutputControlsProps) {
  const colorId = useId();
  return (
    <>
      <Segmented
        label="Paper size"
        options={PAPERS}
        value={props.paper}
        onChange={props.onPaper}
      />
      <Slider
        label="Pen width"
        unit=" mm"
        min={0.1}
        max={2}
        step={0.05}
        value={props.strokeWidth}
        onChange={props.onStrokeWidth}
      />
      <div className="flex items-center justify-between text-sm">
        <label htmlFor={colorId}>Pen colour</label>
        <input
          id={colorId}
          type="color"
          value={props.strokeColor}
          onChange={(e) => props.onStrokeColor(e.target.value)}
          className="h-7 w-12 cursor-pointer rounded border border-neutral-200 bg-white"
        />
      </div>
    </>
  );
}
