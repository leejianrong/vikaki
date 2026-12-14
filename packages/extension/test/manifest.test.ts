import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(readFileSync(fileURLToPath(new URL("../manifest.json", import.meta.url)), "utf8"));

const SITES = [
  "https://meet.google.com/*",
  "https://teams.microsoft.com/*",
  "https://teams.live.com/*",
  "https://zoom.us/wc/*",
  "https://app.zoom.us/wc/*",
];

describe("manifest match patterns", () => {
  for (const [i, script] of manifest.content_scripts.entries()) {
    it(`content script ${i} (${script.js[0]}) matches every supported site`, () => {
      expect(script.matches).toEqual(expect.arrayContaining(SITES));
    });
  }

  it("web_accessible_resources use origin-wide patterns only (one bad entry stops the extension loading)", () => {
    for (const entry of manifest.web_accessible_resources) {
      for (const m of entry.matches) expect(m).toMatch(/^https:\/\/[^/]+\/\*$/);
    }
  });

  it("web_accessible_resources cover the same hosts as the content scripts", () => {
    const hosts = (patterns: string[]) => new Set(patterns.map((p) => new URL(p.replace("*", "x")).host));
    const scriptHosts = hosts(manifest.content_scripts[0].matches);
    for (const entry of manifest.web_accessible_resources) expect(hosts(entry.matches)).toEqual(scriptHosts);
  });
});

describe("store requirements (VIK-152)", () => {
  it("declares the 16, 32, 48 and 128 px icons and the files exist", () => {
    expect(Object.keys(manifest.icons ?? {}).sort()).toEqual(["128", "16", "32", "48"]);
    for (const path of Object.values(manifest.icons) as string[]) {
      expect(existsSync(fileURLToPath(new URL(`../${path}`, import.meta.url))), path).toBe(true);
    }
  });

  it("asks for no API permissions: the host patterns of the content scripts are the whole of what it needs", () => {
    expect(manifest.permissions).toBeUndefined();
    expect(manifest.host_permissions).toBeUndefined();
  });

  it("has a description within the store's 132 characters", () => {
    expect(manifest.description.length).toBeLessThanOrEqual(132);
  });
});
