import { renderAsync, type ResvgRenderOptions } from "@resvg/resvg-js";
import { promisify } from "node:util";
import * as zlib from "node:zlib";

const deflate = promisify(zlib.deflate);
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

type RasterBand = { width: number; height: number; pixels: Buffer };

export async function encodeOpaquePreviewPng(width: number, height: number, bands: RasterBand[]) {
  const crc32 = zlib.crc32;
  if (typeof crc32 !== "function" || !Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1 ||
      bands.some((band) => band.width !== width || band.pixels.length !== width * band.height * 4) ||
      bands.reduce((sum, band) => sum + band.height, 0) !== height) return;

  const rowBytes = width * 4;
  const scanlines = Buffer.allocUnsafe((rowBytes + 1) * height);
  let offset = 0;
  for (const { pixels } of bands) {
    // O resvg fornece RGBA pré-multiplicado. Em um fundo opaco, os valores são os do PNG.
    for (let alpha = 3; alpha < pixels.length; alpha += 4) {
      if (pixels[alpha] !== 255) return;
    }
    for (let row = 0; row < pixels.length; row += rowBytes) {
      scanlines[offset] = 0;
      pixels.copy(scanlines, offset + 1, row, row + rowBytes);
      offset += rowBytes + 1;
    }
  }

  function chunk(name: string, data: Buffer) {
    const type = Buffer.from(name, "ascii");
    const bytes = Buffer.allocUnsafe(data.length + 12);
    bytes.writeUInt32BE(data.length);
    type.copy(bytes, 4);
    data.copy(bytes, 8);
    bytes.writeUInt32BE(crc32(data, crc32(type)), data.length + 8);
    return bytes;
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6; // RGBA
  return Buffer.concat([
    signature,
    chunk("IHDR", header),
    chunk("IDAT", await deflate(scanlines, { level: 3 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export async function renderPreviewBands(width: number, height: number, bands: string[], options: ResvgRenderOptions) {
  if (typeof zlib.crc32 !== "function") return;
  const images = await Promise.all(bands.map(async (svg) => {
    const { width, height, pixels } = await renderAsync(svg, options);
    return { width, height, pixels };
  }));
  return encodeOpaquePreviewPng(width, height, images);
}
