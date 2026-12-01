import assert from "node:assert/strict";
import test from "node:test";
import * as zlib from "node:zlib";
import { encodeOpaquePreviewPng } from "./report-preview-png";

test("o PNG da prévia preserva a ordem e os pixels das faixas", { skip: typeof zlib.crc32 !== "function" }, async () => {
  const first = Buffer.from([10, 20, 30, 255, 1, 2, 3, 255]);
  const second = Buffer.from([0, 0, 0, 255, 252, 253, 254, 255]);
  const png = await encodeOpaquePreviewPng(2, 2, [
    { width: 2, height: 1, pixels: first },
    { width: 2, height: 1, pixels: second },
  ]);
  assert.ok(png);
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const chunks = new Map<string, Buffer>();
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + length);
    assert.equal(png.readUInt32BE(offset + 8 + length), zlib.crc32(data, zlib.crc32(type)));
    chunks.set(type.toString("ascii"), data);
    offset += 12 + length;
  }
  assert.deepEqual([...chunks.keys()], ["IHDR", "IDAT", "IEND"]);
  assert.deepEqual(chunks.get("IHDR"), Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0]));
  assert.deepEqual(zlib.inflateSync(chunks.get("IDAT")!), Buffer.concat([
    Buffer.from([0]), first, Buffer.from([0]), second,
  ]));
});

test("a codificação rápida recusa transparência e faixas incompletas", async () => {
  const bytes = Buffer.from([8, 9, 10, 128]);
  assert.equal(await encodeOpaquePreviewPng(1, 1, [{ width: 1, height: 1, pixels: bytes }]), undefined);
  assert.equal(await encodeOpaquePreviewPng(1, 2, [{ width: 1, height: 1, pixels: bytes }]), undefined);
});
