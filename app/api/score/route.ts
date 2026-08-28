import { buildScorecard } from "@/lib/score/scorecard";
import type { ProgressEvent } from "@/types";

// Scraping, screenshots, and the cache all need Node APIs, so pin the runtime.
export const runtime = "nodejs";
export const maxDuration = 300;

// TEMPORARY: the remax.ca hostname allowlist is lifted so lower environments can be scored.
// Restore it before this is exposed anywhere public — without a host restriction this route will
// fetch any URL it is handed, which makes it a usable SSRF pivot into whatever the server can reach.
function isScorableUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (u.protocol === "http:" || u.protocol === "https:") && u.pathname.length > 1;
  } catch {
    return false;
  }
}

function jsonError(error: string, status: number) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Streams NDJSON: one line per progress event, then a final `result` line.
 *
 * Scoring with screenshots takes ~17 seconds, which is far too long to leave a user staring at a
 * spinner. Streaming lets the client show what is actually happening, and every event corresponds
 * to a real step — nothing here is a timed animation standing in for work.
 */
export async function POST(req: Request) {
  let url: unknown;
  let withVisuals = false;
  try {
    const body = await req.json();
    url = body.url;
    withVisuals = body.withVisuals === true;
  } catch {
    return jsonError("Body must be JSON with a `url` field.", 400);
  }

  if (typeof url !== "string" || !isScorableUrl(url)) {
    return jsonError("Provide a listing URL (http or https).", 400);
  }
  const listingUrl = url;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (e: ProgressEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
        } catch {
          closed = true; // client disconnected mid-scoring
        }
      };

      try {
        const scorecard = await buildScorecard(listingUrl, withVisuals, (stage) =>
          send({ type: "stage", ...stage }),
        );
        send({ type: "result", scorecard });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown failure";
        send({ type: "error", error: `Could not score that listing: ${message}` });
      } finally {
        closed = true;
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
      // Stops proxies buffering the stream into a single response at the end.
      "x-accel-buffering": "no",
    },
  });
}
