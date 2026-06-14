"use client";

import { useMemo, useState } from "react";
import { buildSvg } from "@/engine";
import { DEFAULT_SETTINGS, type Settings } from "./defaults";
import { downloadText } from "./download";
import { DropZone } from "./DropZone";
import { facesToPosition, positionToFaces, SLIDER_STEPS } from "./faceScale";
import { FileLoader } from "./FileLoader";
import { ModeControls } from "./ModeControls";
import { OutputControls } from "./OutputControls";
import { PaperCanvas } from "./PaperCanvas";
import { RotationControls } from "./RotationControls";
import { runRender, type RenderOutput } from "./runRender";
import { Section, Slider } from "./controls";
import { useDebouncedValue } from "./useDebouncedValue";
import { useMeshLoader } from "./useMeshLoader";

const EMPTY: RenderOutput = { segments: [], faces: 0, ms: 0 };

/** The whole app: controls on the left, the paper preview on the right. */
export function Studio() {
  const { model, error, loading, loadFile, loadSample } = useMeshLoader();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  // The target can be above the model's face count (then nothing is decimated).
  const shownFaces = model ? Math.min(settings.targetFaces, model.faceCount) : 0;

  // Sliders update `settings` on every tick; rendering waits until they pause briefly.
  // The engine is fast (a 200k-face mesh renders in well under 100 ms), so this is
  // enough to keep dragging smooth without moving work to a Web Worker.
  const renderSettings = useDebouncedValue(settings, 60);

  // The one call that produces lines. The preview draws these; the export will too.
  const { segments, faces, ms } = useMemo(
    () => (model ? runRender(model.mesh, renderSettings) : EMPTY),
    [model, renderSettings],
  );

  // Export exactly what the preview is showing: same segments, same paper.
  const exportSvg = () => {
    if (!model) return;
    const svg = buildSvg(segments, {
      paper: renderSettings.paper,
      strokeColor: settings.strokeColor,
      strokeWidth: settings.strokeWidth,
      title: model.name,
    });
    downloadText(svg, `${model.name}_${renderSettings.mode}.svg`, "image/svg+xml");
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden md:flex-row">
      <aside className="flex max-h-[50dvh] w-full shrink-0 flex-col gap-5 overflow-y-auto md:max-h-none border-b border-neutral-200 bg-white p-5 md:w-80 md:border-r md:border-b-0">
        <header>
          <h1 className="text-lg font-semibold tracking-tight">Strokesmith</h1>
          <p className="text-sm text-neutral-500">STL → plotter-ready SVG</p>
        </header>
        <Section title="Model">
          <FileLoader loading={loading} onFile={loadFile} onSample={loadSample} />
          {error && (
            <p
              role="alert"
              className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </p>
          )}
          {model && (
            <Slider
              label="Target faces"
              min={0}
              max={SLIDER_STEPS}
              value={facesToPosition(settings.targetFaces, model.faceCount)}
              display={shownFaces.toLocaleString()}
              onChange={(p) =>
                update({ targetFaces: positionToFaces(p, model.faceCount) })
              }
            />
          )}
        </Section>
        <Section title="Mode">
          <ModeControls
            mode={settings.mode}
            params={settings.params}
            onMode={(mode) => update({ mode })}
            onParams={(params) => update({ params })}
          />
        </Section>
        <Section title="Rotation">
          <RotationControls
            rotation={settings.rotation}
            onChange={(rotation) => update({ rotation })}
          />
        </Section>
        <Section title="Output">
          <OutputControls
            paper={settings.paper}
            strokeColor={settings.strokeColor}
            strokeWidth={settings.strokeWidth}
            onPaper={(paper) => update({ paper })}
            onStrokeColor={(strokeColor) => update({ strokeColor })}
            onStrokeWidth={(strokeWidth) => update({ strokeWidth })}
          />
        </Section>
        {/* Pinned to the bottom of the sidebar so it's reachable without scrolling.
            -bottom-5 / -mx-5 cancel the sidebar's padding so the bar sits flush. */}
        <div className="sticky -bottom-5 -mx-5 mt-auto border-t border-neutral-200 bg-white px-5 py-4">
          <button
            type="button"
            disabled={!model || segments.length === 0}
            onClick={exportSvg}
            className="w-full rounded-lg bg-neutral-900 px-3 py-2.5 text-sm font-medium text-white hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Download SVG
          </button>
        </div>
      </aside>
      <DropZone onFile={loadFile}>
        <main className="relative flex min-h-0 flex-1 min-w-0 items-center justify-center bg-neutral-100">
          {model ? (
            <PaperCanvas
              segments={segments}
              paper={renderSettings.paper}
              strokeColor={settings.strokeColor}
              strokeWidth={settings.strokeWidth}
            />
          ) : null}
          {model && segments.length === 0 && (
            <p className="absolute top-4 rounded-md bg-white px-3 py-2 text-sm text-neutral-600 shadow">
              Nothing to draw with these settings. Try another mode, angle or more faces.
            </p>
          )}
          {model && (
            <p className="absolute bottom-3 left-4 font-mono text-xs text-neutral-500 tabular-nums">
              {model.name} · {faces.toLocaleString()} faces ·{" "}
              {segments.length.toLocaleString()} lines · {ms.toFixed(1)} ms
            </p>
          )}
          {!model && (
            <p className="text-sm text-neutral-500">Load an STL file to begin.</p>
          )}
        </main>
      </DropZone>
    </div>
  );
}
