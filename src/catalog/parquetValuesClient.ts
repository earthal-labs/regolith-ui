import { parquetValues, type ParquetQuery, type ParquetQueryOptions, type ParquetSource, type ParquetValues } from "./parquetValues";
import type { ValuesReply, ValuesRequest } from "./parquetValuesWorker";

interface Call {
  resolve(value: unknown): void;
  reject(err: unknown): void;
  onProgress?: (read: number, total: number) => void;
  /** Runs the call on the page instead, when the worker can't take it. */
  here(): Promise<unknown>;
}

/** Tables kept in memory at once: opening a third lets go of the one used longest ago. */
const KEPT = 2;

let worker: Promise<Worker | null> | null = null;
let nextId = 0;
const calls = new Map<number, Call>();
/** The tables the worker holds, the one used longest ago first. */
const inWorker: string[] = [];
/** The tables searched on the page itself, the same way round. */
const onPage = new Map<string, ParquetValues>();
/** Tables whose request options can't be copied to a worker. */
const pageOnly = new Set<string>();

/** Starts the worker once. Null where workers can't run (tests, a CSP without `worker-src blob:`). */
function start(): Promise<Worker | null> {
  worker ??= (async () => {
    if (typeof Worker === "undefined" || typeof Blob === "undefined") return null;
    try {
      const { default: ValuesWorker } = await import("./parquetValuesWorker?worker&inline");
      const made = new ValuesWorker();
      made.addEventListener("message", (e: MessageEvent<ValuesReply>) => {
        const reply = e.data;
        const call = calls.get(reply.id);
        if (!call) return;
        if ("progress" in reply) return call.onProgress?.(...reply.progress);
        calls.delete(reply.id);
        if ("result" in reply) call.resolve(reply.result);
        else call.reject(reply.error.name === "AbortError" ? new DOMException(reply.error.message, "AbortError") : new Error(reply.error.message));
      });
      // A worker the page refuses (CSP) or that crashes: stop using workers and finish its calls here.
      made.addEventListener("error", () => {
        worker = Promise.resolve(null);
        made.terminate();
        inWorker.length = 0;
        for (const call of calls.values()) call.here().then(call.resolve, call.reject);
        calls.clear();
      });
      return made;
    } catch {
      return null;
    }
  })();
  return worker;
}

function local(source: ParquetSource): ParquetValues {
  let table = onPage.get(source.url);
  onPage.delete(source.url);
  onPage.set(source.url, (table ??= parquetValues(source)));
  if (onPage.size > KEPT) onPage.delete(onPage.keys().next().value!);
  return table;
}

type Ask = { op: "query"; query: ParquetQuery; rowStart: number; rowEnd: number } | { op: "bounds"; row: number };

async function ask<T>(
  source: ParquetSource,
  body: Ask,
  here: (table: ParquetValues) => Promise<T>,
  { signal, onProgress }: ParquetQueryOptions = {},
): Promise<T> {
  signal?.throwIfAborted();
  const target = pageOnly.has(source.url) ? null : await start();
  if (!target) return here(local(source));
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    const cancel = () => target.postMessage({ cancel: id } satisfies ValuesRequest);
    const settle = () => signal?.removeEventListener("abort", cancel);
    const call: Call = {
      resolve: (value) => (settle(), resolve(value as T)),
      reject: (err) => (settle(), reject(err)),
      onProgress,
      here: () => here(local(source)),
    };
    const held = inWorker.indexOf(source.url);
    try {
      target.postMessage({ id, url: source.url, source: held < 0 ? source : undefined, ...body } satisfies ValuesRequest);
    } catch {
      // Request options that can't be copied to a worker (a signal, a Headers object): this table is searched here.
      pageOnly.add(source.url);
      call.here().then(call.resolve, call.reject);
      return;
    }
    calls.set(id, call);
    signal?.addEventListener("abort", cancel);
    if (held >= 0) inWorker.splice(held, 1);
    inWorker.push(source.url);
    if (inWorker.length > KEPT) target.postMessage({ close: inWorker.shift()! } satisfies ValuesRequest);
  });
}

/**
 * A large table's searches and sorts, run in a background worker so the page stays live while a column is read and
 * put in order; on the page itself where a worker can't start.
 */
export function openParquetValues(source: ParquetSource): ParquetValues {
  return {
    query: (query, rowStart, rowEnd, options) =>
      ask(source, { op: "query", query, rowStart, rowEnd }, (table) => table.query(query, rowStart, rowEnd, options), options),
    bounds: (row) => ask(source, { op: "bounds", row }, (table) => table.bounds(row)),
  };
}
