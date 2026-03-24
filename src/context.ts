import { detectRuntime } from "./runtime.js";

const SESSION_KEY = "logscope_session_id";

let requestIdResolver: (() => string | undefined) | undefined;

/**
 * Register how `requestId` is resolved (e.g. from AsyncLocalStorage in Node middleware).
 * The Node entry `@logscope/logger/node` registers this automatically when imported.
 */
export function configureRequestIdResolver(
  fn: (() => string | undefined) | undefined,
): void {
  requestIdResolver = fn;
}

export function getRequestId(): string | undefined {
  if (detectRuntime() !== "node") return undefined;
  return requestIdResolver?.();
}

let browserSessionId: string | null = null;

function randomId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `ls_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

export function getSessionId(): string | undefined {
  if (detectRuntime() !== "browser") return undefined;
  if (browserSessionId) return browserSessionId;
  try {
    const existing = globalThis.sessionStorage?.getItem(SESSION_KEY);
    if (existing) {
      browserSessionId = existing;
      return existing;
    }
    const id = randomId();
    globalThis.sessionStorage?.setItem(SESSION_KEY, id);
    browserSessionId = id;
    return id;
  } catch {
    browserSessionId = randomId();
    return browserSessionId;
  }
}

/** Test helper. */
export function resetSessionIdForTests(): void {
  browserSessionId = null;
}
