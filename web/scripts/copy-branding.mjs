import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { deflateSync } from "node:zlib";

const source = new URL("../../static/branding/", import.meta.url);
const target = new URL("../public/vrac/branding/", import.meta.url);
const logo = "_puc_rio-H_mono_abr_rgb_23-10-18.png";
const assets = [
  logo,
  "Literata-Regular.ttf",
  "RethinkSans-Regular.ttf",
  "RethinkSans-SemiBold.ttf",
  "RethinkSans-Bold.ttf",
];

await mkdir(target, { recursive: true });
await Promise.all(assets.map((asset) => copyFile(new URL(asset, source), new URL(asset, target))));

// Usa o mesmo decodificador de PNG do PDFKit para preparar antecipadamente
// os canais RGB e alfa em resolução original.
const requirePdfKit = createRequire(import.meta.resolve("pdfkit"));
const PNG = requirePdfKit("png-js");
const bytes = await readFile(new URL(logo, target));
const png = new PNG(bytes);
if (png.bits === 8 && png.colors === 3 && png.hasAlphaChannel) {
  const pixels = png.decodePixelsSync();
  const count = png.width * png.height;
  const color = Buffer.allocUnsafe(count * 3);
  const alpha = Buffer.allocUnsafe(count);
  for (let pixel = 0, rgb = 0, rgba = 0; pixel < count; pixel++) {
    color[rgb++] = pixels[rgba++];
    color[rgb++] = pixels[rgba++];
    color[rgb++] = pixels[rgba++];
    alpha[pixel] = pixels[rgba++];
  }
  const packet = {
    sourceHash: createHash("sha256").update(bytes).digest("hex"),
    width: png.width,
    height: png.height,
    color: deflateSync(color).toString("base64"),
    alpha: deflateSync(alpha).toString("base64"),
  };
  await writeFile(new URL(`${logo}.pdf.json`, target), JSON.stringify(packet));
}
