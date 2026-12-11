/**
 * A made-up catalog that lives in memory, for the data-discovery stories: twelve datasets with providers, publishers,
 * tags, licences, publish and update times and drawn thumbnails, served through a custom `fetch`. It needs no network, so the stories
 * look the same everywhere. The thumbnails are illustrations, not renders of real data.
 */
import type { FetchLike } from "../src/core";

export const SAMPLE_CATALOG_URL = "https://sample.regolith.test/catalog.json";
const BASE = "https://sample.regolith.test/";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const RAMPS: Record<string, string[]> = {
  heat: ["#313695", "#4575b4", "#74add1", "#fee090", "#fdae61", "#f46d43", "#d73027", "#a50026"],
  rain: ["#f7fbff", "#c6dbef", "#6baed6", "#2171b5", "#08306b"],
  terrain: ["#1a9850", "#91cf60", "#d9ef8b", "#fee08b", "#fc8d59", "#a6611a", "#f5f5f5"],
  sun: ["#2d004b", "#8c2d04", "#ec7014", "#fec44f", "#fff7bc"],
  green: ["#f7fcf5", "#a1d99b", "#41ab5d", "#006d2c", "#00441b"],
};

type Style = "field" | "streaks" | "polygons" | "points" | "contours" | "classes";

function svg(style: Style, ramp: string, seed: number): string {
  const r = rng(seed);
  const colors = RAMPS[ramp]!;
  const W = 320;
  const H = 180;
  let body = "";
  const defs: string[] = [];
  if (style === "field" || style === "streaks") {
    body += `<rect width="${W}" height="${H}" fill="${colors[1]}"/>`;
    for (let i = 0; i < 14; i++) {
      const c = colors[Math.min(colors.length - 1, Math.floor(r() * colors.length))]!;
      const id = `g${i}`;
      defs.push(
        `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`,
      );
      body += `<ellipse cx="${r() * W}" cy="${r() * H}" rx="${60 + r() * 110}" ry="${40 + r() * 70}" fill="url(#${id})"/>`;
    }
    if (style === "streaks") {
      for (let i = 0; i < 70; i++) {
        const x = r() * W;
        const y = r() * H;
        const a = -0.4 + r() * 0.5;
        const len = 18 + r() * 26;
        const x2 = x + Math.cos(a) * len;
        const y2 = y + Math.sin(a) * len;
        body += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${((x + x2) / 2).toFixed(1)} ${(y - 6 + r() * 12).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="#fff" stroke-opacity="${(0.45 + r() * 0.5).toFixed(2)}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
      }
    }
  } else if (style === "polygons") {
    body += `<rect width="${W}" height="${H}" fill="#eef2f6"/>`;
    const cols = 11;
    const rows = 7;
    const pts = (cx: number, cy: number) => [cx + (r() - 0.5) * 14, cy + (r() - 0.5) * 14];
    const grid: number[][][] = [];
    for (let y = 0; y <= rows; y++) {
      grid.push([]);
      for (let x = 0; x <= cols; x++) grid[y]!.push(pts((x * W) / cols, (y * H) / rows));
    }
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const p = [grid[y]![x]!, grid[y]![x + 1]!, grid[y + 1]![x + 1]!, grid[y + 1]![x]!];
        const c = colors[Math.floor(r() * colors.length)]!;
        body += `<polygon points="${p.map((q) => q.map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="${c}" stroke="#fff" stroke-width="1.2"/>`;
      }
  } else if (style === "points") {
    body += `<rect width="${W}" height="${H}" fill="#e8eef5"/>`;
    body += `<path d="M0 120 C60 100 90 140 150 118 S250 80 320 96 L320 180 L0 180Z" fill="#dfe7f0"/>`;
    for (let i = 0; i < 90; i++) {
      const c = colors[Math.floor(r() * colors.length)]!;
      body += `<circle cx="${(r() * W).toFixed(1)}" cy="${(r() * H).toFixed(1)}" r="${(2 + r() * 3.5).toFixed(1)}" fill="${c}" stroke="#fff" stroke-width="1"/>`;
    }
  } else if (style === "contours") {
    body += `<rect width="${W}" height="${H}" fill="${colors[0]}"/>`;
    const cx = 120 + r() * 80;
    const cy = 70 + r() * 40;
    for (let i = 12; i > 0; i--) {
      const c = colors[Math.min(colors.length - 1, Math.floor(((12 - i) / 12) * colors.length))]!;
      const rx = i * 18 + r() * 8;
      const ry = i * 11 + r() * 6;
      body += `<ellipse cx="${cx + (r() - 0.5) * 10}" cy="${cy + (r() - 0.5) * 8}" rx="${rx}" ry="${ry}" fill="${c}" stroke="#5b4636" stroke-opacity=".35" stroke-width=".8" transform="rotate(${(-15 + r() * 30).toFixed(0)} ${cx} ${cy})"/>`;
    }
  } else {
    const cell = 8;
    for (let y = 0; y < H; y += cell)
      for (let x = 0; x < W; x += cell) {
        const n = Math.sin(x / 37 + seed) + Math.cos(y / 23 - seed) + Math.sin((x + y) / 51) + r() * 0.6;
        const c = colors[Math.max(0, Math.min(colors.length - 1, Math.floor(((n + 3) / 6.6) * colors.length)))]!;
        body += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${c}"/>`;
      }
  }
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs.join("")}</defs>${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(doc)}`;
}

interface Sample {
  id: string;
  title: string;
  description: string;
  provider: string;
  keywords: string[];
  license: string;
  /** Days since it was published here, and since its last update (leave out if never updated). */
  publishedDaysAgo: number;
  updatedDaysAgo?: number;
  /** Who uploaded it (STAC contacts, role "publisher"). */
  publisher: string;
  temporal: [string, string | null];
  file: "pmtiles" | "tif" | "parquet" | "items";
  bytes: number;
  look: [Style, string];
  restricted?: boolean;
}

const GROUPS: { id: string; title: string; samples: Sample[] }[] = [
  {
    id: "weather",
    title: "Weather",
    samples: [
      {
        id: "hrrr-temperature",
        title: "Air temperature, hourly forecast",
        description: "Two-metre air temperature for the contiguous US on a 3 km grid, 48 hours ahead. Refreshed every hour.",
        provider: "NOAA",
        keywords: ["temperature", "forecast", "hourly", "CONUS"],
        license: "Public domain",
        publishedDaysAgo: 400,
        updatedDaysAgo: 0,
        publisher: "Weather desk",
        temporal: ["2024-01-01T00:00:00Z", null],
        file: "items",
        bytes: 2.4e9,
        look: ["field", "heat"],
      },
      {
        id: "wind-gusts",
        title: "Wind and gusts",
        description: "Wind speed, direction and gusts at 10 m, hourly. Drawn as animated streaks over the gust field.",
        provider: "NOAA",
        keywords: ["wind", "gusts", "forecast", "hourly"],
        license: "Public domain",
        publishedDaysAgo: 5,
        publisher: "Ben Okafor",
        temporal: ["2024-01-01T00:00:00Z", null],
        file: "items",
        bytes: 3.1e9,
        look: ["streaks", "sun"],
      },
      {
        id: "ensemble-temperature",
        title: "Ensemble temperature, days 2 to 7",
        description: "Mean and spread of a 51-member global ensemble, for planning a week ahead.",
        provider: "ECMWF",
        keywords: ["temperature", "ensemble", "forecast"],
        license: "CC-BY-4.0",
        publishedDaysAgo: 60,
        updatedDaysAgo: 1,
        publisher: "Weather desk",
        temporal: ["2025-03-01T00:00:00Z", null],
        file: "tif",
        bytes: 860e6,
        look: ["field", "heat"],
      },
      {
        id: "precipitation-24h",
        title: "Precipitation, 24-hour totals",
        description: "Daily rain and snow water totals from radar and gauges.",
        provider: "NOAA",
        keywords: ["precipitation", "daily", "observed"],
        license: "Public domain",
        publishedDaysAgo: 0,
        publisher: "Ana Ruiz",
        temporal: ["2019-01-01T00:00:00Z", null],
        file: "tif",
        bytes: 5.6e9,
        look: ["field", "rain"],
      },
      {
        id: "solar-forecast",
        title: "Solar irradiance forecast",
        description: "Hourly global horizontal irradiance at 3 km for the next three days, for energy planning.",
        provider: "Earthal Labs",
        keywords: ["solar", "energy", "forecast", "hourly"],
        license: "proprietary",
        publishedDaysAgo: 20,
        updatedDaysAgo: 0,
        publisher: "Energy team",
        temporal: ["2026-06-01T00:00:00Z", null],
        file: "items",
        bytes: 1.2e9,
        look: ["field", "sun"],
        restricted: true,
      },
      {
        id: "stations",
        title: "Weather stations",
        description: "Surface observing stations with their latest reading.",
        provider: "NOAA",
        keywords: ["observed", "stations", "temperature"],
        license: "Public domain",
        publishedDaysAgo: 3,
        publisher: "Ben Okafor",
        temporal: ["2000-01-01T00:00:00Z", null],
        file: "parquet",
        bytes: 14e6,
        look: ["points", "heat"],
      },
    ],
  },
  {
    id: "earth-observation",
    title: "Earth observation",
    samples: [
      {
        id: "land-surface-temperature",
        title: "Land surface temperature",
        description: "Daytime land surface temperature from satellite, 1 km, eight-day composites.",
        provider: "NASA",
        keywords: ["temperature", "heat", "satellite"],
        license: "Public domain",
        publishedDaysAgo: 500,
        updatedDaysAgo: 9,
        publisher: "Chen Li",
        temporal: ["2015-01-01T00:00:00Z", "2025-12-31T00:00:00Z"],
        file: "tif",
        bytes: 9.8e9,
        look: ["classes", "heat"],
      },
      {
        id: "land-cover",
        title: "Land cover 2021",
        description: "Sixteen land cover classes at 30 m for the lower 48 states.",
        provider: "USGS",
        keywords: ["land cover", "satellite"],
        license: "Public domain",
        publishedDaysAgo: 210,
        publisher: "Chen Li",
        temporal: ["2021-01-01T00:00:00Z", "2021-12-31T00:00:00Z"],
        file: "tif",
        bytes: 1.9e9,
        look: ["classes", "green"],
      },
      {
        id: "elevation",
        title: "Elevation, 1 arc-second",
        description: "Bare-earth elevation for the US, about 30 m, with hillshade.",
        provider: "USGS",
        keywords: ["elevation", "terrain"],
        license: "Public domain",
        publishedDaysAgo: 700,
        publisher: "GIS team",
        temporal: ["2020-01-01T00:00:00Z", "2024-12-31T00:00:00Z"],
        file: "tif",
        bytes: 21e9,
        look: ["contours", "terrain"],
      },
    ],
  },
  {
    id: "boundaries",
    title: "Boundaries and water",
    samples: [
      {
        id: "counties",
        title: "US counties",
        description: "County and county-equivalent boundaries with names and FIPS codes.",
        provider: "US Census Bureau",
        keywords: ["boundaries", "administrative"],
        license: "Public domain",
        publishedDaysAgo: 320,
        updatedDaysAgo: 1,
        publisher: "GIS team",
        temporal: ["2024-01-01T00:00:00Z", "2024-12-31T00:00:00Z"],
        file: "pmtiles",
        bytes: 48e6,
        look: ["polygons", "rain"],
      },
      {
        id: "heat-index-blocks",
        title: "Summer heat index by block group",
        description: "Average afternoon heat index per census block group, July and August.",
        provider: "Earthal Labs",
        keywords: ["heat", "temperature", "boundaries"],
        license: "CC-BY-4.0",
        publishedDaysAgo: 12,
        publisher: "Ana Ruiz",
        temporal: ["2025-07-01T00:00:00Z", "2025-08-31T00:00:00Z"],
        file: "pmtiles",
        bytes: 132e6,
        look: ["polygons", "heat"],
      },
      {
        id: "watersheds",
        title: "Watersheds (HUC-8)",
        description: "Sub-basin boundaries of the national watershed dataset.",
        provider: "USGS",
        keywords: ["hydrology", "water", "boundaries"],
        license: "Public domain",
        publishedDaysAgo: 900,
        publisher: "GIS team",
        temporal: ["2023-01-01T00:00:00Z", "2023-12-31T00:00:00Z"],
        file: "pmtiles",
        bytes: 210e6,
        look: ["polygons", "green"],
      },
    ],
  },
];

const FILES = {
  pmtiles: { ext: "pmtiles", type: "application/vnd.pmtiles", roles: ["data"] },
  tif: { ext: "tif", type: "image/tiff; application=geotiff; profile=cloud-optimized", roles: ["data"] },
  parquet: { ext: "parquet", type: "application/vnd.apache.parquet", roles: ["data"] },
};

function collectionJson(group: string, s: Sample, seed: number, now: number) {
  const assets: Record<string, unknown> = {
    thumbnail: { href: svg(s.look[0], s.look[1], seed), type: "image/svg+xml", roles: ["thumbnail"] },
  };
  if (s.file !== "items") {
    const f = FILES[s.file];
    assets.data = { href: `${BASE}${group}/${s.id}/data.${f.ext}`, type: f.type, roles: f.roles, "file:size": s.bytes };
  }
  return {
    type: "Collection",
    stac_version: "1.1.0",
    id: `${group}/${s.id}`,
    title: s.title,
    description: s.description,
    license: s.license,
    keywords: s.keywords,
    providers: [{ name: s.provider, roles: ["producer"] }],
    created: new Date(now - s.publishedDaysAgo * 86_400_000 - 3_600_000).toISOString(),
    ...(s.updatedDaysAgo !== undefined ? { updated: new Date(now - s.updatedDaysAgo * 86_400_000 - 1_800_000).toISOString() } : {}),
    contacts: [{ name: s.publisher, roles: ["publisher"] }],
    extent: { spatial: { bbox: [[-125, 24, -66.9, 49.4]] }, temporal: { interval: [s.temporal] } },
    ...(s.restricted ? { "regolith:access": { level: "restricted", roles: ["subscriber"] } } : {}),
    links: [
      { rel: "root", href: `${BASE}catalog.json` },
      { rel: "parent", href: `${BASE}${group}/catalog.json` },
      ...(s.file === "items" ? [1, 2, 3].map((n) => ({ rel: "item", href: `${BASE}${group}/${s.id}/item-${n}.json` })) : []),
    ],
    assets,
  };
}

/** The Portolan versions.json beside each collection: first published, a new upload, then a thumbnail refresh. */
function versionsJson(id: string, publishedDaysAgo: number, updatedDaysAgo: number | undefined, now: number) {
  const at = (days: number) => new Date(now - days * 86_400_000).toISOString();
  const file = (name: string, size: number) => ({ sha256: "0".repeat(64), size_bytes: size, href: `${id}/${name}` });
  const v = (version: string, days: number, changes: string[], size: number) => ({
    version,
    created: at(days),
    breaking: false,
    assets: { [`${id}.parquet`]: file(`${id}.parquet`, size), [`${id}.thumb.jpg`]: file(`${id}.thumb.jpg`, 4_096) },
    changes,
  });
  const updated = updatedDaysAgo ?? Math.max(0, publishedDaysAgo - 3);
  const versions = [
    v("1.0.0", publishedDaysAgo, [`${id}.parquet`, `${id}.thumb.jpg`], 1_840_000),
    v("1.0.1", (publishedDaysAgo + updated) / 2, [`${id}.parquet`], 2_120_000),
    v("1.1.0", updated, [`${id}.thumb.jpg`], 2_120_000),
  ];
  return { spec_version: "1.0.0", current_version: "1.1.0", versions };
}

function build(): Map<string, unknown> {
  const now = Date.now();
  const files = new Map<string, unknown>();
  files.set(SAMPLE_CATALOG_URL, {
    type: "Catalog",
    stac_version: "1.1.0",
    id: "sample",
    title: "Sample data catalog",
    description: "Weather, climate and boundary data for the United States. A made-up catalog for trying the components.",
    links: GROUPS.map((g) => ({ rel: "child", href: `${BASE}${g.id}/catalog.json` })),
  });
  let seed = 7;
  for (const g of GROUPS) {
    files.set(`${BASE}${g.id}/catalog.json`, {
      type: "Catalog",
      stac_version: "1.1.0",
      id: g.id,
      title: g.title,
      description: g.title,
      links: g.samples.map((s) => ({ rel: "child", href: `${BASE}${g.id}/${s.id}/collection.json` })),
    });
    for (const s of g.samples) {
      files.set(`${BASE}${g.id}/${s.id}/collection.json`, collectionJson(g.id, s, seed++ * 97, now));
      files.set(`${BASE}${g.id}/${s.id}/versions.json`, versionsJson(s.id, s.publishedDaysAgo, s.updatedDaysAgo, now));
    }
  }
  return files;
}

let cache: Map<string, unknown> | null = null;

/** Serves the sample catalog; anything else is a 404. Pass as `fetch` with `catalogUrl={SAMPLE_CATALOG_URL}`. */
export const sampleFetch: FetchLike = async (url) => {
  cache ??= build();
  const body = cache.get(url.split("#")[0]!);
  await new Promise((r) => setTimeout(r, 250));
  return body
    ? new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } })
    : new Response("Not found", { status: 404 });
};
