import type { IncomingMessage, ServerResponse } from "node:http";
import { refuseUnlessAllowed, type AccessOptions } from "./access.ts";

/** The WebM element id of a Cluster: a run of blocks that starts a point a player can join at. */
const CLUSTER = Buffer.from([0x1f, 0x43, 0xb6, 0x75]);
/** A viewer this far behind (bytes waiting to be sent) is dropped instead of making the feed's memory grow. */
const MAX_BACKLOG = 8 * 1024 * 1024;

/**
 * A live WebM feed over HTTP (VP8 and Opus: picture and voice together), made from the chunks a page records of itself (`?capture=1`, VIK-171).
 * The first bytes of the recording are the header every player needs; a viewer who arrives later gets that header and then starts at the next
 * cluster, so what it sees always decodes.
 */
export class WebmFeed {
  private header = Buffer.alloc(0);
  private ready = false;
  private readonly clients = new Map<ServerResponse, { joined: boolean }>();
  /** Bytes pushed so far, and how many chunks. */
  bytes = 0;
  chunks = 0;

  constructor(private readonly o: AccessOptions = {}) {}

  get viewers(): number {
    return this.clients.size;
  }

  /** A chunk from the recorder, in order. */
  push(chunk: Buffer): void {
    this.bytes += chunk.length;
    this.chunks++;
    if (!this.ready) {
      const at = chunk.indexOf(CLUSTER);
      if (at < 0) {
        this.header = Buffer.concat([this.header, chunk]); // the header can arrive in several pieces
        return;
      }
      this.header = Buffer.concat([this.header, chunk.subarray(0, at)]);
      this.ready = true;
      chunk = chunk.subarray(at);
      for (const [res, c] of this.clients) this.join(res, c, chunk);
      return;
    }
    const at = chunk.indexOf(CLUSTER);
    for (const [res, c] of this.clients) {
      if (!c.joined) {
        if (at >= 0) this.join(res, c, chunk.subarray(at));
      } else this.write(res, chunk);
    }
  }

  private join(res: ServerResponse, c: { joined: boolean }, fromCluster: Buffer): void {
    c.joined = true;
    this.write(res, this.header);
    this.write(res, fromCluster);
  }

  private write(res: ServerResponse, data: Buffer): void {
    if (res.writableLength > MAX_BACKLOG) {
      res.destroy();
      return;
    }
    res.write(data);
  }

  /** Serve the endless stream to one viewer. */
  handle(req: IncomingMessage, res: ServerResponse): void {
    if (refuseUnlessAllowed(req, res, this.o)) return;
    res.writeHead(200, { "content-type": "video/webm", "cache-control": "no-store", connection: "close", pragma: "no-cache" });
    res.flushHeaders(); // answer 200 now, before the first cluster, so a player knows the feed is there
    this.clients.set(res, { joined: false });
    res.on("close", () => this.clients.delete(res));
  }

  /** End every viewer's stream. */
  close(): void {
    for (const res of this.clients.keys()) res.end();
    this.clients.clear();
  }
}
