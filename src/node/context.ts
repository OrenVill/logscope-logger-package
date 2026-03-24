import { AsyncLocalStorage } from "node:async_hooks";
import { configureRequestIdResolver } from "../context.js";

const requestIdStorage = new AsyncLocalStorage<string>();

configureRequestIdResolver(() => requestIdStorage.getStore());

export function runWithRequestId<T>(requestId: string, fn: () => T): T {
  return requestIdStorage.run(requestId, fn);
}

export async function runWithRequestIdAsync<T>(
  requestId: string,
  fn: () => Promise<T>,
): Promise<T> {
  return requestIdStorage.run(requestId, fn);
}

export function getRequestIdFromStore(): string | undefined {
  return requestIdStorage.getStore();
}
