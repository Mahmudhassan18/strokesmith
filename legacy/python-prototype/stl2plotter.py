"""
stl2plotter.py — STL to plotter-ready SVG
Outputs clean open-path SVG for Inkscape → pen plotter.

MODES (pick one):
  --wireframe           All visible edges, hidden lines removed (default)
  --blueprint           Feature edges + silhouette only (cleanest for tech parts)
  --slices N            Topographic horizontal contour lines
  --hatch ANGLE         Light-shaded parallel line fill
  --outline             Outer silhouette only

KEY OPTIONS:
  -d / --decimate 0.9   Reduce mesh (0.0=none, 0.9=remove 90% of faces)
  -a / --angle 25       Blueprint edge threshold (lower = cleaner, fewer lines)
  -w / --width 0.5      SVG stroke width
  --rx/ry/rz            Rotation in degrees
  -o output.svg         Output filename

EXAMPLES:
  python stl2plotter.py car.stl --blueprint -a 15 -d 0.7 -o car.svg
  python stl2plotter.py vase.stl --slices 30 -o vase_topo.svg
  python stl2plotter.py part.stl --outline -d 0.5 -o part_outline.svg
  python stl2plotter.py model.stl --hatch 45 --hatch-spacing 8 -o hatched.svg
  python stl2plotter.py model.stl -d 0.4 -o my_vector_art.svg
"""

import argparse, sys, os, math
import numpy as np

SVG_W = 800
SVG_H = 800
MARGIN = 60

# ── mesh loading ──────────────────────────────────────────────────────────────

def load_and_prep(path, decimate_ratio=0.0, rx=-20, ry=30, rz=0):
    """Load STL, optionally decimate, rotate, return (verts3d, faces, pts2d)."""
    import trimesh, pyvista as pv

    print(f"Loading {path}...")
    mesh = trimesh.load(path, process=True, force='mesh')
    print(f"  {len(mesh.faces):,} faces, {len(mesh.vertices):,} vertices")

    if decimate_ratio > 0.0:
        if not 0.0 < decimate_ratio < 1.0:
            print("  Warning: -d must be 0.0–1.0, skipping")
        else:
            print(f"  Decimating (removing {decimate_ratio*100:.0f}% of faces)...")
            pv_mesh = pv.wrap(mesh)
            pv_mesh = pv_mesh.decimate(decimate_ratio)
            # back to numpy
            faces_vtk = pv_mesh.faces.reshape(-1, 4)[:, 1:]
            mesh_verts = np.array(pv_mesh.points)
            mesh_faces = faces_vtk.astype(int)
            print(f"  → {len(mesh_faces):,} faces, {len(mesh_verts):,} vertices")
    else:
        mesh_verts = np.array(mesh.vertices)
        mesh_faces = np.array(mesh.faces)

    # center + scale
    mn, mx = mesh_verts.min(0), mesh_verts.max(0)
    v = (mesh_verts - (mn + mx) / 2)
    scale = (SVG_W - 2 * MARGIN) / max(mx - mn)
    v *= scale

    # rotate
    R = rotation_matrix(rx, ry, rz)
    v = v @ R.T

    # orthographic project (drop Z, flip Y for SVG)
    pts = np.column_stack([v[:, 0], -v[:, 1]])
    cx = (pts[:, 0].min() + pts[:, 0].max()) / 2
    cy = (pts[:, 1].min() + pts[:, 1].max()) / 2
    pts[:, 0] += SVG_W / 2 - cx
    pts[:, 1] += SVG_H / 2 - cy

    return v, mesh_faces, pts


def rotation_matrix(rx, ry, rz):
    def Rx(a): return np.array([[1,0,0],[0,math.cos(a),-math.sin(a)],[0,math.sin(a),math.cos(a)]])
    def Ry(a): return np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]])
    def Rz(a): return np.array([[math.cos(a),-math.sin(a),0],[math.sin(a),math.cos(a),0],[0,0,1]])
    return Rz(math.radians(rz)) @ Ry(math.radians(ry)) @ Rx(math.radians(rx))

