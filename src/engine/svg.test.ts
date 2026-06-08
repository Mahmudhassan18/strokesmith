import { describe, expect, it } from "vitest";
import { buildSvg } from "./svg";
import type { Segment } from "./types";

const segs: Segment[] = [
  [10, 10, 100, 10],
  [100, 10, 100, 200.123456],
  [50, 50, 50.001, 50.001], // too short to plot
];

/** Minimal well-formedness check: every tag closes in order, attributes are quoted. */
function assertWellFormed(xml: string) {
  const body = xml.replace(/^<\?xml[^?]*\?>\s*/, "");
  const stack: string[] = [];
  for (const m of body.matchAll(
    /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g,
  )) {
    const [, closing, name, , selfClosing] = m;
    if (selfClosing) continue;
    if (closing) expect(stack.pop()).toBe(name);
    else stack.push(name);
  }
  expect(stack).toEqual([]);
  // Nothing tag-like left that the pattern above didn't accept.
  expect(
    body.replace(/<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g, ""),
  ).not.toMatch(/[<>]/);
}

describe("buildSvg", () => {
  it("produces well-formed SVG", () => {
    assertWellFormed(buildSvg(segs, { title: `a <weird> & "title"` }));
  });

  it("has no fills anywhere", () => {
    const svg = buildSvg(segs);
    const fills = [...svg.matchAll(/fill="([^"]*)"/g)].map((m) => m[1]);
    expect(fills).toEqual(["none"]);
    expect(svg).not.toMatch(/<(rect|circle|polygon|ellipse)/);
    expect(svg).not.toMatch(/[Zz]"/); // no closed paths
  });

  it("uses one group of open paths with round caps", () => {
    const svg = buildSvg(segs);
    expect(svg.match(/<g /g)).toHaveLength(1);
    expect(svg).toContain('stroke-linecap="round"');
    expect(svg).toContain('stroke-linejoin="round"');
    expect(svg.match(/<path d="M[^"]*L[^"]*"\/>/g)).toHaveLength(2);
  });

  it("is sized in real millimetres, A4 by default", () => {
    expect(buildSvg(segs)).toContain(
      'width="210mm" height="297mm" viewBox="0 0 210 297"',
    );
    expect(buildSvg(segs, { paper: "A3" })).toContain(
      'width="297mm" height="420mm" viewBox="0 0 297 420"',
    );
  });

  it("applies stroke colour and width, rounding coordinates to 0.01 mm", () => {
    const svg = buildSvg(segs, { strokeColor: "#ff0000", strokeWidth: 0.3 });
    expect(svg).toContain('stroke="#ff0000"');
    expect(svg).toContain('stroke-width="0.3"');
    expect(svg).toContain("L100 200.12");
  });

  it("escapes the title and stroke colour", () => {
    const svg = buildSvg(segs, { title: "<x>", strokeColor: '"><script>' });
    expect(svg).not.toContain("<x>");
    expect(svg).not.toContain("<script>");
  });
});
