import { useCallback, useRef, useState } from "react";
import { parseStl, StlParseError, type Mesh } from "@/engine";

export interface LoadedModel {
  mesh: Mesh;
  /** File name without the .stl extension, used for the download name. */
  name: string;
  faceCount: number;
}

/**
 * Loads and parses STL files entirely in the browser. The model is only set once
 * parsing has finished, so nothing can render or export a half-loaded file.
 */
export function useMeshLoader() {
  const [model, setModel] = useState<LoadedModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // If a second load starts before the first finishes, only the newest one wins.
  const latest = useRef(0);

  const load = useCallback(async (name: string, read: () => Promise<ArrayBuffer>) => {
    const ticket = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const mesh = parseStl(await read());
      if (ticket !== latest.current) return;
      setModel({
        mesh,
        name: name.replace(/\.stl$/i, ""),
        faceCount: mesh.indices.length / 3,
      });
    } catch (e) {
      if (ticket !== latest.current) return;
      setError(describeError(name, e));
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, []);

  const loadFile = useCallback(
    (file: File) => load(file.name, () => file.arrayBuffer()),
    [load],
  );

  const loadSample = useCallback(
    (file: string) =>
      load(file, async () => {
        const res = await fetch(`/samples/${file}`);
        if (!res.ok)
          throw new Error(`Could not download the sample (HTTP ${res.status}).`);
        return res.arrayBuffer();
      }),
    [load],
  );

  return { model, error, loading, loadFile, loadSample };
}

function describeError(name: string, e: unknown): string {
  if (e instanceof StlParseError) return `${name}: ${e.message}`;
  if (e instanceof Error) return `${name}: ${e.message}`;
  return `${name}: could not be loaded.`;
}
