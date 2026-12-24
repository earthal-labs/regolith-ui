// The documentation site at https://earthal-labs.github.io/regolith-ui/. Pages come from ../docs (scripts/sync-docs.mjs);
// the component gallery (Storybook) and the starter's live demo are built into /gallery/ and /demo/ by the Pages workflow.
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import llmsTxt from "starlight-llms-txt";

// Old gallery links (https://earthal-labs.github.io/regolith-ui/?path=...) open the same story in /gallery/.
const galleryRedirect = `if (location.search.startsWith("?path=")) {
  location.replace(location.search.includes("getting-started--docs") ? "getting-started/" : "gallery/" + location.search);
}`;

export default defineConfig({
  site: "https://earthal-labs.github.io",
  base: "/regolith-ui",
  trailingSlash: "always",
  integrations: [
    starlight({
      title: "Regolith-UI",
      description: "React components that turn a Portolan catalog URL into a working map, catalog and portal.",
      logo: { light: "./src/assets/brand/regolith-ui-mark.svg", dark: "./src/assets/brand/regolith-ui-mark.svg", alt: "" },
      favicon: "/brand/regolith-ui-mark-small.svg",
      customCss: ["./src/styles/theme.css"],
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/earthal-labs/regolith-ui" }],
      editLink: { baseUrl: "https://github.com/earthal-labs/regolith-ui/edit/main/site/" },
      lastUpdated: false,
      head: [{ tag: "script", content: galleryRedirect }],
      plugins: [llmsTxt({ projectName: "regolith-ui", description: "React components for Portolan catalogs: maps, catalogs and portals from a catalog URL." })],
      sidebar: [
        {
          label: "Start here",
          items: [
            "getting-started",
            { label: "Gallery", link: "/gallery/" },
            { label: "Live demo", link: "/demo/" },
            { label: "Hosted plans", link: "https://www.earthallabs.com/pricing#regolith" },
            "ai",
          ],
        },
        { label: "Guides", items: ["static-sites", "catalog-conventions", "projections", "basemaps", "translations"] },
        { label: "Backends", items: ["portal-api", "webmap-api"] },
        { label: "Reference", items: ["reference", { label: "Changelog", link: "https://github.com/earthal-labs/regolith-ui/blob/main/CHANGELOG.md" }] },
      ],
    }),
  ],
});
