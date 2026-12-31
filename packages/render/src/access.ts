import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

export interface AccessOptions {
  /** If set, a viewer must give it as `?token=`. */
  token?: string;
  /** Host names to answer besides the local ones (`vikaki` or `vikaki:8787`): the same list as the hub's `--allow-host`. */
  allowedHosts?: string[];
}

const sha = (s: string) => createHash("sha256").update(s).digest();

/** The same rule as the hub's: only local names, so a web page cannot reach a feed through DNS rebinding. */
function localHost(req: IncomingMessage, extra: readonly string[] = []): boolean {
  const host = (req.headers.host ?? "").toLowerCase();
  const hostname = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0];
  if (["127.0.0.1", "localhost", "[::1]"].includes(hostname ?? "")) return true;
  return extra.some((e) => e === host || e === hostname);
}

/** Answer 403 or 401 and return true when the request may not have the feed: an unexpected `Host`, or a missing or wrong token. */
export function refuseUnlessAllowed(req: IncomingMessage, res: ServerResponse, o: AccessOptions): boolean {
  if (!localHost(req, o.allowedHosts)) {
    res.writeHead(403).end("unexpected Host header");
    return true;
  }
  if (o.token !== undefined) {
    const given = new URL(req.url ?? "/", "http://localhost").searchParams.get("token");
    if (given === null || !timingSafeEqual(sha(given), sha(o.token))) {
      res.writeHead(401).end("a token is required: add ?token=...");
      return true;
    }
  }
  return false;
}
