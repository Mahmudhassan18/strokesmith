// Generates the sample STLs in public/samples/. Run: node scripts/generate-samples.mjs
// Standalone on purpose (no engine imports) so the samples are independent test inputs.
// All shapes are Z-up and wound counter-clockwise seen from outside.
import { mkdirSync, writeFileSync } from "node:fs";

const OUT = new URL("../public/samples/", import.meta.url);
const TAU = Math.PI * 2;

/** Tiny mesh builder: add vertices, then triangles by index. */
function builder() {
  const v = [];
  const t = [];
  return {
    vertex(x, y, z) {
      v.push([x, y, z]);
      return v.length - 1;
    },
    tri(a, b, c) {
      t.push([a, b, c]);
    },
    quad(a, b, c, d) {
      t.push([a, b, c], [a, c, d]);
    },
    triangles: () => t.map((f) => f.map((i) => v[i])),
  };
}

function normal([a, b, c]) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [
    u[1] * w[2] - u[2] * w[1],
    u[2] * w[0] - u[0] * w[2],
    u[0] * w[1] - u[1] * w[0],
  ];
  const len = Math.hypot(...n) || 1;
  return n.map((x) => x / len);
}

function binaryStl(tris, header) {
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.write(header.slice(0, 80), 0, "ascii");
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((tri, i) => {
    const values = [...normal(tri), ...tri.flat()];
    values.forEach((x, k) => buf.writeFloatLE(x, 84 + i * 50 + k * 4));
  });
  return buf;
}

function asciiStl(tris, name) {
  const f = (x) => Number(x.toFixed(5));
  const lines = [`solid ${name}`];
  for (const tri of tris) {
    lines.push(`  facet normal ${normal(tri).map(f).join(" ")}`, "    outer loop");
    for (const p of tri) lines.push(`      vertex ${p.map(f).join(" ")}`);
    lines.push("    endloop", "  endfacet");
  }
  lines.push(`endsolid ${name}`, "");
  return lines.join("\n");
}

/** Spur gear with a round bore: a good blueprint subject (sharp creases everywhere). */
function gear(teeth = 14, outer = 30, root = 25, bore = 8, thickness = 8) {
  const b = builder();
  const angles = [];
  const radii = [];
  for (let i = 0; i < teeth; i++) {
    const a = (TAU * i) / teeth,
      step = TAU / teeth;
    angles.push(a, a + step * 0.15, a + step * 0.4, a + step * 0.55);
    radii.push(root, outer, outer, root);
  }
  const n = angles.length,
    h = thickness / 2;
  const ring = (r, z) =>
    angles.map((a, i) =>
      b.vertex((r ?? radii[i]) * Math.cos(a), (r ?? radii[i]) * Math.sin(a), z),
    );
  const pTop = ring(null, h),
    pBot = ring(null, -h),
    qTop = ring(bore, h),
    qBot = ring(bore, -h);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    b.quad(qTop[i], pTop[i], pTop[j], qTop[j]); // top cap
    b.quad(qBot[j], pBot[j], pBot[i], qBot[i]); // bottom cap
    b.quad(pBot[i], pBot[j], pTop[j], pTop[i]); // outer wall
    b.quad(qBot[j], qBot[i], qTop[i], qTop[j]); // bore wall faces inward
  }
  return b.triangles();
}

/** Torus lying flat: smooth curvature, good for hatch and slices. */
function torus(major = 30, minor = 11, around = 64, tube = 28) {
  const b = builder();
  const idx = [];
  for (let u = 0; u < around; u++) {
    const ring = [];
    for (let v = 0; v < tube; v++) {
      const a = (TAU * u) / around,
        c = (TAU * v) / tube;
      const r = major + minor * Math.cos(c);
      ring.push(b.vertex(r * Math.cos(a), r * Math.sin(a), minor * Math.sin(c)));
    }
    idx.push(ring);
  }
  for (let u = 0; u < around; u++)
    for (let v = 0; v < tube; v++) {
      const u1 = (u + 1) % around,
        v1 = (v + 1) % tube;
      b.quad(idx[u][v], idx[u1][v], idx[u1][v1], idx[u][v1]);
    }
  return b.triangles();
}

/** Solid vase from a revolved profile: shows off contour slices. */
function vase(around = 56, rows = 40, height = 80) {
  const profile = (t) =>
    14 + 9 * Math.sin(Math.PI * t * 1.35) - 6 * t + 3 * Math.cos(TAU * t * 2);
  const b = builder();
  const grid = [];
  for (let k = 0; k <= rows; k++) {
    const t = k / rows,
      r = profile(t),
      z = t * height;
    grid.push(
      Array.from({ length: around }, (_, i) =>
        b.vertex(r * Math.cos((TAU * i) / around), r * Math.sin((TAU * i) / around), z),
      ),
    );
  }
  for (let k = 0; k < rows; k++)
    for (let i = 0; i < around; i++) {
      const j = (i + 1) % around;
      b.quad(grid[k][i], grid[k][j], grid[k + 1][j], grid[k + 1][i]);
    }
  const bottom = b.vertex(0, 0, 0),
    top = b.vertex(0, 0, height);
  for (let i = 0; i < around; i++) {
    const j = (i + 1) % around;
    b.tri(bottom, grid[0][j], grid[0][i]);
    b.tri(top, grid[rows][i], grid[rows][j]);
  }
  return b.triangles();
}

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL("gear.stl", OUT), asciiStl(gear(), "gear"));
writeFileSync(new URL("torus.stl", OUT), binaryStl(torus(), "strokesmith sample: torus"));
writeFileSync(new URL("vase.stl", OUT), binaryStl(vase(), "strokesmith sample: vase"));
console.log("wrote gear.stl (ascii), torus.stl, vase.stl to public/samples/");
