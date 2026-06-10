import { useRef } from "react";

export const SAMPLES = [
  { file: "gear.stl", label: "Gear" },
  { file: "torus.stl", label: "Torus" },
  { file: "vase.stl", label: "Vase" },
] as const;

interface FileLoaderProps {
  loading: boolean;
  onFile: (file: File) => void;
  onSample: (file: string) => void;
}

export function FileLoader({ loading, onFile, onSample }: FileLoaderProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept=".stl,model/stl,application/sla"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = ""; // allow picking the same file again
        }}
      />
      <button
        type="button"
        disabled={loading}
        onClick={() => input.current?.click()}
        className="rounded-lg bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
      >
        {loading ? "Loading…" : "Open STL file…"}
      </button>
      <p className="text-xs text-neutral-500">
        or drop a file on the preview, or try a sample:
      </p>
      <div className="grid grid-cols-3 gap-1">
        {SAMPLES.map((s) => (
          <button
            key={s.file}
            type="button"
            disabled={loading}
            onClick={() => onSample(s.file)}
            className="rounded-md border border-neutral-200 px-2 py-1 text-sm hover:bg-neutral-50 disabled:opacity-50"
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
