import { readTiff, type TiffRequest, type TiffResult } from "./tiffRead";

interface Pending {
  resolve(result: TiffResult): void;
  reject(err: Error): void;
  buffer: ArrayBuffer;
  request: TiffRequest;
}

interface Slot {
  worker: Worker;
  jobs: Map<number, Pending>;
}

const POOL_SIZE = 2;
let pool: Promise<Slot[] | null> | null = null;
let nextId = 0;

/** Starts the decode workers once. Null where workers can't run (tests, a CSP without `worker-src blob:`). */
function workers(): Promise<Slot[] | null> {
  pool ??= (async () => {
    if (typeof Worker === "undefined" || typeof Blob === "undefined") return null;
    try {
      const { default: TiffWorker } = await import("./tiffWorker?worker&inline");
      const slots: Slot[] = [];
      for (let i = 0; i < POOL_SIZE; i++) {
        const slot: Slot = { worker: new TiffWorker(), jobs: new Map() };
        slot.worker.addEventListener("message", (e: MessageEvent<{ id: number; result?: TiffResult; error?: string }>) => {
          const job = slot.jobs.get(e.data.id);
          if (!job) return;
          slot.jobs.delete(e.data.id);
          if (e.data.result) job.resolve(e.data.result);
          else job.reject(new Error(e.data.error ?? "decode failed"));
        });
        // A worker the page refuses (CSP) or that crashes: stop using workers and finish its jobs here.
        slot.worker.addEventListener("error", () => giveUp(slots));
        slots.push(slot);
      }
      return slots;
    } catch {
      return null;
    }
  })();
  return pool;
}

function giveUp(slots: Slot[]) {
  pool = Promise.resolve(null);
  for (const slot of slots) {
    slot.worker.terminate();
    for (const job of slot.jobs.values()) readTiff(job.buffer, job.request).then(job.resolve, job.reject);
    slot.jobs.clear();
  }
}

/**
 * Read bands from a whole GeoTIFF in a background worker, or on the main thread where workers can't start. The buffer
 * is copied to the worker, not moved, so a failed worker can hand the job back.
 */
export async function decodeTiff(buffer: ArrayBuffer, request: TiffRequest): Promise<TiffResult> {
  const slots = await workers();
  if (!slots) return readTiff(buffer, request);
  const slot = slots.reduce((a, b) => (b.jobs.size < a.jobs.size ? b : a));
  const id = nextId++;
  return new Promise<TiffResult>((resolve, reject) => {
    slot.jobs.set(id, { resolve, reject, buffer, request });
    slot.worker.postMessage({ id, buffer, request });
  });
}
