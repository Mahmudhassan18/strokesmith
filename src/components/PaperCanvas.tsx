import { useEffect, useRef, useState } from "react";
import { PAPER_SIZES, type PaperSize, type Segment } from "@/engine";

interface PaperCanvasProps {
  segments: Segment[];
  paper: PaperSize;
  strokeColor: string;
  /** Pen width in mm, drawn to scale. */
  strokeWidth: number;
}

/** Gap around the sheet inside the viewport, in CSS pixels. */
const PADDING = 32;

/**
 * Draws the exact segments that go into the SVG, in the same millimetre coordinates,
 * just scaled to the screen. Canvas instead of inline SVG because a dense wireframe can
 * have 100k+ segments, which would be 100k+ DOM nodes as SVG.
 */
export function PaperCanvas({
  segments,
  paper,
  strokeColor,
  strokeWidth,
}: PaperCanvasProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const sheet = PAPER_SIZES[paper];
  // Pixels per millimetre so the whole sheet fits the viewport.
  const scale = Math.max(
    0,
    Math.min(
      (size.width - 2 * PADDING) / sheet.width,
      (size.height - 2 * PADDING) / sheet.height,
    ),
  );
  const cssWidth = Math.floor(sheet.width * scale);
  const cssHeight = Math.floor(sheet.height * scale);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || scale <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.round(cssWidth * dpr);
    el.height = Math.round(cssHeight * dpr);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.strokeStyle = strokeColor;
    // Never thinner than one device pixel, or fine pens would vanish on screen.
    ctx.lineWidth = Math.max(strokeWidth, 1 / (dpr * scale));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  }, [segments, sheet, scale, cssWidth, cssHeight, strokeColor, strokeWidth]);

  return (
    <div ref={box} className="absolute inset-0 flex items-center justify-center">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Preview on ${paper} paper, ${segments.length} lines`}
        style={{ width: cssWidth, height: cssHeight }}
        className="bg-white shadow-lg ring-1 ring-black/5"
      />
    </div>
  );
}
