# STL → Plotter SVG

Converts STL files to pen-plotter-ready SVG files.  
Output is clean open `<path>` strokes — no fills, no hairlines — ready to import into Inkscape and send to your plotter.

---

## Setup (one time)

```bash
pip install -r requirements.txt
```

That's it. No PyVista, no trimesh, no OpenGL. Just `numpy` and `numpy-stl`.

---

## Option 1 — Visual Preview UI (recommended)

Launches a local web server and opens your browser automatically:

```bash
python preview.py
```

Then:
1. Click **Load STL File** and pick your `.stl`
2. Choose a render mode (Wireframe, Blueprint, Slices, Hatch, Outline)
3. Tweak rotation and parameters — preview updates live
4. Click **Download Plotter SVG** to get your file
5. Open the SVG in Inkscape → resize to your paper → plot

---

## Option 2 — Command Line

```bash
python stl2plotter.py <file.stl> [options]
```

### Modes (pick one)

| Flag | Description |
|------|-------------|
| *(default)* | Wireframe — all triangle edges |
| `--blueprint` | Feature edges + silhouette only |
| `--slices 30` | Topographic horizontal contour slices |
| `--hatch 45` | Hatching with shading (angle in degrees) |
| `--outline` | Clean silhouette outline only |

### Rotation

```bash
--rx -20    # tilt forward/back (default: -20)
--ry 30     # spin left/right  (default: 30)
--rz 0      # roll             (default: 0)
```

### Style

```bash
--angle 30         # Blueprint edge threshold (lower = more lines)
--hatch-spacing 6  # Hatch line gap in px
--color black      # Stroke color (any CSS color)
--width 0.5        # Stroke width (0.5 is good for plotting)
--show-hidden      # X-ray mode: draw back-facing geometry
-o output.svg      # Output file name
```

### Examples

```bash
# Clean technical drawing of a gear
python stl2plotter.py gear.stl --blueprint --angle 20 -o gear.svg

# Topographic look for an organic shape
python stl2plotter.py skull.stl --slices 35 -o skull_topo.svg

# Hatched shading — good for artistic plots
python stl2plotter.py bunny.stl --hatch 45 --hatch-spacing 5 -o bunny_hatch.svg

# Just the silhouette — minimal look
python stl2plotter.py logo.stl --outline --ry 0 -o logo.svg

# Full wireframe, rotated to a nice angle
python stl2plotter.py model.stl --ry 45 --rx -15 -o model_wire.svg
```

---

## Inkscape Workflow

1. **File → Import** → select the SVG
2. All strokes land in a layer called **Plotter Strokes**
3. Resize/position to fit your paper
4. For AxiDraw: use the **AxiDraw** extension directly
5. For Marlin: use **Extensions → Generate from Path → Flatten Béziers**,  
   then export G-code with an Inkscape G-code extension

---

## Tips for Better Plots

- **Blueprint mode** with `--angle 20–35` gives the cleanest technical look
- **Slices mode** with 20–50 slices works great for organic/sculptural models  
- **Hatch mode** mimics pen-drawn shading — combine with **Outline** for best results
- Use `--width 0.5` for fine-tip pens, `--width 1.0` for ballpoints
- Rotate with `--rx` and `--ry` before exporting — orientation matters a lot
- In Inkscape: **Path → Combine** merges all strokes if your plotter software needs a single path
