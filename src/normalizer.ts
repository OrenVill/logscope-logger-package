import { computeFingerprint } from "./fingerprint.js";
import { stableStringify } from "./stable-json.js";
import { getRequestId, getSessionId } from "./context.js";
import type { LogEvent, LogLevel, LogRuntime } from "./types.js";

export interface NormalizeOptions {
  runtime: LogRuntime;
  environment: string;
  service?: string;
}

function randomId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `ls_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

function normalizeContent(content: unknown): string | Record<string, unknown> {
  if (content instanceof Error) {
    return {
      message: content.message,
      stack: content.stack ?? "",
    };
  }
  if (typeof content === "string") return content;
  if (content === null || content === undefined) return String(content);
  if (typeof content === "number" || typeof content === "boolean") {
    return String(content);
  }
  if (typeof content === "object") {
    try {
      JSON.stringify(content);
      return content as Record<string, unknown>;
    } catch {
      return { _nonSerializable: true, value: String(content) };
    }
  }
  return String(content);
}

/**
 * Builds an immutable log event (shallow-frozen). Timestamp is set at creation time.
 */
export function createLogEvent(
  level: LogLevel,
  subject: string,
  content: unknown,
  options: NormalizeOptions,
): LogEvent {
  const normalizedContent = normalizeContent(content);
  const event: LogEvent = {
    id: randomId(),
    timestamp: Date.now(),
    level,
    subject,
    content: normalizedContent,
    runtime: options.runtime,
    environment: options.environment,
    fingerprint: computeFingerprint(level, subject, normalizedContent),
  };
  if (options.service) event.service = options.service;
  const rid = getRequestId();
  if (rid !== undefined) event.requestId = rid;
  const sid = getSessionId();
  if (sid !== undefined) event.sessionId = sid;
  return Object.freeze(event);
}

export function eventsContentKey(
  level: LogLevel,
  subject: string,
  content: string | Record<string, unknown>,
): string {
  const c =
    typeof content === "string" ? content : stableStringify(content);
  return `${level}\0${subject}\0${c}`;
}

export function areEventsIdentical(a: LogEvent, b: LogEvent): boolean {
  return eventsContentKey(a.level, a.subject, a.content) ===
    eventsContentKey(b.level, b.subject, b.content);
}
