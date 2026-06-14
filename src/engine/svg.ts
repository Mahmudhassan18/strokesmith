/**
 * Plotter-ready SVG: one group, open paths only, no fills, round caps, and the document
 * sized in real millimetres so 1 user unit = 1 mm on paper.
 */
import { isDrawable } from "./segment";
import { PAPER_SIZES, type PaperSize, type Segment } from "./types";

export interface SvgOptions {
  paper?: PaperSize;
  strokeColor?: string;
  /** Pen width in mm. */
  strokeWidth?: number;
  title?: string;
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** 2 decimals = 10 µm, far below what any pen plotter can resolve. */
function fmt(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function buildSvg(segments: Segment[], options: SvgOptions = {}): string {
  const paper = PAPER_SIZES[options.paper ?? "A4"];
  const color = escapeXml(options.strokeColor ?? "#000000");
  const width = fmt(Math.max(options.strokeWidth ?? 0.5, 0.01));
  const title = escapeXml(options.title ?? "strokesmith");

  const paths: string[] = [];
  for (const segment of segments) {
    // render() already drops these; kept so buildSvg is safe on any input.
    if (!isDrawable(segment)) continue;
    const [x1, y1, x2, y2] = segment;
    paths.push(`    <path d="M${fmt(x1)} ${fmt(y1)}L${fmt(x2)} ${fmt(y2)}"/>`);
  }

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${paper.width}mm" height="${paper.height}mm" viewBox="0 0 ${paper.width} ${paper.height}">`,
    `  <title>${title}</title>`,
    `  <g id="plotter-strokes" inkscape:groupmode="layer" inkscape:label="Plotter Strokes" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">`,
    ...paths,
    `  </g>`,
    `</svg>`,
    ``,
  ].join("\n");
}
