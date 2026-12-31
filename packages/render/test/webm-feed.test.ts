import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { WebmFeed } from "../src/webm-feed.ts";

// Stand-ins for a recording: a header, then clusters. A real Cluster starts with the id 1F 43 B6 75, which is all the feed looks for.
const HEADER = Buffer.from("EBML-HEADER-TRACKS");
const CLUSTER_ID = [0x1f, 0x43, 0xb6, 0x75];
const cluster = (tag: string) => Buffer.concat([Buffer.from(CLUSTER_ID), Buffer.from(`:${tag}`)]);
const blocks = (tag: string) => Buffer.from(`blocks-${tag}`); // the middle of a cluster: no id

let server: Server | undefined;
let feed: WebmFeed | undefined;
afterEach(async () => {
  feed?.close();
  await new Promise<void>((ok) => (server ? server.close(() => ok()) : ok()));
  server = undefined;
  feed = undefined;
});

async function serve(options: ConstructorParameters<typeof WebmFeed>[0] = {}) {
  feed = new WebmFeed(options);
  server = createServer((req, res) => (new URL(req.url ?? "/", "http://x").pathname === "/stream.webm" ? feed!.handle(req, res) : res.writeHead(404).end()));
  await new Promise<void>((ok) => server!.listen(0, "127.0.0.1", ok));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/stream.webm`;
}

/** Connect, and return what has arrived so far on demand. */
function watch(url: string, headers: Record<string, string> = {}) {
  let buf = Buffer.alloc(0);
  let status = 0;
  let type = "";
  const req = request(url, { headers }, (res) => {
    status = res.statusCode ?? 0;
    type = String(res.headers["content-type"]);
    res.on("data", (c: Buffer) => (buf = Buffer.concat([buf, c])));
  });
  req.on("error", () => {});
  req.end();
  const until = async (pred: () => boolean) => {
    for (let i = 0; i < 100 && !pred(); i++) await new Promise((r) => setTimeout(r, 10));
  };
  return { text: () => buf.toString("latin1"), status: () => status, type: () => type, until, stop: () => req.destroy() };
}

describe("WebmFeed (VIK-171)", () => {
  it("gives a viewer the header, then the stream from its first cluster", async () => {
    const url = await serve();
    const v = watch(url);
    await v.until(() => v.status() === 200);
    feed!.push(Buffer.concat([HEADER, cluster("one")])); // header and first cluster in one chunk, as the recorder makes them
    feed!.push(blocks("a"));
    await v.until(() => v.text().includes("blocks-a"));
    expect(v.type()).toBe("video/webm");
    const t = v.text();
    expect(t.startsWith("EBML-HEADER-TRACKS")).toBe(true);
    expect(t.indexOf("EBML-HEADER-TRACKS")).toBeLessThan(t.indexOf(":one"));
    expect(t.indexOf(":one")).toBeLessThan(t.indexOf("blocks-a"));
    v.stop();
  });

  it("holds a late viewer until a cluster starts, so it never begins mid-cluster", async () => {
    const url = await serve();
    feed!.push(Buffer.concat([HEADER, cluster("one")]));
    feed!.push(blocks("a"));
    const late = watch(url);
    await late.until(() => late.status() === 200);
    feed!.push(blocks("b")); // mid-cluster: the late viewer must not get this
    await new Promise((r) => setTimeout(r, 50));
    expect(late.text()).toBe("");
    feed!.push(Buffer.concat([blocks("c"), cluster("two")])); // a cluster starts partway into this chunk
    await late.until(() => late.text().includes(":two"));
    const t = late.text();
    expect(t.startsWith("EBML-HEADER-TRACKS")).toBe(true);
    expect(t).not.toContain("blocks-b");
    expect(t).not.toContain("blocks-c"); // what came before the cluster id in that chunk is left out
    expect(t.indexOf(":two")).toBeGreaterThan(t.indexOf("EBML-HEADER-TRACKS"));
    late.stop();
  });

  it("collects a header that arrives in pieces", async () => {
    const url = await serve();
    const v = watch(url);
    await v.until(() => v.status() === 200);
    feed!.push(Buffer.from("EBML-"));
    feed!.push(Buffer.concat([Buffer.from("HEADER-TRACKS"), cluster("one")]));
    await v.until(() => v.text().includes(":one"));
    expect(v.text().startsWith("EBML-HEADER-TRACKS")).toBe(true);
    v.stop();
  });

  it("refuses an unexpected Host, and a missing or wrong token", async () => {
    const url = await serve({ token: "s3cret" });
    const base = url.replace("/stream.webm", "");
    const status = async (u: string, headers: Record<string, string> = {}) => {
      const w = watch(u, headers);
      await w.until(() => w.status() !== 0);
      w.stop();
      return w.status();
    };
    expect(await status(`${base}/stream.webm`)).toBe(401);
    expect(await status(`${base}/stream.webm?token=nope`)).toBe(401);
    expect(await status(`${base}/stream.webm?token=s3cret`, { host: "evil.example" })).toBe(403);
    expect(await status(`${base}/stream.webm?token=s3cret`)).toBe(200);
  });

  it("counts its viewers and forgets one that leaves", async () => {
    const url = await serve();
    const v = watch(url);
    await v.until(() => feed!.viewers === 1);
    expect(feed!.viewers).toBe(1);
    v.stop();
    await v.until(() => feed!.viewers === 0);
    expect(feed!.viewers).toBe(0);
  });
});
