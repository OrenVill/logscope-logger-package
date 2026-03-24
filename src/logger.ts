import { LogBuffer } from "./buffer.js";
import { createLogEvent } from "./normalizer.js";
import type { LogLevel, LogScopeConfig, LogEvent } from "./types.js";
import { detectRuntime, defaultEnvironment } from "./runtime.js";
import { createBatchTransport } from "./transport.js";
import { FlushEngine } from "./flush-engine.js";

export interface Logger {
  (subject: string, content?: unknown): void;
  debug(subject: string, content?: unknown): void;
  info(subject: string, content?: unknown): void;
  warn(subject: string, content?: unknown): void;
  error(subject: string, content?: unknown): void;
  /** Await until the buffer is drained (transport retries until success). */
  flush(): Promise<void>;
  /** Stop timers, remove hooks, best-effort final flush is not automatic here. */
  destroy(): void;
}

type PersistFn = (event: LogEvent) => void;

function formatConsoleArgs(args: unknown[]): string {
  try {
    return args
      .map((a) => (typeof a === "string" ? a : JSON.stringify(a)))
      .join(" ");
  } catch {
    return args.map(String).join(" ");
  }
}

export function createLogger(config: LogScopeConfig): Logger {
  const runtime = detectRuntime();
  const environment = config.environment ?? defaultEnvironment();
  const flushIntervalMs = config.flushInterval ?? 2000;
  const maxBufferSize = config.maxBufferSize ?? 1000;
  const batchSize = config.batchSize ?? 100;

  const buffer = new LogBuffer(maxBufferSize);
  const transport = createBatchTransport({ endpoint: config.endpoint });

  let persist: PersistFn | undefined;
  if (runtime === "node" && config.persistencePath) {
    const path = config.persistencePath;
    void import("./node/persistence.js")
      .then((m) => {
        persist = m.createLineAppender(path);
      })
      .catch(() => {});
  }

  const flushEngine = new FlushEngine({
    buffer,
    transport,
    batchSize,
    flushIntervalMs,
    onPageHide:
      runtime === "browser"
        ? () => {
            const events = buffer.snapshot();
            if (events.length === 0) return;
            if (transport.sendBeaconBatch(events)) {
              buffer.clear();
            }
          }
        : undefined,
  });

  flushEngine.start();

  const originals: Partial<Record<keyof Console, unknown>> = {};
  let consolePatched = false;

  if (config.enableConsoleIntercept) {
    const c = globalThis.console;
    if (c) {
      const patch = (
        key: "log" | "debug" | "info" | "warn" | "error",
        level: LogLevel,
        subject: string,
      ) => {
        const orig = c[key].bind(c) as (...a: unknown[]) => void;
        originals[key] = orig;
        c[key] = ((...args: unknown[]) => {
          emit(level, subject, formatConsoleArgs(args));
          orig(...args);
        }) as (typeof c)[typeof key];
      };
      patch("log", "info", "console.log");
      patch("debug", "debug", "console.debug");
      patch("info", "info", "console.info");
      patch("warn", "warn", "console.warn");
      patch("error", "error", "console.error");
      consolePatched = true;
    }
  }

  function emit(level: LogLevel, subject: string, content?: unknown): void {
    const event = createLogEvent(level, subject, content ?? "", {
      runtime,
      environment,
      service: config.service,
    });
    buffer.push(event);
    persist?.(event);
    if (event.level === "error") {
      flushEngine.scheduleFlush();
    }
    if (buffer.length >= batchSize) {
      flushEngine.scheduleFlush();
    }
  }

  const logFn = Object.assign(
    (subject: string, content?: unknown) => emit("info", subject, content),
    {
      debug: (subject: string, content?: unknown) =>
        emit("debug", subject, content),
      info: (subject: string, content?: unknown) =>
        emit("info", subject, content),
      warn: (subject: string, content?: unknown) =>
        emit("warn", subject, content),
      error: (subject: string, content?: unknown) =>
        emit("error", subject, content),
      flush: () => flushEngine.flushAll(),
      destroy: () => {
        flushEngine.destroy();
        if (consolePatched) {
          const c = globalThis.console;
          if (c) {
            for (const k of [
              "log",
              "debug",
              "info",
              "warn",
              "error",
            ] as const) {
              const o = originals[k];
              if (o) (c as unknown as Record<string, unknown>)[k] = o;
            }
          }
        }
      },
    },
  );

  return logFn as Logger;
}
