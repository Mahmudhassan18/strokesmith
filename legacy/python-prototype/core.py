"""
core.py — geometry engine for stl2plotter
All heavy math lives here. preview.py and stl2plotter.py import from this.
"""
import math, numpy as np
from stl import mesh as stl_mesh
import os, tempfile

SVG_W = 800
SVG_H = 800
MARGIN = 60

# ── load ──────────────────────────────────────────────────────────────────────

def load_stl_bytes(data):
    with tempfile.NamedTemporaryFile(suffix=".stl", delete=False) as f:
        f.write(data); tmp = f.name
    m = stl_mesh.Mesh.from_file(tmp); os.unlink(tmp)
    verts = m.vectors.reshape(-1, 3).astype(np.float64)
    faces = np.arange(len(verts)).reshape(-1, 3)
    return verts, faces

def load_stl_file(path):
    m = stl_mesh.Mesh.from_file(path)
    verts = m.vectors.reshape(-1, 3).astype(np.float64)
    faces = np.arange(len(verts)).reshape(-1, 3)
    return verts, faces

# ── decimate (quadric-style via vertex clustering) ────────────────────────────

def decimate(verts, faces, target_faces):
    """
    Fast vertex-clustering decimation.
    Groups nearby vertices into cells, merges them, rebuilds faces.
    Not as good as Quadric Error Metrics but zero extra deps.
    """
    if len(faces) <= target_faces:
        return verts, faces

    ratio = (target_faces / len(faces)) ** (1/3)
    mn, mx = verts.min(0), verts.max(0)
    span = mx - mn
    span[span < 1e-10] = 1.0
    # grid resolution
    grid_size = max(4, int(1.0 / ratio))

    # map each vertex to a cell
    cell_idx = ((verts - mn) / span * (grid_size - 1)).astype(int)
    cell_idx = np.clip(cell_idx, 0, grid_size - 1)
    cell_ids = cell_idx[:, 0] * grid_size**2 + cell_idx[:, 1] * grid_size + cell_idx[:, 2]

    # representative vertex per cell = mean
    unique_cells, inverse = np.unique(cell_ids, return_inverse=True)
    new_verts = np.zeros((len(unique_cells), 3))
    counts = np.zeros(len(unique_cells))
    np.add.at(new_verts, inverse, verts)
    np.add.at(counts, inverse, 1)
    new_verts /= counts[:, None]

    # rebuild faces using new vertex indices
    new_faces_raw = inverse[faces]
    # remove degenerate faces (collapsed to a point or line)
    v0, v1, v2 = new_faces_raw[:, 0], new_faces_raw[:, 1], new_faces_raw[:, 2]
    valid = (v0 != v1) & (v1 != v2) & (v0 != v2)
    new_faces = new_faces_raw[valid]

    # deduplicate faces
    sorted_faces = np.sort(new_faces, axis=1)
    _, unique_idx = np.unique(sorted_faces, axis=0, return_index=True)
    new_faces = new_faces[unique_idx]

    return new_verts, new_faces

# ── rotation + projection ─────────────────────────────────────────────────────

def rotation_matrix(rx, ry, rz):
    def Rx(a): return np.array([[1,0,0],[0,math.cos(a),-math.sin(a)],[0,math.sin(a),math.cos(a)]])
    def Ry(a): return np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]])
    def Rz(a): return np.array([[math.cos(a),-math.sin(a),0],[math.sin(a),math.cos(a),0],[0,0,1]])
    return Rz(math.radians(rz)) @ Ry(math.radians(ry)) @ Rx(math.radians(rx))

def prepare(verts, faces, rx, ry, rz):
    """Center, normalize, rotate, project to 2D. Returns (v3d, pts2d)."""
    mn, mx = verts.min(0), verts.max(0)
    v = (verts - (mn + mx) / 2)
    scale = (SVG_W - 2 * MARGIN) / max(mx - mn)
    v *= scale
    v = v @ rotation_matrix(rx, ry, rz).T
    # orthographic: drop Z, flip Y
    pts = np.column_stack([v[:, 0], -v[:, 1]])
    cx = (pts[:, 0].min() + pts[:, 0].max()) / 2
    cy = (pts[:, 1].min() + pts[:, 1].max()) / 2
    pts[:, 0] += SVG_W / 2 - cx
    pts[:, 1] += SVG_H / 2 - cy
    return v, pts

