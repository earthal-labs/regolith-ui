// Build a synthetic catalog for trying the time features in Storybook: an animated hourly temperature grid
// (regolith:animate), and, when you point it at a copy of Portolan's reference catalog, a county forecast table joined
// onto its county tiles (regolith:join) and an hourly PMTiles loop with a daily summary.
//
//   node scripts/make-time-catalog.mjs [out-dir] [path/to/portolan-reference]
//   node scripts/serve-static.mjs <out-dir> 8788
//   STORYBOOK_TS_CATALOG_URL=http://localhost:8788/catalog.json pnpm dev
//
// The reference catalog is examples/catalog/portolan-reference in github.com/portolan-sdi/portolan-spec. Times start at
// the current UTC hour, so "now" is always inside the data.
import { mkdirSync, existsSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { writeArrayBuffer } from "geotiff";
import { asyncBufferFromFile, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { parquetWriteFile } from "hyparquet-writer";

const out = resolve(process.argv[2] ?? "time-catalog");
const reference = process.argv[3] ? resolve(process.argv[3]) : undefined;
const HOUR = 3_600_000;
// Pixels across the lower 48 for the grid and wind layers. 480 is about 12 km; TIME_CATALOG_WIDTH=2000 is about 3 km,
// the size of a 3 km national forecast, for testing performance at full size.
const GRID_WIDTH = Number(process.env.TIME_CATALOG_WIDTH ?? 480);
const start = Math.floor(Date.now() / HOUR) * HOUR - 3 * HOUR;
const iso = (t) => new Date(t).toISOString().replace(".000Z", "Z");
const json = (path, value) => writeFileSync(`${out}/${path}`, JSON.stringify(value, null, 1));
const children = [];

// Typed arrays keep each sample one byte: a plain array makes the writer store eight per pixel.
// Animated grid: 72 hourly single-band uint8 GeoTIFFs in EPSG:3857 over the lower 48 (nodata 255). The same field is
// written twice: at full size, and at an eighth of the width as a "coarse" version to compare it with.
const grid = (dir, id, title, W, description) => {
  mkdirSync(`${out}/${dir}`, { recursive: true });
  const R = 6378137;
  const merc = (lon, lat) => [(R * lon * Math.PI) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
  const [w, s] = merc(-125, 24);
  const [e, n] = merc(-66.5, 49.6);
  const H = Math.round((W * (n - s)) / (e - w));
  const times = Array.from({ length: 72 }, (_, k) => start + k * HOUR);
  times.forEach((t, k) => {
    const v = new Uint8Array(W * H);
    const hour = new Date(t).getUTCHours();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const lat = 24 + (1 - y / H) * 25.6;
        const lon = -125 + (x / W) * 58.5;
        const dx = (lon + 96) / 30;
        const dy = (lat - 38) / 13;
        if (dx * dx + dy * dy > 1) {
          v[y * W + x] = 255;
          continue;
        }
        const temp = 95 - (lat - 24) * 2.2 + 12 * Math.sin(((hour - 6) / 24) * 2 * Math.PI + lon / 15) + 8 * Math.sin(lon / 4 + k / 6);
        v[y * W + x] = Math.max(0, Math.min(254, Math.round(((temp + 20) / 140) * 254)));
      }
    const tiff = writeArrayBuffer(v, {
      width: W,
      height: H,
      BitsPerSample: [8],
      SampleFormat: [1],
      ModelPixelScale: [(e - w) / W, (n - s) / H, 0],
      ModelTiepoint: [0, 0, 0, w, n, 0],
      GTModelTypeGeoKey: 1,
      GTRasterTypeGeoKey: 1,
      ProjectedCSTypeGeoKey: 3857,
      GDAL_NODATA: "255",
    });
    writeFileSync(`${out}/${dir}/t${k}.tif`, Buffer.from(tiff));
    json(`${dir}/t${k}.json`, {
      type: "Feature",
      stac_version: "1.1.0",
      id: `t${k}`,
      bbox: [-125, 24, -66.5, 49.6],
      geometry: null,
      properties: { datetime: iso(t) },
      links: [],
      assets: {
        data: {
          href: `./t${k}.tif`,
          type: "image/tiff; application=geotiff",
          roles: ["data"],
          "proj:code": "EPSG:3857",
          "render:colormap_name": "rdylbu_r",
          "raster:bands": [{ nodata: 255, data_type: "uint8", scale: 140 / 254, offset: -20, unit: "°F", statistics: { minimum: -20, maximum: 120 } }],
        },
      },
    });
  });
  json(`${dir}/collection.json`, {
    type: "Collection",
    stac_version: "1.1.0",
    id,
    title,
    description,
    license: "CC0-1.0",
    extent: { spatial: { bbox: [[-125, 24, -66.5, 49.6]] }, temporal: { interval: [[iso(times[0]), iso(times.at(-1))]] } },
    "regolith:animate": true,
    "regolith:zoom": { max: 6 },
    links: times.map((_, k) => ({ rel: "item", href: `./t${k}.json` })),
    assets: {},
  });
  children.push(`./${dir}/collection.json`);
};
grid("grid", "grid-temp", "Temperature (national)", GRID_WIDTH, "Synthetic hourly temperature grid.");
grid("grid-coarse", "grid-temp-coarse", "Temperature (coarse)", Math.round(GRID_WIDTH / 8), "The same synthetic temperatures on a grid eight times coarser.");

// Wind: 48 hourly uint8 COGs (u, v and gust in mph, nodata 255). The u/v file is marked regolith:wind with style
// "overlay" (white streaks alone), and the gusts are a separate single-band animated layer, as in the weather app.
// A westerly jet that meanders over the north, and a slow storm drifting east across the middle of the country.
{
  mkdirSync(`${out}/wind`, { recursive: true });
  mkdirSync(`${out}/gust`, { recursive: true });
  const R = 6378137;
  const merc = (lon, lat) => [(R * lon * Math.PI) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
  const [w, s] = merc(-125, 24);
  const [e, n] = merc(-66.5, 49.6);
  const W = GRID_WIDTH;
  const H = Math.round((W * (n - s)) / (e - w));
  const times = Array.from({ length: 48 }, (_, k) => start + k * HOUR);
  const level = (mph) => Math.max(0, Math.min(254, Math.round(((mph + 60) / 120) * 254)));
  const band = (name, min, max, extra = {}) => ({
    name,
    nodata: 255,
    data_type: "uint8",
    scale: (max - min) / 254,
    offset: min,
    unit: "mph",
    statistics: { minimum: min, maximum: max },
    ...extra,
  });
  times.forEach((t, k) => {
    const px = new Uint8Array(W * H * 2);
    const gpx = new Uint8Array(W * H);
    const cx = -104 + k * 0.45;
    const cy = 38 + 3 * Math.sin(k / 10);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const lat = 24 + (1 - y / H) * 25.6;
        const lon = -125 + (x / W) * 58.5;
        const o = (y * W + x) * 2;
        // Jet: strongest near a wavy line around 45N.
        const jetLat = 45 + 3 * Math.sin(lon / 6 + k / 8);
        const jet = 38 * Math.exp(-(((lat - jetLat) / 3.5) ** 2));
        let u = 6 + jet;
        let v = jet * 0.25 * Math.cos(lon / 6 + k / 8);
        // Storm: counter-clockwise, strongest 3 degrees from its centre.
        const dx = (lon - cx) * Math.cos((lat * Math.PI) / 180);
        const dy = lat - cy;
        const r = Math.hypot(dx, dy) || 1e-6;
        const spin = 34 * (r / 3) * Math.exp(1 - r / 3);
        u += (-dy / r) * spin;
        v += (dx / r) * spin;
        const speed = Math.hypot(u, v);
        const gust = Math.min(80, speed * (1.3 + 0.15 * Math.sin(lon / 7 + k / 5)));
        px[o] = level(u);
        px[o + 1] = level(v);
        gpx[y * W + x] = Math.max(0, Math.min(254, Math.round((gust / 80) * 254)));
      }
    const geo = {
      ModelPixelScale: [(e - w) / W, (n - s) / H, 0],
      ModelTiepoint: [0, 0, 0, w, n, 0],
      GTModelTypeGeoKey: 1,
      GTRasterTypeGeoKey: 1,
      ProjectedCSTypeGeoKey: 3857,
      GDAL_NODATA: "255",
    };
    const tiff = writeArrayBuffer(px, {
      width: W,
      height: H,
      BitsPerSample: [8, 8],
      SampleFormat: [1, 1],
      PhotometricInterpretation: 1,
      ExtraSamples: [0],
      ...geo,
    });
    writeFileSync(`${out}/wind/w${k}.tif`, Buffer.from(tiff));
    const gtiff = writeArrayBuffer(gpx, { width: W, height: H, BitsPerSample: [8], SampleFormat: [1], PhotometricInterpretation: 1, ...geo });
    writeFileSync(`${out}/gust/g${k}.tif`, Buffer.from(gtiff));
    json(`gust/g${k}.json`, {
      type: "Feature",
      stac_version: "1.1.0",
      id: `g${k}`,
      bbox: [-125, 24, -66.5, 49.6],
      geometry: null,
      properties: { datetime: iso(t) },
      links: [],
      assets: {
        data: {
          href: `./g${k}.tif`,
          type: "image/tiff; application=geotiff",
          roles: ["data"],
          "proj:code": "EPSG:3857",
          "raster:bands": [band("gust_mph", 0, 80)],
          "render:colormap_name": "ylorrd",
          "render:rescale": [[0, 60]],
        },
      },
    });
    json(`wind/w${k}.json`, {
      type: "Feature",
      stac_version: "1.1.0",
      id: `w${k}`,
      bbox: [-125, 24, -66.5, 49.6],
      geometry: null,
      properties: { datetime: iso(t) },
      links: [],
      assets: {
        data: {
          href: `./w${k}.tif`,
          type: "image/tiff; application=geotiff",
          roles: ["data"],
          "proj:code": "EPSG:3857",
          "raster:bands": [band("u_mph", -60, 60), band("v_mph", -60, 60)],
        },
      },
    });
  });
  json("wind/collection.json", {
    type: "Collection",
    stac_version: "1.1.0",
    id: "wind",
    title: "Wind",
    description: "Synthetic hourly wind: u and v in one COG per hour, drawn as white streaks over other layers.",
    license: "CC0-1.0",
    extent: { spatial: { bbox: [[-125, 24, -66.5, 49.6]] }, temporal: { interval: [[iso(times[0]), iso(times.at(-1))]] } },
    "regolith:wind": { u: { asset: "data", band: 1 }, v: { asset: "data", band: 2 }, style: "overlay" },
    "regolith:animate": { interval: 400 },
    links: times.map((_, k) => ({ rel: "item", href: `./w${k}.json` })),
    assets: {},
  });
  json("gust/collection.json", {
    type: "Collection",
    stac_version: "1.1.0",
    id: "gust",
    title: "Wind gusts",
    description: "Synthetic hourly gusts: one single-band COG per hour.",
    license: "CC0-1.0",
    extent: { spatial: { bbox: [[-125, 24, -66.5, 49.6]] }, temporal: { interval: [[iso(times[0]), iso(times.at(-1))]] } },
    "regolith:animate": { interval: 400 },
    links: times.map((_, k) => ({ rel: "item", href: `./g${k}.json` })),
    assets: {},
  });
  children.push("./wind/collection.json", "./gust/collection.json");
}

if (reference) {
  if (!existsSync(`${out}/ref`)) symlinkSync(reference, `${out}/ref`);
  const countiesDir = `${reference}/boundaries/us-counties`;
  const counties = JSON.parse(readFileSync(`${countiesDir}/collection.json`, "utf8"));

  // County forecast: one row per county every 3 hours for 3 days, joined onto the reference county tiles.
  mkdirSync(`${out}/forecast`, { recursive: true });
  const file = await asyncBufferFromFile(`${countiesDir}/us-counties.parquet`);
  const rows = await parquetReadObjects({ file, compressors, columns: ["GEOID", "STATEFP"] });
  const times = Array.from({ length: 24 }, (_, k) => start + k * 3 * HOUR);
  const GEOID = [];
  const TIME = [];
  const TEMP = [];
  for (const t of times) {
    const hour = new Date(t).getUTCHours();
    for (const r of rows) {
      GEOID.push(r.GEOID);
      TIME.push(BigInt(t));
      TEMP.push(Math.round((Number(r.STATEFP) % 30) - 5 + 8 * Math.sin((hour / 24) * 2 * Math.PI) + (Number(r.GEOID) % 7)));
    }
  }
  parquetWriteFile({
    filename: `${out}/forecast/values.parquet`,
    columnData: [
      { name: "GEOID", data: GEOID, type: "STRING" },
      { name: "time", data: TIME, type: "INT64" },
      { name: "temp", data: TEMP, type: "INT32" },
    ],
  });
  json("forecast/collection.json", {
    type: "Collection",
    stac_version: "1.1.0",
    id: "forecast",
    title: "County temperature forecast",
    description: "Synthetic temperatures joined on GEOID.",
    license: "CC0-1.0",
    extent: { spatial: { bbox: [[-179, 18, -66, 72]] }, temporal: { interval: [[iso(times[0]), iso(times.at(-1))]] } },
    "table:columns": [
      { name: "GEOID" },
      { name: "time" },
      { name: "temp", title: "Air temperature", type: "int32", unit: "°C", description: "Air temperature at 2 m" },
    ],
    "regolith:join": { asset: "values", collection: counties.id, on: "GEOID", sourceLayer: "us-counties", timeColumn: "time", label: "NAME" },
    "regolith:zoom": { min: 5.2 },
    links: [],
    assets: { values: { href: "./values.parquet", type: "application/vnd.apache.parquet", roles: ["data"] } },
  });

  // PMTiles loop: one item per hour, plus a summary item covering the whole first day.
  mkdirSync(`${out}/loop`, { recursive: true });
  const tiles = ["us-counties/us-counties", "netherlands-provinces/netherlands-provinces", "boston-open-space/boston-open-space", "us-counties/us-counties"];
  const loopTimes = tiles.map((_, k) => start + k * HOUR);
  const dayStart = Math.floor(start / (24 * HOUR)) * 24 * HOUR;
  const item = (id, properties, tile) => ({
    type: "Feature",
    stac_version: "1.1.0",
    id,
    geometry: null,
    properties,
    links: [],
    assets: { visual: { href: `../ref/boundaries/${tile}.pmtiles`, type: "application/vnd.pmtiles", roles: ["visual"] } },
  });
  loopTimes.forEach((t, k) => json(`loop/h${k}.json`, item(`h${k}`, { datetime: iso(t) }, tiles[k])));
  json("loop/day.json", item("day", { datetime: null, start_datetime: iso(dayStart), end_datetime: iso(dayStart + 24 * HOUR - 1000) }, tiles[0]));
  json("loop/collection.json", {
    type: "Collection",
    stac_version: "1.1.0",
    id: "loop",
    title: "Hourly loop",
    description: "Synthetic: one PMTiles item per hour, plus a daily summary.",
    license: "CC0-1.0",
    extent: { spatial: { bbox: [[-179, 18, 10, 72]] }, temporal: { interval: [[iso(loopTimes[0]), iso(loopTimes.at(-1))]] } },
    links: [...loopTimes.map((_, k) => ({ rel: "item", href: `./h${k}.json` })), { rel: "item", href: "./day.json" }],
    assets: {},
  });
  children.push("./forecast/collection.json", "./loop/collection.json", "./ref/boundaries/us-counties/collection.json");
}

json("catalog.json", {
  type: "Catalog",
  id: "time-catalog",
  stac_version: "1.1.0",
  title: "Demo weather",
  description: "Made-up hourly weather for trying the time slider, animated rasters and wind. Not real data.",
  links: children.map((href) => ({ rel: "child", href })),
  // How the stock explorer opens this catalog with no props (docs/catalog-conventions.md): temperature with wind on top,
  // over the area of the weather grids. Left to itself a map would open on all the data, Alaska and Hawaii included.
  "regolith:viewer": {
    visible: ["grid-temp", "wind"],
    tools: ["catalog", "layers", "legend", "bookmarks", "measure", "downloads"],
    bookmarks: [{ name: "Front Range", bbox: [-106, 38.5, -104, 40.6] }],
    view: { bbox: [-125, 24, -66.5, 49.6] },
  },
});
console.log(`Wrote ${out}/catalog.json${reference ? "" : " (grid only: pass a Portolan reference catalog path for the joined forecast and loop)"}`);
