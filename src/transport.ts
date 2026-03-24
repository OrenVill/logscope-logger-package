import type { LogEvent } from "./types.js";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export interface BatchTransportOptions {
  endpoint: string;
  /** Initial backoff in ms; doubles until capped */
  initialBackoffMs?: number;
  /** Max delay between retries (~30s per spec) */
  maxBackoffMs?: number;
}

/**
 * POST `{ events }` to the batch endpoint. Retries with exponential backoff until success.
 * Does not throw on persistent failure — loops with capped delay (spec: keep trying, max ~30s between attempts).
 */
export function createBatchTransport(options: BatchTransportOptions) {
  const initial = options.initialBackoffMs ?? 1000;
  const maxDelay = options.maxBackoffMs ?? 30_000;

  return {
    async sendBatch(events: LogEvent[]): Promise<void> {
      if (events.length === 0) return;
      let backoff = initial;
      for (;;) {
        try {
          const body = JSON.stringify({ events });
          const res = await fetch(options.endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
            keepalive: true,
          });
          if (res.ok) {
            return;
          }
          throw new Error(`Log batch rejected: ${res.status}`);
        } catch {
          const wait = Math.min(backoff, maxDelay);
          await sleep(wait);
          backoff = Math.min(backoff * 2, maxDelay);
        }
      }
    },

    /**
     * Best-effort unload delivery (browser). Returns false if nothing sent.
     */
    sendBeaconBatch(events: LogEvent[]): boolean {
      if (events.length === 0) return false;
      const nav = globalThis.navigator;
      if (!nav?.sendBeacon) return false;
      const blob = new Blob([JSON.stringify({ events })], {
        type: "application/json",
      });
      return nav.sendBeacon(options.endpoint, blob);
    },
  };
}

export type BatchTransport = ReturnType<typeof createBatchTransport>;
