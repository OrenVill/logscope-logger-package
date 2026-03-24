import type { LogRuntime } from "./types.js";

export function detectRuntime(): LogRuntime {
  return typeof globalThis.window !== "undefined" &&
    typeof globalThis.window.document !== "undefined"
    ? "browser"
    : "node";
}

export function defaultEnvironment(): string {
  if (detectRuntime() === "node") {
    return process.env.NODE_ENV ?? "development";
  }
  // Browser: no standard env; allow override via config
  return "development";
}
