import { copyFile, mkdir } from "node:fs/promises";

const source = new URL("../../static/branding/", import.meta.url);
const target = new URL("../public/vrac/branding/", import.meta.url);
const assets = [
  "_puc_rio-H_mono_abr_rgb_23-10-18.png",
  "Literata-Regular.ttf",
  "RethinkSans-Regular.ttf",
  "RethinkSans-SemiBold.ttf",
  "RethinkSans-Bold.ttf",
];

await mkdir(target, { recursive: true });
await Promise.all(assets.map((asset) => copyFile(new URL(asset, source), new URL(asset, target))));
