# Strokesmith

Turn STL 3D models into plotter-ready SVG line drawings, in the browser.

Load a model, pick a drawing style, rotate it into place, and download an SVG sized
in real millimetres for A4 or A3 paper. It's ready for Inkscape, an AxiDraw, or any pen plotter.
Everything runs client-side: no uploads, no accounts, no server.

![Strokesmith: a torus drawn in hatch mode](docs/screenshot.png)

## Drawing modes

| Mode          | What it draws                                                                  |
| ------------- | ------------------------------------------------------------------------------ |
| **Blueprint** | Silhouette plus sharp creases (adjustable crease angle). Clean technical look. |
| **Wireframe** | Every triangle edge facing the viewer.                                         |
| **Outline**   | Silhouette only.                                                               |
| **Slices**    | Contour lines cut along the model's own vertical axis, like a topographic map. |
| **Hatch**     | Parallel shading lines, denser where the surface turns away from the light.    |

### Sample output

Produced by the app from the models in [`public/samples/`](public/samples/). Click a
preview to open the actual SVG.

| Blueprint                                                                              | Slices                                                                        | Hatch                                                                         |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [![Gear, blueprint](docs/samples/gear-blueprint.png)](docs/samples/gear-blueprint.svg) | [![Vase, slices](docs/samples/vase-slices.png)](docs/samples/vase-slices.svg) | [![Torus, hatch](docs/samples/torus-hatch.png)](docs/samples/torus-hatch.svg) |

Each SVG is one Inkscape layer of open `<path>` strokes: no fills, round caps,
`width="210mm"` with a matching `viewBox`, so 1 unit = 1 mm on paper.

## Run it

Requires Node.js 20.9 or newer.

```bash
npm i && npm run dev
```

Then open <http://localhost:3000>, click a sample (or drop an `.stl` file on the
preview), and press **Download SVG**.

| Command             | What it does                                                        |
| ------------------- | ------------------------------------------------------------------- |
| `npm run dev`       | Development server                                                  |
| `npm run build`     | Static production build into `out/`                                 |
| `npm test`          | Run the Vitest suite once (`npm run test:watch` to keep it running) |
| `npm run lint`      | ESLint                                                              |
| `npm run typecheck` | TypeScript, no emit                                                 |
| `npm run format`    | Prettier                                                            |

### Tests

The tests run in plain Node with Vitest and cover the geometry engine:

- STL parsing (binary and ASCII), duplicate-vertex merging and bad-file errors
- the rotation order and paper fitting
- face normals, edge adjacency and decimation
- each mode on known shapes. For example, a cube seen corner-on gives a 6-edge
  silhouette, 9 blueprint edges and 12 wireframe edges, and slices stay horizontal
  through a turntable spin.
- SVG well-formedness, with no fills

The test meshes are generated in code ([`src/engine/testing/`](src/engine/testing/)).
The bundled samples are also checked to be closed and to render in every mode.

### Deploy

`next.config.ts` sets `output: "export"`, so `npm run build` produces a plain static
site in `out/`. On Vercel, import the repo and keep the defaults: it detects Next.js
and serves the export without any server functions. Any static host works too.

## Architecture

```
STL file ──► parseStl ──► Mesh ──► render(mesh, settings) ──► Segment[] ──┬──► canvas preview
                                    (the only geometry path)              └──► buildSvg ──► download
```

**Why it's built this way.** Strokesmith replaces a Python prototype
(kept in [`legacy/python-prototype/`](legacy/python-prototype/)). That prototype had two
separate engines: Three.js drew the preview in the browser, and Python produced the
export. They disagreed:

- they applied the X/Y/Z rotations in different orders
- they decimated the mesh differently
- they cut slices along different axes
- the export ignored the camera orbit

So the downloaded file often didn't match what was on screen. Here there is exactly one
engine. The preview and the export draw the same `Segment[]` array, in the same
millimetre coordinates, so what you see is what gets plotted.

- [`src/engine/`](src/engine/): pure TypeScript with no React, DOM or Three.js imports.
  It holds all the geometry and runs the same way in the browser and in tests.
  - `stl.ts`: binary and ASCII parser. Duplicate corners are merged on a tolerance grid
    using a typed-array hash table, so neighbouring faces share edges.
  - `transform.ts`: centring, the single rotation convention and orthographic
    projection. STL files are Z-up, so the model is first stood upright. Then the
    rotation is applied as spin (Y), then tilt (X), then roll (Z):
    `R = Rz · Rx · Ry · B`.
  - `mesh.ts`: face normals, the edge-to-faces adjacency map (built once and shared by
    every mode) and the test for which faces point toward the viewer.
  - `decimate.ts`: deterministic vertex-clustering decimation to a target face count.
  - `modes/`: wireframe, outline, blueprint, slices and hatch. Each returns `Segment[]`.
  - `svg.ts`: the plotter-ready SVG writer.
  - `render.ts`: `render(mesh, settings)`, the single entry point. Decimation and the
    edge map are cached per mesh, so moving a slider only redoes the rotation, the
    projection and the mode.
- [`src/components/`](src/components/) and [`src/app/`](src/app/) hold the UI only.

**Performance.** The engine uses typed arrays throughout, with no object allocated per
face in the hot loops. On a 200k-face model in Chrome:

- loading takes about 125 ms
- a full-detail wireframe (about 150k lines) re-renders in about 6 ms

Slider updates are debounced by 60 ms, and no Web Worker is needed.

**Known limitation.** Hidden lines are removed only by back-face culling. Lines on
surfaces that face the viewer but sit behind another part of the model (for example
the far wall of the gear's bore) are still drawn. See the roadmap.

## Roadmap

- **Exact hidden-line removal:** clip segments against nearer faces (occlusion), not
  just back faces.
- **Stroke merging and travel-path optimization:** chain segments into long polylines
  and order them to cut pen-up travel time.
- **Better decimation:** quadric-error-metric (QEM) simplification in a Web Worker.
- **More export formats:** G-code and DXF.
- **Image to line art:** the same pipeline, starting from photos.
- **Multi-pen layers:** one SVG layer per pen or colour.

## License

[MIT](LICENSE)
