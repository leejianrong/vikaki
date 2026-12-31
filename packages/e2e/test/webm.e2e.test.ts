import { execFile } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { make, PROTOCOL_VERSION } from "@vikaki/protocol";
import { HeadlessRenderer, WebmFeed } from "@vikaki/render";
import { startServer, type RunningServer } from "@vikaki/server";
import { FakeTts } from "@vikaki/tts";

const run = promisify(execFile);
const staticDir = fileURLToPath(new URL("../../engine/dist", import.meta.url));
const hasFfmpeg = await run("ffprobe", ["-version"]).then(() => true, () => false);

let server: RunningServer | undefined;
let renderer: HeadlessRenderer | undefined;
let feed: WebmFeed | undefined;
let ws: WebSocket | undefined;
afterEach(async () => {
  ws?.terminate();
  feed?.close();
  await renderer?.close().catch(() => {});
  await server?.close();
  ws = renderer = server = feed = undefined;
});

/** Read the feed for `ms`, and return what arrived. */
function record(url: string, ms: number): Promise<Buffer> {
  return new Promise((ok, fail) => {
    const parts: Buffer[] = [];
    const req = request(url, (res) => {
      res.on("data", (c: Buffer) => parts.push(c));
      setTimeout(() => (req.destroy(), ok(Buffer.concat(parts))), ms);
    });
    req.on("error", (e) => (parts.length ? ok(Buffer.concat(parts)) : fail(e)));
    req.end();
  });
}

describe("the WebM feed with sound (VIK-171)", () => {
  it.skipIf(!hasFfmpeg)("carries a picture and a voice that start together, and the voice is not silence", { timeout: 180_000 }, async () => {
    const f = (feed = new WebmFeed());
    server = await startServer({ staticDir, speech: { tts: new FakeTts({ sampleRate: 16000, msPerChar: 60, chunkMs: 100 }) }, routes: { "/stream.webm": (q, r) => f.handle(q, r) } });
    renderer = await HeadlessRenderer.launch({ pageUrl: server.url, size: { width: 480, height: 270 }, query: { bg: "fff1e8", seed: "3" }, onCaptureChunk: (c) => f.push(c), captureFps: 15 });
    ws = new WebSocket(server.wsUrl);
    await new Promise((ok, fail) => (ws!.once("open", ok), ws!.once("error", fail)));
    ws.send(JSON.stringify(make("hello", { role: "driver" })));
    const say = (id: string) => ws!.send(JSON.stringify({ protocol_version: PROTOCOL_VERSION, type: "utterance", seat_id: "seat-1", utterance_id: id, text: "Hello there, this is the guest speaking to you on the record." }));
    const base = server.url.replace(/\/avatar$/, "");
    const recording = record(`${base}/stream.webm`, 14_000);
    for (const [i, delay] of [3000, 6000].entries()) setTimeout(() => say(`u${i}`), delay);
    const file = join(await mkdtemp(join(tmpdir(), "vikaki-webm-")), "feed.webm");
    await writeFile(file, await recording);

    const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,start_time", "-of", "json", file]);
    const streams = JSON.parse(stdout).streams as { codec_type: string; codec_name: string; start_time?: string }[];
    const video = streams.find((s) => s.codec_type === "video");
    const audio = streams.find((s) => s.codec_type === "audio");
    expect(video?.codec_name).toBe("vp8");
    expect(audio?.codec_name).toBe("opus");
    const offset = Math.abs(Number(video!.start_time ?? 0) - Number(audio!.start_time ?? 0));
    // Both tracks are stamped on one clock and a player lines them up by it, so a start offset is not drift: it is the first frame arriving after the
    // first sound (software WebGL on 2 cores took 0.11 s). A feed whose tracks came from different clocks would be seconds apart.
    expect(offset, `video starts ${video!.start_time}, audio ${audio!.start_time}`).toBeLessThan(0.3);

    const vol = await run("ffmpeg", ["-v", "info", "-i", file, "-af", "volumedetect", "-vn", "-f", "null", "-"]).catch((e) => e);
    const max = Number(/max_volume: (-?[\d.]+) dB/.exec(String(vol.stderr))?.[1] ?? NaN);
    expect(max, "the loudest the voice gets in the recording, in dB").toBeGreaterThan(-40);
  });
});
