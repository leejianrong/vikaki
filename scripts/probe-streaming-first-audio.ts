// Dev helper (VIK-164): how long from the FIRST streamed token of an LLM reply to the first sound, with the real voice. A fake LLM sends
// word deltas at a steady rate (default 25 words/s, about 35 tokens/s), the hub chunks them into sentences, the voice speaks the first one.
// Copied from probe-first-audio.ts (VIK-116), which times whole lines. It times two things for lines of several
// lengths, a few times each: the engine alone (`synthesize` to its first chunk), and the whole hub path (a driver sends an utterance, a viewer
// receives the first `audio` message with samples). The gap is the pipeline's own cost; the playing page adds a few ms more.
// Needs `make install-voice`. Run it when the machine is quiet: other work on the CPU inflates every number.
//   pnpm exec tsx scripts/probe-streaming-first-audio.ts [--runs 3] [--wps 25] [--dtype fp32|fp16|q8|q4]   (the default is what the engine would use)
import { createRequire } from "node:module";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { findVoice } from "../packages/cli/src/voice.ts";
import { make, parseMessage } from "../packages/protocol/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { chosenDtype, KokoroTts } from "../packages/tts/src/index.ts";

const WebSocket = createRequire(new URL("../packages/server/package.json", import.meta.url))("ws") as typeof import("ws").WebSocket; // `ws` is the server package's dependency

const arg = (name: string, d: number) => (process.argv.includes(name) ? Number(process.argv[process.argv.indexOf(name) + 1]) : d);
const runs = arg("--runs", 3);
const wps = arg("--wps", 25);
const LINES = [
  "Check.",
  "I call, and I like it.",
  "Hmm, that is a big bet. I will call and see.",
  "Well now, that is a lot of chips to put in the middle on a flop like this, but fine, I will call and see what you have got.",
];
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
const ms = (n: number) => `${Math.round(n)} ms`;

const t0 = performance.now();
const dtype = process.argv.includes("--dtype") ? (process.argv[process.argv.indexOf("--dtype") + 1] as "fp32" | "fp16" | "q8" | "q4") : undefined;
const tts = await KokoroTts.create({ importFrom: findVoice()!.entry, ...(dtype ? { dtype } : {}) });
console.log(`weights ${dtype ?? chosenDtype()}, cpus ${os.cpus().length}, load ${os.loadavg()[0]!.toFixed(1)}; model ready in ${ms(performance.now() - t0)}`);

const server = await startServer({ staticDir: fileURLToPath(new URL("../packages/engine/dist", import.meta.url)), speech: { tts } });
const open = (role: "viewer" | "driver") =>
  new Promise<WebSocket>((resolve, reject) => {
    const ws = new WebSocket(server.wsUrl);
    ws.once("error", reject);
    ws.once("open", () => {
      ws.send(JSON.stringify(make("hello", { role })));
      ws.once("message", () => resolve(ws)); // the welcome
    });
  });
const viewer = await open("viewer");
const driver = await open("driver");

let firstAudio: ((t: number) => void) | undefined;
let wanted = "";
viewer.on("message", (raw) => {
  const p = parseMessage(String(raw));
  if (!p.ok) return;
  const m = p.message;
  if (m.type === "audio" && m.pcm.length > 0 && m.utterance_id === wanted && firstAudio) {
    firstAudio(performance.now());
    firstAudio = undefined;
  }
  if (m.type === "audio" && m.final) viewer.send(JSON.stringify(make("speech_started", { utterance_id: m.utterance_id })), () => viewer.send(JSON.stringify(make("speech_finished", { utterance_id: m.utterance_id }))));
});

const REPLIES = [
  "That is a great question. The short answer is that it depends on what you count as a failure, and I think most people count the wrong thing. Let me explain why.",
  "Honestly, I did not expect that. When we first ran the experiment, the results looked like noise, and it took us months to see the pattern.",
];
console.log(`\nfake LLM at ${wps} words/s; first token to first audio`);
let n = 0;
for (const text of REPLIES) {
  const words = text.split(" ");
  const times: number[] = [];
  for (let i = 0; i < runs; i++) {
    const id = `s${n++}`;
    wanted = id;
    const got = new Promise<number>((r) => (firstAudio = r));
    const start = performance.now();
    for (const [k, w] of words.entries()) {
      driver.send(JSON.stringify(make("utterance", { utterance_id: id, seat_id: "s", delta: (k ? " " : "") + w, ...(k === words.length - 1 ? { final: true } : {}) })));
      await new Promise((r) => setTimeout(r, 1000 / wps));
    }
    times.push((await got) - start);
    await new Promise((r) => setTimeout(r, 4000)); // let it finish speaking
  }
  console.log(`${text.slice(0, 40).padEnd(40)}  median ${ms(median(times)).padStart(8)}   [${times.map((x) => Math.round(x)).join(", ")}]`);
}
await server.close();
await tts.close();
process.exit(0);
