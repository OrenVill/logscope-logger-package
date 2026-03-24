import { stableStringify } from "./stable-json.js";
import type { LogLevel } from "./types.js";

/**
 * fingerprint = hash(level + subject + content)
 * Pure JS FNV-1a for identical results in Node and browser.
 */
export function computeFingerprint(
  level: LogLevel,
  subject: string,
  content: string | Record<string, unknown>,
): string {
  const contentPart =
    typeof content === "string" ? content : stableStringify(content);
  const payload = `${level}\0${subject}\0${contentPart}`;
  return fnv1aHex(payload);
}

function fnv1aHex(str: string): string {
  let h = BigInt("0xcbf29ce484222325");
  const prime = BigInt("0x100000001b3");
  for (let i = 0; i < str.length; i++) {
    h ^= BigInt(str.charCodeAt(i) & 0xff);
    h = (h * prime) & BigInt("0xffffffffffffffff");
  }
  return h.toString(16).padStart(16, "0");
}
