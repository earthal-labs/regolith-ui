import type { AsyncBuffer, FileMetaData } from "hyparquet";

/**
 * Opens a Parquet file over HTTP and reads its metadata, fetching only the byte ranges it needs where the server allows
 * it. Some static hosts (GitHub Pages among them) compress files on the fly: their `Content-Length` is then the
 * compressed size, so a ranged read lands in the wrong place and fails with "footer != PAR1". When the server says it
 * compresses the file, or the ranged read fails, the file is fetched whole instead, which the browser decompresses.
 * With `rangesOnly` it throws instead of fetching the whole file.
 */
export async function openParquet(
  url: string,
  requestInit?: RequestInit,
  { rangesOnly = false }: { rangesOnly?: boolean } = {},
): Promise<{ file: AsyncBuffer; metadata: FileMetaData }> {
  const { asyncBufferFromUrl, parquetMetadataAsync } = await import("hyparquet");
  const whole = async () => {
    // A file too large to read whole (a large table read page by page) says so instead of downloading it all.
    if (rangesOnly) throw new Error(`${url} can't be read in parts: the server doesn't allow ranged reads of it.`);
    const response = await fetch(url, requestInit);
    if (!response.ok) throw new Error(`fetch failed ${response.status}`);
    const file = await response.arrayBuffer();
    return { file, metadata: await parquetMetadataAsync(file) };
  };

  let head: Response | undefined;
  try {
    head = await fetch(url, { ...requestInit, method: "HEAD" });
  } catch {
    head = undefined;
  }
  const encoding = head?.ok ? head.headers.get("Content-Encoding") : null;
  const length = head?.ok ? Number(head.headers.get("Content-Length")) : NaN;
  if ((encoding && encoding !== "identity") || !head?.ok || !(length > 0)) return whole();

  try {
    const file = await asyncBufferFromUrl({ url, byteLength: length, requestInit });
    return { file, metadata: await parquetMetadataAsync(file) };
  } catch {
    return whole();
  }
}
