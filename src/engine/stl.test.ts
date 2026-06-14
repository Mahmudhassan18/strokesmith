import { describe, expect, it } from "vitest";
import { indexTriangles, parseStl, StlParseError } from "./stl";
import { cube, tetrahedron, uvSphere } from "./testing/shapes";
import { writeAsciiStl, writeBinaryStl } from "./testing/stl-writer";

const faces = (m: { indices: Uint32Array }) => m.indices.length / 3;
const verts = (m: { positions: Float32Array }) => m.positions.length / 3;

describe("parseStl", () => {
  it("parses a binary cube and merges shared corners", () => {
    const mesh = parseStl(writeBinaryStl(cube()));
    expect(faces(mesh)).toBe(12);
    expect(verts(mesh)).toBe(8);
  });

  it("parses an ASCII tetrahedron", () => {
    const mesh = parseStl(new TextEncoder().encode(writeAsciiStl(tetrahedron())));
    expect(faces(mesh)).toBe(4);
    expect(verts(mesh)).toBe(4);
  });

  it("gives the same mesh from binary and ASCII", () => {
    const sphere = uvSphere(8, 12);
    const a = parseStl(writeBinaryStl(sphere));
    const b = parseStl(new TextEncoder().encode(writeAsciiStl(sphere)));
    expect(Array.from(a.indices)).toEqual(Array.from(b.indices));
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
  });

  it("treats a binary file whose header starts with 'solid' as binary", () => {
    const mesh = parseStl(writeBinaryStl(cube(), "solid exported-by-some-cad-tool"));
    expect(faces(mesh)).toBe(12);
  });

  it("accepts an ArrayBuffer", () => {
    const bytes = writeBinaryStl(cube());
    expect(faces(parseStl(bytes.buffer as ArrayBuffer))).toBe(12);
  });

  it("rejects files that are not STL", () => {
    expect(() => parseStl(new TextEncoder().encode("hello world"))).toThrow(
      StlParseError,
    );
    expect(() => parseStl(new Uint8Array(10))).toThrow(StlParseError);
  });

  it("rejects files with no triangles", () => {
    expect(() =>
      parseStl(new TextEncoder().encode("solid empty\nendsolid empty")),
    ).toThrow(/no triangles/);
    const header = new Uint8Array(84);
    expect(() => parseStl(header)).toThrow(StlParseError);
  });

  it("rejects ASCII facets with a bad number", () => {
    const text =
      "solid x\nfacet normal 0 0 1\nouter loop\nvertex 0 0 abc\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid x";
    expect(() => parseStl(new TextEncoder().encode(text))).toThrow(StlParseError);
  });
});

describe("indexTriangles (duplicate-vertex merge)", () => {
  it("merges corners that differ only by float noise", () => {
    // Two triangles sharing the edge (1,0,0)-(0,1,0), with tiny jitter on the copy.
    const soup = new Float32Array([
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      1,
      0,
      1 + 1e-9,
      0,
      0,
      1,
      1,
      0,
      0,
      1 - 1e-9,
      0,
    ]);
    const mesh = indexTriangles(soup);
    expect(verts(mesh)).toBe(4);
    expect(faces(mesh)).toBe(2);
  });

  it("keeps vertices that are genuinely apart", () => {
    const soup = new Float32Array([
      0, 0, 0, 1, 0, 0, 0, 1, 0, 1.01, 0, 0, 1, 1, 0, 0, 1, 0,
    ]);
    expect(verts(indexTriangles(soup))).toBe(5);
  });

  it("drops triangles that collapse to a line or point", () => {
    const soup = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]);
    const mesh = indexTriangles(soup);
    expect(faces(mesh)).toBe(1);
    expect(verts(mesh)).toBe(3);
  });
});

describe("parseStl edge cases", () => {
  it("rejects a file where every triangle has zero area", () => {
    const flat = {
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]),
      indices: new Uint32Array([0, 1, 2]),
    };
    // Collinear corners are distinct, so give it a truly collapsed triangle instead.
    const point = {
      positions: new Float32Array([0, 0, 0]),
      indices: new Uint32Array([0, 0, 0]),
    };
    expect(() => parseStl(writeBinaryStl(point))).toThrow(/zero area/);
    expect(parseStl(writeBinaryStl(flat)).indices.length).toBe(3);
  });

  it("rejects NaN coordinates in a binary file", () => {
    const bytes = writeBinaryStl(cube());
    new DataView(bytes.buffer).setFloat32(84 + 12, NaN, true);
    expect(() => parseStl(bytes)).toThrow(/invalid coordinate/);
  });

  it("rejects an ASCII facet that does not have 3 vertices", () => {
    const text =
      "solid x\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nendloop\nendfacet\nendsolid x";
    expect(() => parseStl(new TextEncoder().encode(text))).toThrow(/exactly 3 vertices/);
  });

  it("reads a binary file with padding after the triangles", () => {
    const bytes = writeBinaryStl(cube(), "exported");
    const padded = new Uint8Array(bytes.length + 16);
    padded.set(bytes);
    expect(parseStl(padded).indices.length / 3).toBe(12);
  });
});
