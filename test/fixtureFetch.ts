import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { FetchLike } from "../src/catalog/load";

export const BASE = "https://fixtures.test/portolan-reference/";
const ROOT = resolve(process.cwd(), "test/fixtures/portolan-reference") + "/";

/** A fetch that serves the reference catalog fixtures from disk, and 404s anything else. */
export const fixtureFetch: FetchLike = async (input) => {
  const url = String(input);
  if (!url.startsWith(BASE)) return new Response("not found", { status: 404 });
  try {
    const body = await readFile(ROOT + url.slice(BASE.length), "utf8");
    return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
  } catch {
    return new Response("not found", { status: 404 });
  }
};
