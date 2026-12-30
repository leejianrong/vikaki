// VIK-161 spike: render the Rocketbox guest in headless Chromium (software WebGL).
// usage: ROCKETBOX_DIR=/path/to/dir-with-fbx-and-tga node spikes/realistic-cg/run.mjs <outdir> [query ...]   e.g. "shot=face&v=aa"
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, extname, dirname } from "node:path";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const dirs = { "/three/": join(root, "packages/engine/node_modules/three/"), "/asset/": process.env.ROCKETBOX_DIR, "/": here + "/" };
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript" };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  const prefix = Object.keys(dirs).find((p) => p !== "/" && path.startsWith(p)) ?? "/";
  try {
    const file = path.slice(prefix.length) || "index.html";
    const body = await readFile(join(dirs[prefix], file));
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const [outdir, ...queries] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const [i, qs] of (queries.length ? queries : [""]).entries()) {
    const page = await browser.newPage({ viewport: { width: 800, height: 900 } });
    page.on("console", (m) => console.log("page:", m.text()));
    page.on("pageerror", (e) => console.error("pageerror:", e.message));
    await page.goto(`http://127.0.0.1:${port}/?${qs}`);
    await page.waitForFunction(() => window.__spike?.ready, null, { timeout: 60000 });
    if (i === 0) console.log(JSON.stringify(await page.evaluate(() => ({ info: window.__spike.info, size: window.__spike.size, sample: window.__spike.sample, cam: window.__spike.camera, ctr: window.__spike.ctr, seat: window.__spike.seatDebug, hands: window.__spike.hands })), null, 1));
    const out = join(outdir, `shot-${i}-${qs.replace(/[^\w]+/g, "_") || "default"}.png`);
    await page.screenshot({ path: out });
    console.log("wrote", out);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