# ── normals ───────────────────────────────────────────────────────────────────

def compute_normals(verts, faces):
    v0, v1, v2 = verts[faces[:,0]], verts[faces[:,1]], verts[faces[:,2]]
    n = np.cross(v1-v0, v2-v0)
    mag = np.linalg.norm(n, axis=1, keepdims=True)
    mag[mag < 1e-10] = 1.0
    return n / mag

def front_mask(normals):
    return normals[:, 2] > 0

# ── MODE: wireframe ───────────────────────────────────────────────────────────

def mode_wireframe(verts, faces, pts2d, show_hidden=False):
    """
    All triangle edges with proper back-face culling.
    Only edges shared by at least one front-facing triangle are drawn.
    """
    normals = compute_normals(verts, faces)
    is_front = front_mask(normals)

    # for each edge, track which faces use it
    edge_faces = {}
    for fi, face in enumerate(faces):
        for a, b in [(0,1),(1,2),(2,0)]:
            k = (min(face[a], face[b]), max(face[a], face[b]))
            edge_faces.setdefault(k, []).append(fi)

    lines = []
    seen = set()
    for k, fis in edge_faces.items():
        if k in seen: continue
        seen.add(k)
        # draw if any adjacent face is front-facing (or xray)
        if show_hidden or any(is_front[fi] for fi in fis):
            lines.append((pts2d[k[0]], pts2d[k[1]]))
    return lines

# ── MODE: blueprint ───────────────────────────────────────────────────────────

def mode_blueprint(verts, faces, pts2d, angle_thresh=30, show_hidden=False):
    """
    Only meaningful edges:
    - Silhouette: where a front face meets a back face
    - Feature: dihedral angle > threshold (sharp crease)
    - Boundary: open mesh edge (only one face)
    """
    normals = compute_normals(verts, faces)
    is_front = front_mask(normals)

    edge_faces = {}
    for fi, face in enumerate(faces):
        for a, b in [(0,1),(1,2),(2,0)]:
            k = (min(face[a], face[b]), max(face[a], face[b]))
            edge_faces.setdefault(k, []).append(fi)

    cos_thresh = math.cos(math.radians(angle_thresh))
    lines = []

    for k, fis in edge_faces.items():
        draw = False
        if len(fis) == 1:
            # boundary edge
            draw = show_hidden or is_front[fis[0]]
        elif len(fis) == 2:
            fi0, fi1 = fis
            # silhouette: one front one back
            if is_front[fi0] != is_front[fi1]:
                draw = True
            # feature edge: sharp crease between two front faces
            elif (is_front[fi0] or show_hidden):
                dot = float(np.dot(normals[fi0], normals[fi1]))
                dot = max(-1.0, min(1.0, dot))
                if dot < cos_thresh:
                    draw = True
        if draw:
            lines.append((pts2d[k[0]], pts2d[k[1]]))
    return lines

# ── MODE: slices ──────────────────────────────────────────────────────────────

def mode_slices(verts, faces, pts2d, n_slices=20):
    """
    Horizontal cutting planes. Each intersection = contour line.
    Only slices front-facing faces so back of model is hidden.
    """
    normals = compute_normals(verts, faces)
    front_idx = np.where(front_mask(normals))[0]

    z_min, z_max = verts[:, 2].min(), verts[:, 2].max()
    lines = []

    for i in range(n_slices):
        z = z_min + (z_max - z_min) * (i + 0.5) / n_slices
        for fi in front_idx:
            face = faces[fi]
            v0, v1, v2 = verts[face[0]], verts[face[1]], verts[face[2]]
            p0, p1, p2 = pts2d[face[0]], pts2d[face[1]], pts2d[face[2]]
            pts_on = []
            for va, vb, pa, pb in [(v0,v1,p0,p1),(v1,v2,p1,p2),(v2,v0,p2,p0)]:
                if (va[2] - z) * (vb[2] - z) < 0:
                    t = (z - va[2]) / (vb[2] - va[2])
                    pts_on.append((pa[0]+t*(pb[0]-pa[0]), pa[1]+t*(pb[1]-pa[1])))
            if len(pts_on) == 2:
                lines.append((np.array(pts_on[0]), np.array(pts_on[1])))
    return lines

