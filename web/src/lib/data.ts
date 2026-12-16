import { useQuery, type UseQueryResult } from "@tanstack/react-query";

/**
 * Every number on screen comes from a versioned result artifact written by the pipeline
 * (`uv run python -m lab.export.web`). Static hosting serves them from public/data/v1; a server
 * deployment can point VITE_DATA_URL at the FastAPI artifact endpoint instead.
 */
export const DATA_URL: string =
  (import.meta.env.VITE_DATA_URL as string | undefined) ?? `${import.meta.env.BASE_URL}data/v1/`;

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
