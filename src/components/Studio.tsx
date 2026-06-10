"use client";

import { FileLoader } from "./FileLoader";
import { Section } from "./controls";
import { useMeshLoader } from "./useMeshLoader";

/** The whole app: controls on the left, the paper preview on the right. */
export function Studio() {
  const { model, error, loading, loadFile, loadSample } = useMeshLoader();

  return (
    <div className="flex h-dvh flex-col overflow-hidden md:flex-row">
      <aside className="flex w-full shrink-0 flex-col gap-5 overflow-y-auto border-b border-neutral-200 bg-white p-5 md:w-80 md:border-r md:border-b-0">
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
        </Section>
      </aside>
      <main className="relative flex min-h-0 flex-1 items-center justify-center bg-neutral-100">
        <p className="text-sm text-neutral-500">
          {model
            ? `${model.name}: ${model.faceCount.toLocaleString()} faces`
            : "Load an STL file to begin."}
        </p>
      </main>
    </div>
  );
}
