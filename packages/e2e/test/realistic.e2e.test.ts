import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadPersonas, startServer, type RunningServer } from "@vikaki/server";
import { FakeTts } from "@vikaki/tts";
import { GUEST_MORPHS, tinyGuestGlb } from "./tiny-guest.ts";

const staticDir = fileURLToPath(new URL("../../engine/dist", import.meta.url));
let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
});
afterAll(async () => {
  await browser?.close();
});

describe("a realistic persona on the avatar page (VIK-169)", () => {
  it("loads from the hub, is seated, and the mouth shapes reach its morph targets", { timeout: 90_000, tags: ["smoke"] }, async () => {
    const dir = await mkdtemp(join(tmpdir(), "vikaki-realistic-e2e-"));
    await writeFile(join(dir, "guest.glb"), tinyGuestGlb());
    await writeFile(join(dir, "personas.yaml"), "personas:\n  guest:\n    avatar: guest.glb\n    rig: rocketbox\n");
    let server: RunningServer | undefined;
    try {
      server = await startServer({ staticDir, personas: await loadPersonas(join(dir, "personas.yaml")), speech: { tts: new FakeTts({ sampleRate: 16000, msPerChar: 5, chunkMs: 100 }) } });
      const page = await browser.newPage({ viewport: { width: 480, height: 600 } });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${server.url}?persona=guest&seat=1&frame=body&still=1`);
      await page.waitForFunction(() => window.__vikaki?.ready === true, null, { timeout: 30_000 });
      expect(await page.evaluate(() => window.__vikaki!.avatarUrl)).toBe("/avatar/personas/guest.glb");
      expect(await page.evaluate(() => window.__vikaki!.avatarKind)).toBe("realistic");
      await page.evaluate(() => window.__vikaki!.setVisemes({ aa: 1 }));
      const jaw = await page.waitForFunction(
        (name) => {
          const scene = (window.__vikaki!.avatar as { scene: { traverse(f: (o: unknown) => void): void } }).scene;
          let v = 0;
          scene.traverse((o) => {
            const m = o as { morphTargetDictionary?: Record<string, number>; morphTargetInfluences?: number[] };
            const i = m.morphTargetDictionary?.[name];
            if (i !== undefined) v = m.morphTargetInfluences![i]!;
          });
          return v > 0.3 ? v : false;
        },
        GUEST_MORPHS[0]!,
        { timeout: 10_000 },
      );
      expect(await jaw.jsonValue()).toBeGreaterThan(0.3);
      expect(errors).toEqual([]);
    } finally {
      await server?.close();
    }
  });
});
