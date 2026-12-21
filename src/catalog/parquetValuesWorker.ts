// Searches and sorts large tables off the main thread: reading a million values and putting them in order would
// otherwise freeze the page, the Cancel button with it.
import { parquetValues, type ParquetQuery, type ParquetSource, type ParquetValues } from "./parquetValues";

/** What the page asks of the worker. A table's `source` comes with the first request for it. */
export type ValuesRequest =
  | { id: number; url: string; source?: ParquetSource; op: "query"; query: ParquetQuery; rowStart: number; rowEnd: number }
  | { id: number; url: string; source?: ParquetSource; op: "bounds"; row: number }
  | { cancel: number }
  | { close: string };

/** What the worker answers. */
export type ValuesReply =
  { id: number; progress: [read: number, total: number] } | { id: number; result: unknown } | { id: number; error: { name: string; message: string } };

const scope = self as unknown as {
  addEventListener(type: "message", fn: (e: MessageEvent<ValuesRequest>) => void): void;
  postMessage(message: ValuesReply): void;
};

const tables = new Map<string, ParquetValues>();
const running = new Map<number, AbortController>();

scope.addEventListener("message", async (e) => {
  const request = e.data;
  if ("cancel" in request) return running.get(request.cancel)?.abort();
  if ("close" in request) return void tables.delete(request.close);
  const { id } = request;
  if (request.source) tables.set(request.url, parquetValues(request.source));
  const controller = new AbortController();
  running.set(id, controller);
  try {
    const table = tables.get(request.url);
    if (!table) throw new Error(`${request.url} is not open.`);
    const result =
      request.op === "query"
        ? await table.query(request.query, request.rowStart, request.rowEnd, {
            signal: controller.signal,
            onProgress: (read, total) => scope.postMessage({ id, progress: [read, total] }),
          })
        : await table.bounds(request.row);
    scope.postMessage({ id, result });
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? { name: err.name, message: err.message } : { name: "Error", message: String(err) } });
  } finally {
    running.delete(id);
  }
});
