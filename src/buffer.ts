import { areEventsIdentical } from "./normalizer.js";
import type { LogEvent } from "./types.js";

function cloneForRepeatMerge(event: LogEvent): LogEvent {
  const { repeatCount: _r, ...rest } = event;
  return { ...rest };
}

/**
 * FIFO buffer with max size (drops oldest on overflow).
 * Optional consecutive identical coalescing via `repeatCount`.
 */
export class LogBuffer {
  constructor(private maxSize: number) {}

  private items: LogEvent[] = [];

  get length(): number {
    return this.items.length;
  }

  push(event: LogEvent): void {
    const tail = this.items[this.items.length - 1];
    if (tail && areEventsIdentical(tail, event)) {
      const nextCount = (tail.repeatCount ?? 1) + 1;
      this.items[this.items.length - 1] = Object.freeze({
        ...cloneForRepeatMerge(tail),
        repeatCount: nextCount,
      });
      return;
    }

    while (this.items.length >= this.maxSize) {
      this.items.shift();
    }
    this.items.push(event);
  }

  /** View up to `count` events from the front without removing (FIFO). */
  peekFront(count: number): LogEvent[] {
    const n = Math.min(count, this.items.length);
    return n === 0 ? [] : this.items.slice(0, n);
  }

  /** Remove `count` events from the front after a successful send. */
  removeFront(count: number): void {
    if (count <= 0) return;
    this.items.splice(0, count);
  }

  /** Snapshot for beacon unload (does not drain). */
  snapshot(): LogEvent[] {
    return this.items.slice();
  }

  clear(): void {
    this.items.length = 0;
  }
}
