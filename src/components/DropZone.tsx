import { useRef, useState, type ReactNode } from "react";

interface DropZoneProps {
  onFile: (file: File) => void;
  children: ReactNode;
}

/** Accepts a dropped file anywhere over its area and highlights while dragging. */
export function DropZone({ onFile, children }: DropZoneProps) {
  const [active, setActive] = useState(false);
  // dragenter/dragleave fire for every child element; count them so the highlight
  // only turns off when the pointer really leaves the zone.
  const depth = useRef(0);

  return (
    <div
      className="relative flex min-h-0 flex-1"
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current++;
        setActive(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setActive(false);
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      {children}
      {active && (
        <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-xl border-2 border-dashed border-neutral-500 bg-white/70 text-sm font-medium text-neutral-700">
          Drop the STL file to load it
        </div>
      )}
    </div>
  );
}
