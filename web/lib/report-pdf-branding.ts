import "server-only";

import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

const logoFile = "_puc_rio-H_mono_abr_rgb_23-10-18.png";
type PreparedLogo = { width: number; height: number; color: Buffer; alpha: Buffer };
let cachedLogo: { version: string; value: Promise<PreparedLogo | undefined> } | undefined;

async function readPreparedLogo(source: string, packet: string): Promise<PreparedLogo | undefined> {
  const [bytes, json] = await Promise.all([readFile(source), readFile(packet, "utf8")]);
  const logo = JSON.parse(json);
  if (!logo || logo.sourceHash !== createHash("sha256").update(bytes).digest("hex") ||
      logo.width !== bytes.readUInt32BE(16) || logo.height !== bytes.readUInt32BE(20) ||
      typeof logo.color !== "string" || typeof logo.alpha !== "string") return;
  const color = Buffer.from(logo.color, "base64");
  const alpha = Buffer.from(logo.alpha, "base64");
  if (color.length && alpha.length) return { width: logo.width, height: logo.height, color, alpha };
}

async function preparedLogo(source: string) {
  const packet = `${source}.pdf.json`;
  const files = await Promise.all([stat(source, { bigint: true }), stat(packet, { bigint: true })]);
  const version = [source, ...files.map(({ dev, ino, size, mtimeNs, ctimeNs }) => [dev, ino, size, mtimeNs, ctimeNs].join(":"))].join("|");
  if (cachedLogo?.version !== version) {
    cachedLogo = { version, value: readPreparedLogo(source, packet).catch(() => undefined) };
  }
  return cachedLogo.value;
}

export async function drawPdfLogo(doc: PDFKit.PDFDocument) {
  const source = join(process.cwd(), "public", "vrac", "branding", logoFile);
  const logo = await preparedLogo(source).catch(() => undefined);
  const x = 620;
  const y = 138;
  const fit: [number, number] = [245, 104];
  if (!logo) {
    doc.image(source, x, y, { fit, valign: "center" });
    return;
  }
  const dimensions = {
    Type: "XObject", Subtype: "Image", BitsPerComponent: 8,
    Width: logo.width, Height: logo.height, Filter: "FlateDecode",
  };
  const mask = doc.ref({ ...dimensions, ColorSpace: "DeviceGray", Decode: [0, 1] });
  mask.end(logo.alpha);
  const image = doc.ref({ ...dimensions, ColorSpace: "DeviceRGB", SMask: mask });
  image.end(logo.color);
  doc.page.xobjects.CoverLogo = image;

  const ratio = logo.width / logo.height;
  const wider = ratio > fit[0] / fit[1];
  const width = wider ? fit[0] : fit[1] * ratio;
  const height = wider ? fit[0] / ratio : fit[1];
  doc.save().transform(width, 0, 0, -height, x, y + (fit[1] + height) / 2);
  doc.addContent("/CoverLogo Do").restore();
}
