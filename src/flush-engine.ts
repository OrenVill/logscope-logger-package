import type { LogBuffer } from "./buffer.js";
import type { BatchTransport } from "./transport.js";
import { detectRuntime } from "./runtime.js";

export interface FlushEngineOptions {
  buffer: LogBuffer;
  transport: BatchTransport;
  batchSize: number;
  flushIntervalMs: number;
  onPageHide?: () => void;
}

export class FlushEngine {
  private timer: ReturnType<typeof setInterval> | undefined;
  private chain: Promise<void> = Promise.resolve();
  private pageHideHandler: (() => void) | undefined;
  private readonly sigHandlers: Array<{ sig: NodeJS.Signals; fn: () => void }> =
    [];
  private beforeExitHandler: (() => void) | undefined;

  constructor(private readonly opts: FlushEngineOptions) {}

  start(): void {
    this.timer = setInterval(() => {
      this.scheduleFlush();
    }, this.opts.flushIntervalMs);

    if (detectRuntime() === "browser" && this.opts.onPageHide) {
      const handler = () => {
        this.opts.onPageHide?.();
      };
      this.pageHideHandler = handler;
      globalThis.addEventListener?.("pagehide", handler);
    }

    if (detectRuntime() === "node") {
      this.beforeExitHandler = () => {
        void this.flushAll();
      };
      process.once("beforeExit", this.beforeExitHandler);

      for (const sig of ["SIGINT", "SIGTERM"] as const) {
        const fn = () => {
          void this.flushAll()
            .catch(() => {})
            .finally(() => {
              process.exit(0);
            });
        };
        process.once(sig, fn);
        this.sigHandlers.push({ sig, fn });
      }
    }
  }

  /** Stops timers and unload hooks; does not remove process signal listeners. */
  stopTimers(): void {
    if (this.timer !== undefined) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    if (this.pageHideHandler !== undefined) {
      globalThis.removeEventListener?.("pagehide", this.pageHideHandler);
      this.pageHideHandler = undefined;
    }
  }

  destroy(): void {
    this.stopTimers();
    if (detectRuntime() === "node" && typeof process !== "undefined") {
      if (this.beforeExitHandler) {
        process.off("beforeExit", this.beforeExitHandler);
        this.beforeExitHandler = undefined;
      }
      for (const { sig, fn } of this.sigHandlers) {
        process.off(sig, fn);
      }
    }
    this.sigHandlers.length = 0;
  }

  scheduleFlush(): void {
    this.chain = this.chain.then(() => this.runFlushTick());
  }

  /**
   * Sends all queued batches sequentially. Used for shutdown and manual flush.
   */
  async flushAll(): Promise<void> {
    await this.chain;
    this.chain = Promise.resolve();
    while (this.opts.buffer.length > 0) {
      const batch = this.opts.buffer.peekFront(this.opts.batchSize);
      await this.opts.transport.sendBatch(batch);
      this.opts.buffer.removeFront(batch.length);
    }
  }

  /**
   * One scheduled flush pass: drain while work remains (handles bursts ≥ batchSize).
   */
  private async runFlushTick(): Promise<void> {
    while (this.opts.buffer.length > 0) {
      const batch = this.opts.buffer.peekFront(this.opts.batchSize);
      await this.opts.transport.sendBatch(batch);
      this.opts.buffer.removeFront(batch.length);
    }
  }
}
