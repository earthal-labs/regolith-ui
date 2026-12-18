# Coding with AI

The library ships three things for AI coding assistants.

- **An agent skill.** `npx skills add earthal-labs/regolith-ui` installs [skills/regolith-ui](../skills/regolith-ui/SKILL.md)
  for your assistant: how to set the library up, which template or component to reach for, and the rules that keep
  an app working (worker URL, content security policy, catalog fields, auth).
- **Docs as plain text.** [llms.txt](https://earthal-labs.github.io/regolith-ui/llms.txt) lists every page, and
  [llms-full.txt](https://earthal-labs.github.io/regolith-ui/llms-full.txt) is the whole site in one file to paste or
  point an assistant at.
- **A catalog check.** `npx regolith-check-catalog <catalog URL>` prints what a catalog is missing for the library to
  draw it, so an assistant can fix a catalog without guessing.

For the catalogs themselves, the Portolan project publishes its own skills for creating and publishing catalogs
(`npx skills add portolan-sdi/portolan-skills`).
