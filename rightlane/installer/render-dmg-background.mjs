// Renders Right Lane's disk image background: Zephium's own sky and quiet
// arrow (as upstream's frame/scripts/render-installer-art.mjs draws them),
// with the Right Lane wordmark in place of Zephium's.
//
// Run from the repository root after changing the wordmark or the sky:
//   node rightlane/installer/render-dmg-background.mjs
// Needs only Node and the frame's Playwright Chromium. The result is committed, and
// rightlane/tauri.rightlane.json points the DMG at it.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
// Playwright as the frame installs it (cd frame && pnpm install).
const { chromium } = createRequire(at("../../frame/package.json"))("playwright");

// The window and icon centres match bundle.macOS.dmg in desktop/tauri.macos.conf.json.
const DMG = { width: 660, height: 400, icons: 156, app: 205, folder: 455 };
const HORIZON = 300;

/** The baked sky's size and horizon, as frame/src/shared/sky/place.ts has them. */
const PICTURE = { width: 3344, height: 1882, horizon: 0.69 };
const scale = Math.max(DMG.width / PICTURE.width, HORIZON / (PICTURE.horizon * PICTURE.height));
const sky = {
  w: PICTURE.width * scale,
  h: PICTURE.height * scale,
};
sky.x = (DMG.width - sky.w) / 2;
sky.y = HORIZON - PICTURE.horizon * sky.h;

const skyUrl = pathToFileURL(at("../../frame/src/shared/sky/assets/sky-day.avif")).href;
const wordmark = readFileSync(at("wordmark.svg"), "utf8")
  .replace("<svg ", '<svg class="name" fill="rgb(255 255 255 / 94%)" ');

// The wordmark: 200 px wide, centred, its top at 34 px.
const NAME = { width: 200, top: 34 };

const html = `<!doctype html><meta charset="utf-8"><style>
  html, body { margin: 0; width: ${DMG.width}px; height: ${DMG.height}px; overflow: hidden; background: #f7f7f8; }
  .sky { position: absolute; left: ${sky.x}px; top: ${sky.y}px; width: ${sky.w}px; height: ${sky.h}px; }
  svg { position: absolute; overflow: visible; }
  .name { left: ${(DMG.width - NAME.width) / 2}px; top: ${NAME.top}px; width: ${NAME.width}px; height: auto;
    filter: drop-shadow(0 1px 10px rgb(18 48 112 / 22%)); }
</style>
<img class="sky" src="${skyUrl}" alt="">
${wordmark}
<svg style="left:0;top:0;width:${DMG.width}px;height:${DMG.height}px;
    filter:drop-shadow(0 1px 8px rgb(18 48 112 / 24%))"
  viewBox="0 0 ${DMG.width} ${DMG.height}" fill="none" stroke="rgb(255 255 255 / 88%)"
  stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">
  <path d="M${DMG.app + 84} ${DMG.icons} H${DMG.folder - 84}"/>
  <path d="M${DMG.folder - 92} ${DMG.icons - 8} L${DMG.folder - 84} ${DMG.icons} L${DMG.folder - 92} ${DMG.icons + 8}"/>
</svg>`;

const scratch = mkdtempSync(join(tmpdir(), "rightlane-installer-"));
const browser = await chromium.launch();
try {
  const page = join(scratch, "dmg.html");
  writeFileSync(page, html);
  // Drawn at twice its size and marked 144 dpi, so Finder shows it at the
  // window's size and sharp on a Retina display.
  const context = await browser.newContext({
    viewport: { width: DMG.width, height: DMG.height },
    deviceScaleFactor: 2,
  });
  const tab = await context.newPage();
  await tab.goto(pathToFileURL(page).href);
  await tab.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  const jpeg = await tab.screenshot({ type: "jpeg", quality: 92 });
  writeFileSync(at("dmg-background.jpg"), markDpi(jpeg, 144));
} finally {
  await browser.close();
  rmSync(scratch, { recursive: true });
}

/** Sets a JPEG's JFIF density, adding the JFIF header if it has none. */
function markDpi(jpeg, dpi) {
  const jfif = Buffer.from([
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
    0x01, dpi >> 8, dpi & 0xff, dpi >> 8, dpi & 0xff, 0x00, 0x00,
  ]);
  const hasJfif = jpeg[2] === 0xff && jpeg[3] === 0xe0 && jpeg.toString("latin1", 6, 10) === "JFIF";
  const rest = hasJfif ? jpeg.subarray(4 + jpeg.readUInt16BE(4)) : jpeg.subarray(2);
  return Buffer.concat([jpeg.subarray(0, 2), jfif, rest]);
}
