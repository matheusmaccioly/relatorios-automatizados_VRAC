import { stat } from "node:fs/promises";

async function fileVersion(path: string) {
  const file = await stat(path, { bigint: true });
  if (!file.isFile()) throw new Error("Fonte fictícia inválida.");
  return [file.dev, file.ino, file.size, file.mtimeNs, file.ctimeNs].join(":");
}

function createScopeResults<Result>(capacity: number) {
  const results = new Map<string, { value: Result }>();
  return {
    get(key: string, compute: () => Result): Result {
      const previous = results.get(key);
      if (previous) {
        results.delete(key);
        results.set(key, previous);
        return previous.value;
      }
      const value = compute();
      results.set(key, { value });
      if (results.size > capacity) results.delete(results.keys().next().value!);
      return value;
    },
  };
}

type ResolveScope<Sample, Scope> = (sample: Sample) => { key: string; scope: Scope };
type ComputeScope<Sample, Scope, Result> = (sample: Sample, scope: Scope) => Result;

export function createFileScopeCache<Sample, Result>(readSample: (path: string) => Promise<Sample>, capacity = 16) {
  type Snapshot = {
    path: string;
    version: string;
    sample: Promise<{ value: Sample } | null>;
    results: ReturnType<typeof createScopeResults<Result>>;
  };
  let snapshot: Snapshot | undefined;

  async function loadSnapshot(path: string, version: string) {
    const value = await readSample(path);
    return await fileVersion(path) === version ? { value } : null;
  }

  return {
    async get<Scope>(
      path: string,
      resolve: ResolveScope<Sample, Scope>,
      compute: ComputeScope<Sample, Scope, Result>,
    ): Promise<Result> {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const version = await fileVersion(path).catch((error: unknown) => {
          if (snapshot?.path === path) snapshot = undefined;
          throw error;
        });
        if (snapshot?.path !== path || snapshot.version !== version) {
          snapshot = { path, version, sample: loadSnapshot(path, version), results: createScopeResults<Result>(capacity) };
        }
        const current = snapshot;
        const sample = await current.sample.catch((error: unknown) => {
          if (snapshot === current) snapshot = undefined;
          throw error;
        });
        if (!sample) {
          if (snapshot === current) snapshot = undefined;
          continue;
        }

        const { key, scope } = resolve(sample.value);
        return current.results.get(key, () => compute(sample.value, scope));
      }
      throw new Error("A fonte fictícia mudou durante a leitura.");
    },
  };
}

export function createVersionedScopeCache<Source, Sample, Result>(prepare: (source: Source) => Sample, capacity = 16) {
  let current: { version: string; sample: Sample; results: ReturnType<typeof createScopeResults<Result>> } | undefined;
  return {
    get<Scope>(
      version: string,
      source: Source,
      resolve: ResolveScope<Sample, Scope>,
      compute: ComputeScope<Sample, Scope, Result>,
    ): Result {
      if (current?.version !== version) {
        current = { version, sample: prepare(source), results: createScopeResults<Result>(capacity) };
      }
      const { sample, results } = current;
      const { key, scope } = resolve(sample);
      return results.get(key, () => compute(sample, scope));
    },
  };
}

type FileAnalysis = "students" | "scholarships" | "payments" | "workload" | "history" | "functions" | "overview" | "comparison";
type DatabaseAnalysis = "sql-overview" | "sql-comparison";
type CacheName = FileAnalysis | DatabaseAnalysis;
const processScope = globalThis as typeof globalThis & { vracScopeCaches?: Map<string, unknown> };

function processCache<Cache>(name: CacheName, create: () => Cache, partition = ""): Cache {
  // A página e as rotas de exportação podem executar em módulos distintos do Next.
  const caches = processScope.vracScopeCaches ??= new Map();
  const key = JSON.stringify([name, partition]);
  const previous = caches.get(key) as Cache | undefined;
  if (previous) {
    caches.delete(key);
    caches.set(key, previous);
    return previous;
  }
  const cache = create();
  caches.set(key, cache);
  if (caches.size > 64) caches.delete(caches.keys().next().value!);
  return cache;
}

export function processFileScopeCache<Sample, Result>(name: FileAnalysis, readSample: (path: string) => Promise<Sample>, partition = "") {
  return processCache(name, () => createFileScopeCache<Sample, Result>(readSample), partition);
}

export function processVersionedScopeCache<Source, Sample, Result>(name: DatabaseAnalysis, prepare: (source: Source) => Sample, partition = "") {
  return processCache(name, () => createVersionedScopeCache<Source, Sample, Result>(prepare), partition);
}