# ── MODE: hatch ───────────────────────────────────────────────────────────────

def mode_hatch(verts, faces, pts2d, angle_deg=45, spacing=10, show_hidden=False):
    """
    Parallel line shading. Denser lines = darker (faces away from light).
    Silhouette outline added automatically.
    """
    normals = compute_normals(verts, faces)
    front_idx = np.where(front_mask(normals))[0] if not show_hidden else np.arange(len(faces))
    light = np.array([0.4, 0.6, 1.0])
    light /= np.linalg.norm(light)

    a = math.radians(angle_deg)
    ca, sa = math.cos(a), math.sin(a)
    def rot(p):    return np.array([ ca*p[0]+sa*p[1], -sa*p[0]+ca*p[1]])
    def unrot(x,y): return np.array([ca*x - sa*y,      sa*x + ca*y    ])

    lines = []
    for fi in front_idx:
        face = faces[fi]
        intensity = float(np.clip(np.dot(normals[fi], light), 0, 1))
        if intensity > 0.97: continue  # fully lit = skip
        face_spacing = spacing / max(1.0 - intensity, 0.05)
        if face_spacing > spacing * 20: continue

        tri = pts2d[face]
        rt = np.array([rot(p) for p in tri])
        u_min, u_max = rt[:, 1].min(), rt[:, 1].max()
        u = math.ceil(u_min / face_spacing) * face_spacing

        while u <= u_max:
            segs = []
            for pa, pb in [(rt[0],rt[1]),(rt[1],rt[2]),(rt[2],rt[0])]:
                if (pa[1]-u)*(pb[1]-u) < 0:
                    t = (u-pa[1])/(pb[1]-pa[1])
                    segs.append(pa[0]+t*(pb[0]-pa[0]))
            if len(segs) == 2:
                x0, x1 = sorted(segs)
                lines.append((unrot(x0, u), unrot(x1, u)))
            u += face_spacing

    # always add silhouette outline on top
    lines += mode_outline(verts, faces, pts2d)
    return lines

# ── MODE: outline ─────────────────────────────────────────────────────────────

def mode_outline(verts, faces, pts2d):
    """
    True silhouette: edges where a front face meets a back face.
    Also includes open boundary edges of front faces.
    """
    normals = compute_normals(verts, faces)
    is_front = front_mask(normals)

    edge_faces = {}
    for fi, face in enumerate(faces):
        for a, b in [(0,1),(1,2),(2,0)]:
            k = (min(face[a], face[b]), max(face[a], face[b]))
            edge_faces.setdefault(k, []).append(fi)

    lines = []
    for k, fis in edge_faces.items():
        if len(fis) == 1:
            if is_front[fis[0]]:
                lines.append((pts2d[k[0]], pts2d[k[1]]))
        elif len(fis) == 2:
            fi0, fi1 = fis
            if is_front[fi0] != is_front[fi1]:
                lines.append((pts2d[k[0]], pts2d[k[1]]))
    return lines

# ── SVG output ────────────────────────────────────────────────────────────────

def build_svg(lines, color="black", sw=0.5, title="output"):
    """
    Plotter-ready SVG: open <path> elements, no fills, round caps.
    Each line = one path element. Inkscape imports as individual strokes.
    """
    paths = []
    for p1, p2 in lines:
        x1, y1 = round(float(p1[0]), 2), round(float(p1[1]), 2)
        x2, y2 = round(float(p2[0]), 2), round(float(p2[1]), 2)
        if abs(x2-x1) < 0.01 and abs(y2-y1) < 0.01: continue
        paths.append(f'  <path d="M {x1},{y1} L {x2},{y2}" />')

    return f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
     width="800mm" height="800mm"
     viewBox="0 0 {SVG_W} {SVG_H}">
  <title>{title}</title>
  <g id="plotter-strokes"
     inkscape:label="Plotter Strokes"
     fill="none"
     stroke="{color}"
     stroke-width="{sw}"
     stroke-linecap="round"
     stroke-linejoin="round">
{chr(10).join(paths)}
  </g>
