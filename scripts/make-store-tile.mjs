// The Chrome Web Store small promo tile, 440x280 JPEG (no alpha), from the Vikaki logo and the Fredoka font (VIK-152).
// usage: node scripts/make-store-tile.mjs
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const logo = readFileSync(resolve(root, "packages/extension/icons/icon.svg"), "utf8");
const font = pathToFileURL(resolve(root, "packages/engine/public/fonts/Fredoka.ttf")).href;
const html = `<style>
@font-face{font-family:Fredoka;src:url("${font}");font-weight:300 700}
html,body{margin:0}
body{width:440px;height:280px;background:#fff6dc;display:flex;align-items:center;gap:24px;padding:0 30px;box-sizing:border-box;font-family:Fredoka,sans-serif;color:#2b2f3a}
svg{width:150px;height:150px;flex:none}
h1{margin:0;font-size:44px;line-height:1;font-weight:700}
p{margin:12px 0 0;font-size:19px;line-height:1.25;font-weight:500}
</style>${logo}<div><h1>Vikaki<br>Avatar Camera</h1><p>Be a cartoon in your meeting</p></div>`;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 440, height: 280 } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  const out = resolve(root, "packages/extension/store/promo-tile-440x280.jpg");
  await page.screenshot({ path: out, type: "jpeg", quality: 95 });
  console.log("wrote", out);
} finally {
  await browser.close();
}
