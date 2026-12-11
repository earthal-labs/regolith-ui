# Security policy

## Reporting a vulnerability

Please report security problems privately, not in a public issue: use **Report a vulnerability** on this repository's
[Security tab](https://github.com/earthal-labs/regolith-ui/security/advisories/new). Include what you found, how to
reproduce it, and the regolith-ui version.

We'll acknowledge your report, keep you posted while we work on it, fix a confirmed problem in a release and publish an
advisory once the fix is out. We credit reporters who want to be named.

## Supported versions

regolith-ui is pre-1.0. Fixes go into the latest release only; pin the newest tag.

## Scope

In scope: the components, hooks, templates and headless core in this repository, for example a catalog value that runs
script, a link that escapes `safeHref`, or the OIDC helper mishandling tokens. Remember that the auth components only
decide what to show: data a server sends to anyone isn't protected by hiding it in the UI, and that is not a library
vulnerability. A problem in a Regolith stack belongs in [regolith](https://github.com/earthal-labs/regolith/security).

What the components send to outside services and keep in the browser is in the README, under "Outside services,
privacy and security".
