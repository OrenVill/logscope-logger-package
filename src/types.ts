export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogRuntime = "node" | "browser";

export interface LogEvent {
  id: string;
  timestamp: number;
  level: LogLevel;
  subject: string;
  content: string | Record<string, unknown>;
  file?: string;
  line?: number;
  runtime: LogRuntime;
  environment: string;
  requestId?: string;
  sessionId?: string;
  service?: string;
  /** Consecutive identical-log coalescing (optional optimization). */
  repeatCount?: number;
  /** Derived hash for grouping / analytics; not used for deduplication. */
  fingerprint?: string;
}

export interface LogScopeConfig {
  /** Full URL for `POST` with body `{ events: LogEvent[] }` (e.g. `.../api/logs/batch`). */
  endpoint: string;
  /** Default 2000 ms */
  flushInterval?: number;
  /** Default 1000 */
  maxBufferSize?: number;
  /** Default 100 — also triggers flush when buffer length reaches this */
  batchSize?: number;
  service?: string;
  environment?: string;
  enableConsoleIntercept?: boolean;
  /** Node only: append each event as one JSON line (non-blocking). */
  persistencePath?: string;
}
