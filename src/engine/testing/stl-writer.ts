/** Write meshes back out as STL, so tests can round-trip the parser. */
import type { Mesh } from "../types";

function faceNormal(m: Mesh, f: number): [number, number, number] {
  const p = (v: number, k: number) => m.positions[m.indices[f * 3 + v] * 3 + k];
  const ux = p(1, 0) - p(0, 0),
    uy = p(1, 1) - p(0, 1),
    uz = p(1, 2) - p(0, 2);
  const vx = p(2, 0) - p(0, 0),
    vy = p(2, 1) - p(0, 1),
    vz = p(2, 2) - p(0, 2);
  const n: [number, number, number] = [
    uy * vz - uz * vy,
    uz * vx - ux * vz,
    ux * vy - uy * vx,
  ];
  const len = Math.hypot(...n) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

export function writeBinaryStl(m: Mesh, header = "strokesmith test"): Uint8Array {
  const faces = m.indices.length / 3;
  const out = new Uint8Array(84 + faces * 50);
  out.set(new TextEncoder().encode(header.slice(0, 80)));
  const dv = new DataView(out.buffer);
  dv.setUint32(80, faces, true);
  for (let f = 0; f < faces; f++) {
    const base = 84 + f * 50;
    faceNormal(m, f).forEach((n, k) => dv.setFloat32(base + k * 4, n, true));
    for (let v = 0; v < 3; v++)
      for (let k = 0; k < 3; k++)
        dv.setFloat32(
          base + 12 + v * 12 + k * 4,
          m.positions[m.indices[f * 3 + v] * 3 + k],
          true,
        );
  }
  return out;
}

export function writeAsciiStl(m: Mesh, name = "test"): string {
  const lines = [`solid ${name}`];
  for (let f = 0; f < m.indices.length / 3; f++) {
    lines.push(`  facet normal ${faceNormal(m, f).join(" ")}`, "    outer loop");
    for (let v = 0; v < 3; v++) {
      const i = m.indices[f * 3 + v] * 3;
      lines.push(
        `      vertex ${m.positions[i]} ${m.positions[i + 1]} ${m.positions[i + 2]}`,
      );
    }
    lines.push("    endloop", "  endfacet");
  }
  lines.push(`endsolid ${name}`);
  return lines.join("\n");
}
