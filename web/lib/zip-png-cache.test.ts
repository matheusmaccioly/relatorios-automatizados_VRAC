import assert from "node:assert/strict";
import test from "node:test";
import { createZipPngCache } from "./zip-png-cache";

test("solicitações concorrentes reaproveitam o mesmo PNG e falhas podem ser repetidas", async () => {
  const cache = createZipPngCache(4, 40);
  let attempts = 0;
  const rasterize = async () => {
    if (++attempts === 1) throw new Error("Falha da renderização");
    return new Uint8Array([10, 20]);
  };

  await assert.rejects(cache.get("svg", rasterize), /Falha da renderização/u);
  const [first, second] = await Promise.all([cache.get("svg", rasterize), cache.get("svg", rasterize)]);
  assert.equal(first, second);
  assert.equal(await cache.get("svg", rasterize), first);
  assert.equal(attempts, 2);
});

test("cache limita a quantidade e os bytes dos PNGs mantidos", async () => {
  const cache = createZipPngCache(2, 5);
  const render = (size: number) => async () => new Uint8Array(size);
  const first = await cache.get("primeiro", render(2));
  const second = await cache.get("segundo", render(2));
  await cache.get("terceiro", render(1));
  assert.equal(await cache.get("segundo", render(2)), second);
  const reloaded = await cache.get("primeiro", render(2));
  assert.notEqual(reloaded, first);

  await cache.get("grande", render(4));
  assert.notEqual(await cache.get("primeiro", render(2)), reloaded);
  const oversized = await cache.get("muito-grande", render(6));
  assert.notEqual(await cache.get("muito-grande", render(6)), oversized);
});