# ── normals + visibility ──────────────────────────────────────────────────────

def face_normals(verts, faces):
    v0, v1, v2 = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 2]]
    n = np.cross(v1 - v0, v2 - v0)
    mag = np.linalg.norm(n, axis=1, keepdims=True)
    mag[mag < 1e-10] = 1.0
    return n / mag

def front_faces(normals):
    """Indices of faces whose normal points toward camera (+Z)."""
    return np.where(normals[:, 2] > 0)[0]

# ── hidden line removal ───────────────────────────────────────────────────────

def depth_key(verts, faces):
    """Average Z of each face — for painter's algorithm sorting."""
    return verts[faces, 2].mean(axis=1)

def segment_visible(x1, y1, x2, y2, occluders_2d, occluders_z, seg_z, samples=8):
    """
    Test if a line segment is (mostly) visible.
    Samples N points along the segment, checks if any occluding
    front-face triangle covers it at greater depth.
    Returns True if the segment should be drawn.
    Fast approximate version — good enough for plotter output.
    """
    ts = np.linspace(0.1, 0.9, samples)
    px = x1 + ts * (x2 - x1)
    py = y1 + ts * (y2 - y1)

    visible_count = 0
    for i in range(samples):
        px_i, py_i = px[i], py[i]
        occluded = False
        for tri, oz in zip(occluders_2d, occluders_z):
            if oz <= seg_z + 0.01:  # only occlude if closer to camera
                continue
            # point-in-triangle test
            ax, ay = tri[1, 0] - tri[0, 0], tri[1, 1] - tri[0, 1]
            bx, by = tri[2, 0] - tri[0, 0], tri[2, 1] - tri[0, 1]
            cx_, cy_ = px_i - tri[0, 0], py_i - tri[0, 1]
            d = ax * by - ay * bx
            if abs(d) < 1e-10:
                continue
            u = (cx_ * by - cy_ * bx) / d
            v = (ax * cy_ - ay * cx_) / d
            if u >= 0 and v >= 0 and u + v <= 1:
                occluded = True
                break
        if not occluded:
            visible_count += 1

    return visible_count >= samples // 2

# ── MODE: wireframe (simplified) ──────────────────────────────────────────────

def mode_wireframe(verts, faces, pts2d, show_hidden=False):
    """
    Wireframe with back-face culling.
    Only draws each edge once, only for front-facing triangles (or all if xray).
    """
    normals = face_normals(verts, faces)
    front = set(front_faces(normals).tolist())
    lines, seen = [], set()

    for fi in (range(len(faces)) if show_hidden else front):
        face = faces[fi]
        for a, b in [(0, 1), (1, 2), (2, 0)]:
            k = (min(face[a], face[b]), max(face[a], face[b]))
            if k in seen:
                continue
            seen.add(k)
            lines.append((pts2d[face[a]], pts2d[face[b]]))
    return lines

# ── MODE: blueprint (real feature edges) ──────────────────────────────────────

def mode_blueprint(verts, faces, pts2d, angle_thresh=30, show_hidden=False):
    """
    Draws only:
    - Silhouette edges: front-face meets back-face
    - Feature edges: dihedral angle > threshold
    - Boundary edges: edge belongs to only one face (open mesh edges)
    This gives a clean engineering-drawing look.
    """
    normals = face_normals(verts, faces)
    is_front = normals[:, 2] > 0

    # build edge → face map
    edge_faces = {}
    for fi, face in enumerate(faces):
        for a, b in [(0, 1), (1, 2), (2, 0)]:
            k = (min(face[a], face[b]), max(face[a], face[b]))
            edge_faces.setdefault(k, []).append(fi)

    lines = []
    cos_thresh = math.cos(math.radians(angle_thresh))

    for k, fis in edge_faces.items():
        draw = False
        if len(fis) == 1:
            # boundary edge — always draw if face is visible
            draw = show_hidden or is_front[fis[0]]
        elif len(fis) == 2:
            fi0, fi1 = fis
            f0_front, f1_front = is_front[fi0], is_front[fi1]
            # silhouette: one front, one back
            if f0_front != f1_front:
                draw = True
            # feature edge: sharp crease
            elif f0_front or show_hidden:
                dot = np.dot(normals[fi0], normals[fi1])
                if dot < cos_thresh:
                    draw = True

        if draw:
            lines.append((pts2d[k[0]], pts2d[k[1]]))
    return lines