</svg>'''

# ── CLI ───────────────────────────────────────────────────────────────────────

def main():
    p = argparse.ArgumentParser(
        description="STL → Plotter SVG",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__
    )
    p.add_argument("file_path", help="Input .stl file")
    p.add_argument("-o","--output", default=None, help="Output .svg path")

    # decimation
    p.add_argument("-d","--decimate", type=float, default=0.0,
                   help="Fraction of faces to remove (0.0–0.99). e.g. -d 0.7 removes 70%%")

    # rotation
    p.add_argument("--rx", type=float, default=-20, help="Rotate X degrees (default -20)")
    p.add_argument("--ry", type=float, default=30,  help="Rotate Y degrees (default 30)")
    p.add_argument("--rz", type=float, default=0,   help="Rotate Z degrees (default 0)")

    # modes
    mg = p.add_mutually_exclusive_group()
    mg.add_argument("--wireframe", action="store_true", help="All visible edges (default)")
    mg.add_argument("--blueprint", action="store_true", help="Feature + silhouette edges only")
    mg.add_argument("--slices",    type=int, metavar="N", help="N topographic contour slices")
    mg.add_argument("--hatch",     type=float, metavar="ANGLE", help="Hatch shading at ANGLE degrees")
    mg.add_argument("--outline",   action="store_true", help="Silhouette outline only")

    # style
    p.add_argument("-a","--angle", type=float, default=30,
                   help="Blueprint edge threshold degrees (default 30, lower = cleaner)")
    p.add_argument("--hatch-spacing", type=float, default=10,
                   help="Hatch line spacing in px (default 10, larger = fewer lines)")
    p.add_argument("--show-hidden", action="store_true",
                   help="X-ray: draw back-facing geometry too")
    p.add_argument("-c","--color", default="black", help="Stroke color (default black)")
    p.add_argument("-w","--width", type=float, default=0.5,
                   help="SVG stroke width (default 0.5)")

    args = p.parse_args()

    if not os.path.exists(args.file_path):
        print(f"Error: {args.file_path} not found"); sys.exit(1)

    verts, faces, pts2d = load_and_prep(
        args.file_path,
        decimate_ratio=args.decimate,
        rx=args.rx, ry=args.ry, rz=args.rz
    )

    if args.slices:
        mode_str = "slices"
        print(f"Mode: slices ({args.slices} layers)")
        lines = mode_slices(verts, faces, pts2d, args.slices)
    elif args.hatch is not None:
        mode_str = "hatch"
        print(f"Mode: hatch ({args.hatch}°, spacing {args.hatch_spacing}px)")
        lines = mode_hatch(verts, faces, pts2d, args.hatch, args.hatch_spacing, args.show_hidden)
    elif args.blueprint:
        mode_str = "blueprint"
        print(f"Mode: blueprint (angle={args.angle}°)")
        lines = mode_blueprint(verts, faces, pts2d, args.angle, args.show_hidden)
    elif args.outline:
        mode_str = "outline"
        print("Mode: outline")
        lines = mode_outline(verts, faces, pts2d)
    else:
        mode_str = "wireframe"
        print("Mode: wireframe")
        lines = mode_wireframe(verts, faces, pts2d, args.show_hidden)

    print(f"  {len(lines):,} line segments")

    out = args.output or (os.path.splitext(args.file_path)[0] + f"_{mode_str}.svg")
    svg = build_svg(lines, args.color, args.width, os.path.basename(args.file_path))
    with open(out, "w", encoding="utf-8") as f:
        f.write(svg)
    print(f"  Saved → {out}")
    print()
    print("Open in Inkscape → resize to paper → plot.")

if __name__ == "__main__":
    main()
