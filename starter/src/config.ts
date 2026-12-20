import type { SiteContent } from "@earthal-labs/regolith-ui";

/**
 * Your Portolan catalog. A full URL (its host must allow this site in CORS and answer range requests), or a path when
 * the catalog is published with the site, for example in public/catalog/. Set VITE_CATALOG_URL when building to
 * change it without editing this file.
 */
export const CATALOG_URL: string = import.meta.env.VITE_CATALOG_URL || "./catalog/catalog.json";

/**
 * What a Regolith deploy keeps on Organization > Site. Every field is optional, and the catalog's
 * "regolith:viewer".site can set the same ones; these win. See the library's docs/static-sites.md.
 */
export const SITE: SiteContent = {
  // site: { name: "Open data", logo: "./logo.svg", accent: "#1d5fb8", language: "auto" },
  // home: { title: "Open data", tagline: "Maps and tables, free to use.", image: "./home.jpg" },
  // items: ["parks", "rivers"],
  // footer: [{ label: "Privacy", href: "./privacy.html" }],
  // banner: { message: "Planned maintenance on Sunday.", tone: "info" },
  // map: {
  //   bbox: [4.0, 51.85, 4.6, 52.05], // where maps open: west, south, east, north
  //   basemap: "own",
  //   basemaps: [{ id: "own", title: "Our basemap", url: "./basemap.pmtiles" }],
  //   allowOnlineBasemaps: false,
  // },
};
