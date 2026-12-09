// Decodes GeoTIFF frames off the main thread, so animation doesn't stall while the next step is read.
import { readTiff, transferables, type TiffRequest } from "./tiffRead";

interface Job {
  id: number;
  buffer: ArrayBuffer;
  request: TiffRequest;
}

const scope = self as unknown as {
  addEventListener(type: "message", fn: (e: MessageEvent<Job>) => void): void;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

scope.addEventListener("message", async (e) => {
  const { id, buffer, request } = e.data;
  try {
    const result = await readTiff(buffer, request);
    scope.postMessage({ id, result }, transferables(result));
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) }, []);
  }
});