# ── MODE: slices (topographic contours) ───────────────────────────────────────

def mode_slices(verts, faces, pts2d, n_slices=20):
    """
    Horizontal cutting planes through the 3D mesh.
    Each intersection produces a contour line.
    Only draws front-facing face intersections (visible side).
    """
    normals = face_normals(verts, faces)
    front = set(front_faces(normals).tolist())

    z_min, z_max = verts[:, 2].min(), verts[:, 2].max()
    lines = []

    for i in range(n_slices):
        z = z_min + (z_max - z_min) * (i + 0.5) / n_slices
        for fi in front:
            face = faces[fi]
            i0, i1, i2 = face
            v0, v1, v2 = verts[i0], verts[i1], verts[i2]
            p0, p1, p2 = pts2d[i0], pts2d[i1], pts2d[i2]
            pts_on = []
            for va, vb, pa, pb in [(v0,v1,p0,p1),(v1,v2,p1,p2),(v2,v0,p2,p0)]:
                if (va[2] - z) * (vb[2] - z) < 0:
                    t = (z - va[2]) / (vb[2] - va[2])
                    pts_on.append((pa[0] + t*(pb[0]-pa[0]), pa[1] + t*(pb[1]-pa[1])))
            if len(pts_on) == 2:
                lines.append((np.array(pts_on[0]), np.array(pts_on[1])))
    return lines

# ── MODE: hatch (light-based shading) ─────────────────────────────────────────

def mode_hatch(verts, faces, pts2d, angle_deg=45, spacing=10, show_hidden=False):
    """
    Fills visible faces with parallel hatch lines.
    Faces pointing toward the light get sparse lines (bright).
    Faces pointing away get dense lines (dark).
    Also draws the silhouette outline on top.
    """
    normals = face_normals(verts, faces)
    front = front_faces(normals) if not show_hidden else np.arange(len(faces))
    light = np.array([0.4, 0.6, 1.0])
    light = light / np.linalg.norm(light)

    a = math.radians(angle_deg)
    ca, sa = math.cos(a), math.sin(a)

    def rot(p):   return np.array([ ca*p[0]+sa*p[1], -sa*p[0]+ca*p[1]])
    def unrot(x,y): return np.array([ca*x-sa*y, sa*x+ca*y])

    lines = []
    for fi in front:
        face = faces[fi]
        intensity = float(np.clip(np.dot(normals[fi], light), 0, 1))
        # fully lit = no lines; dark = tight lines
        if intensity > 0.95:
            continue
        face_spacing = spacing / max(1 - intensity, 0.05)
        if face_spacing > spacing * 15:
            continue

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
                lines.append((unrot(x0,u), unrot(x1,u)))
            u += face_spacing

    # add silhouette outline on top
    lines.extend(mode_outline(verts, faces, pts2d))
    return lines

# ── MODE: outline (true silhouette) ───────────────────────────────────────────

def mode_outline(verts, faces, pts2d):
    """
    Only the outer silhouette of the model.
    An edge is a silhouette edge if one adjacent face is front and one is back.
    Also includes boundary edges (open mesh borders).
    """
    normals = face_normals(verts, faces)
    is_front = normals[:, 2] > 0

    edge_faces = {}
    for fi, face in enumerate(faces):
        for a, b in [(0,1),(1,2),(2,0)]:
            k = (min(face[a],face[b]), max(face[a],face[b]))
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

# ── SVG builder ───────────────────────────────────────────────────────────────

def build_svg(lines, color="#000000", sw=0.5, name="output"):
    """
    Builds a plotter-ready SVG with open <path> elements.
    Each line is a separate path — Inkscape can select/edit individually.
    stroke-linecap: round makes pen overlaps look natural.
    """
    paths = []
    for p1, p2 in lines:
        x1, y1 = round(float(p1[0]), 2), round(float(p1[1]), 2)
        x2, y2 = round(float(p2[0]), 2), round(float(p2[1]), 2)
        if abs(x2-x1) < 0.01 and abs(y2-y1) < 0.01:
            continue
        paths.append(f'  <path d="M {x1},{y1} L {x2},{y2}" />')

    return f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
     width="800mm" height="800mm" viewBox="0 0 {SVG_W} {SVG_H}">
  <title>{name}</title>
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
