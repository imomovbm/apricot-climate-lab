import { useQuery, type UseQueryResult } from "@tanstack/react-query";

/**
 * Every number on screen comes from a versioned result artifact written by the pipeline
 * (`uv run python -m lab.export.web`). Static hosting serves them from public/artifacts/v1; a server
 * deployment can point VITE_DATA_URL at the FastAPI artifact endpoint instead.
 */
export const DATA_URL: string =
  (import.meta.env.VITE_DATA_URL as string | undefined) ??
  `${import.meta.env.BASE_URL}artifacts/v1/`;

export class ArtifactError extends Error {
  constructor(
    readonly file: string,
    readonly status: number,
  ) {
    super(`artifact ${file} failed to load (HTTP ${status})`);
    this.name = "ArtifactError";
  }
}

export async function fetchArtifact<T>(file: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${DATA_URL}${file}`, {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new ArtifactError(file, response.status);
  return (await response.json()) as T;
}

/** Artifacts are immutable per build, so they never go stale within a session. */
export function useArtifact<T>(file: string): UseQueryResult<T, Error> {
  return useQuery({
    queryKey: ["artifact", file],
    queryFn: ({ signal }) => fetchArtifact<T>(file, signal),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  });
}

export type OptionalArtifact<T> =
  | { state: "loading" }
  | { state: "error"; error: Error }
  | { state: "absent" }
  | { state: "ready"; data: T };

/**
 * An artifact that the pipeline writes only after a long run (the permutation tests take hours).
 * The manifest lists every exported file, so a missing one reads as "not computed yet" rather
 * than as an error, whatever the host answers for an unknown path.
 */
export function useOptionalArtifact<T>(file: string): OptionalArtifact<T> {
  const manifest = useArtifact<{ files: { name: string }[] }>("manifest.json");
  const listed = manifest.data?.files.some((f) => f.name === file) ?? false;
  const query = useQuery({
    queryKey: ["artifact", file],
    queryFn: ({ signal }) => fetchArtifact<T>(file, signal),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    enabled: listed,
  });
  if (manifest.isError) return { state: "error", error: manifest.error };
  if (manifest.isPending) return { state: "loading" };
  if (!listed) return { state: "absent" };
  if (query.isError) return { state: "error", error: query.error };
  if (query.isPending) return { state: "loading" };
  return { state: "ready", data: query.data };
}
