import { appendFile } from "node:fs/promises";

/**
 * Non-blocking JSON-lines append (one event per line).
 */
export function createLineAppender(
  filePath: string,
): (payload: unknown) => void {
  return (payload: unknown) => {
    const line = `${JSON.stringify(payload)}\n`;
    void appendFile(filePath, line, { flag: "a" }).catch(() => {
      /* v1: swallow persistence errors */
    });
  };
}
