import assert from "node:assert/strict";
import { mkdtemp, readFile, rename, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createFileScopeCache, createVersionedScopeCache, processFileScopeCache, processVersionedScopeCache } from "./file-scope-cache";

async function samplePaths(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "vrac-cache-test-"));
  const path = join(directory, "sample.json");
  const other = join(directory, "other.json");
  t.after(async () => {
    for (const file of [path, other]) {
      await unlink(file).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
    await rmdir(directory);
  });
  return { path, other };
}

type Sample = { count: number };
const readSample = async (path: string): Promise<Sample> => JSON.parse(await readFile(path, "utf8"));
const resolve = (scope: string) => () => ({ key: scope, scope });

test("requests for a scope share the read and calculation, with a bounded cache", async (t) => {
  const { path } = await samplePaths(t);
  await writeFile(path, '{"count":10}');
  let reads = 0;
  const cache = createFileScopeCache<Sample, number>(async (file) => {
    reads += 1;
    return readSample(file);
  }, 2);
  const calculate = t.mock.fn(({ count }: Sample) => count);
  const get = (scope: string) => cache.get(path, resolve(scope), calculate);

  assert.deepEqual(await Promise.all([get("ADM"), get("ADM"), get("ECO")]), [10, 10, 10]);
  assert.equal(reads, 1);
  assert.equal(calculate.mock.callCount(), 2);
  await get("ADM");
  await get("IND");
  await get("ADM");
  assert.equal(calculate.mock.callCount(), 3);
  await get("ECO");
  assert.equal(calculate.mock.callCount(), 4);
  assert.equal(reads, 1);
});

test("a changed or missing file never returns a previous result and the cache can recover", async (t) => {
  const { path, other } = await samplePaths(t);
  const cache = createFileScopeCache<Sample, number>(readSample);
  const get = (file = path) => cache.get(file, resolve("ADM"), ({ count }) => count);

  await writeFile(path, '{"count":10}');
  assert.equal(await get(), 10);
  await writeFile(other, '{"count":20}');
  await rename(other, path);
  assert.equal(await get(), 20);
  await writeFile(path, '{"count":200}');
  assert.equal(await get(), 200);
  await writeFile(path, "inválido");
  await assert.rejects(get(), SyntaxError);
  await unlink(path);
  await assert.rejects(get(), { code: "ENOENT" });
  await writeFile(path, '{"count":30}');
  assert.equal(await get(), 30);
  await writeFile(other, '{"count":50}');
  assert.equal(await get(other), 50);
  assert.equal(await get(), 30);
});

test("a file replaced during a read is retried before a result is calculated", async (t) => {
  const { path, other } = await samplePaths(t);
  await writeFile(path, '{"count":10}');
  await writeFile(other, '{"count":20}');
  let reads = 0;
  const cache = createFileScopeCache<Sample, number>(async (file) => {
    const sample = await readSample(file);
    reads += 1;
    if (reads === 1) await rename(other, path);
    return sample;
  });
  const calculate = t.mock.fn(({ count }: Sample) => count);
  assert.equal(await cache.get(path, resolve("ADM"), calculate), 20);
  assert.equal(reads, 2);
  assert.equal(calculate.mock.callCount(), 1);
});

test("entry points in the process get the same analysis cache", () => {
  const analyses = ["students", "scholarships", "payments", "workload", "history", "functions", "overview", "comparison"] as const;
  const caches = analyses.map((name) => processFileScopeCache<Sample, number>(name, readSample));
  assert.equal(new Set(caches).size, analyses.length);
  for (const [index, name] of analyses.entries()) {
    assert.equal(processFileScopeCache<Sample, number>(name, readSample), caches[index]);
  }
  const prepare = (sample: Sample) => sample;
  const overview = processVersionedScopeCache<Sample, Sample, number>("sql-overview", prepare);
  assert.equal(overview, processVersionedScopeCache<Sample, Sample, number>("sql-overview", prepare));
  assert.notEqual(overview, processVersionedScopeCache<Sample, Sample, number>("sql-comparison", prepare));
  assert.notEqual(overview, processFileScopeCache<Sample, number>("overview", readSample));
});

test("mesma fonte e recorte mantêm snapshots separados por permissão", async (t) => {
  const { path } = await samplePaths(t);
  await writeFile(path, '{"count":12}');
  const adm = processFileScopeCache<Sample, number>("overview", readSample, "ADM");
  const inf = processFileScopeCache<Sample, number>("overview", async (file) => ({
    count: (await readSample(file)).count + 10,
  }), "INF");
  assert.equal(await adm.get(path, resolve("todos"), ({ count }) => count), 12);
  assert.equal(await inf.get(path, resolve("todos"), ({ count }) => count), 22);
  assert.equal(await adm.get(path, resolve("todos"), () => 999), 12);
});

test("uma versão nova da origem invalida todos os recortes anteriores", (t) => {
  const prepare = t.mock.fn((count: number) => ({ count }));
  const compute = t.mock.fn(({ count }: Sample) => count);
  const cache = createVersionedScopeCache<number, Sample, number>(prepare);
  assert.equal(cache.get("v1", 5, resolve("ADM"), compute), 5);
  assert.equal(cache.get("v1", 5, resolve("ECO"), compute), 5);
  assert.equal(cache.get("v1", 5, resolve("ADM"), compute), 5);
  assert.equal(prepare.mock.callCount(), 1);
  assert.equal(compute.mock.callCount(), 2);
  assert.equal(cache.get("v2", 10, resolve("ADM"), compute), 10);
  assert.equal(cache.get("v2", 10, resolve("ECO"), compute), 10);
  assert.equal(prepare.mock.callCount(), 2);
  assert.equal(compute.mock.callCount(), 4);
});
