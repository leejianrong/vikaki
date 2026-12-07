// Renders packages/extension/icons/icon.svg (the Vikaki logo from the landing page card (design/brand/svg/vikaki-icon.svg in the landing-page repo), copied as is) to the PNG sizes Chrome wants (VIK-152).
// usage: node scripts/make-extension-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../packages/extension/icons");
const svg = readFileSync(resolve(dir, "icon.svg"), "utf8");
const browser = await chromium.launch();
try {
  for (const size of [16, 32, 48, 128]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    writeFileSync(resolve(dir, `icon-${size}.png`), await page.screenshot({ omitBackground: true }));
    await page.close();
    console.log("wrote", `icon-${size}.png`);
  }
} finally {
  await browser.close();
}
