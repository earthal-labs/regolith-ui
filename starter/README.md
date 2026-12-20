# Static data portal starter

A data portal for one [Portolan](https://github.com/portolan-sdi/portolan-spec) catalog, built to plain files you can
host anywhere: GitHub Pages, an S3 bucket, any web server. Home, a searchable catalog, item pages with tables and
charts, and a map, with no backend.

## Use it

1. Copy this folder into a new repository.
2. Point it at your catalog in `src/config.ts` (or put the catalog in `public/catalog/`).
3. `pnpm install`, then `pnpm dev` to see it and `pnpm build` for the site in `dist/`.

Name, logo, Home, featured datasets, footer links, a banner and map defaults go in `SITE` in `src/config.ts`, or in
the catalog's `"regolith:viewer".site`. The fields are in the library's
[static sites guide](https://github.com/earthal-labs/regolith-ui/blob/main/docs/static-sites.md), which also shows
how to add a map page with every layer.

## Publish on GitHub Pages

`.github/workflows/pages.yml` builds and publishes on every push to `main`. In the repository's settings, set Pages >
Source to GitHub Actions. The site uses relative paths, so it works at `https://<user>.github.io/<repo>/` as it is.

## Your catalog's host

A catalog on another host must allow this site's address in CORS and answer byte-range requests, as the Portolan spec's
Data Storage section requires. Check it with `pnpm exec regolith-check-catalog <catalog URL>`, which comes with the library.
