/** Catalog-style Markdown with every construct the renderer supports, plus HTML that must stay text. */
export const SAMPLE_MARKDOWN = `## About

Hourly **air temperature** over the lower 48 states, sharpened to a _3 km_ grid.

- Updated every 6 hours
- Seven days ahead

| Variable | Unit | Range |
| :--- | :---: | ---: |
| Temperature | °F | -40 to 120 |
| Dew point | °F | -40 to 90 |

> Experimental. See [the method](https://example.org/method).

Typed HTML stays text: <script>alert(1)</script>`;
