/**
 * Deterministic JSON for content equality and fingerprinting.
 */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, stableReplacer);
}

function stableReplacer(_key: string, val: unknown): unknown {
  if (val !== null && typeof val === "object" && !Array.isArray(val)) {
    const obj = val as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(obj).sort()) {
      sorted[k] = obj[k];
    }
    return sorted;
  }
  return val;
}
