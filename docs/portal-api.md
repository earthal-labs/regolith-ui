# Portal API

regolith-ui's portal components (sharing, groups, members, featured content) talk to a backend through one interface,
`PortalAdapter` ([`src/portal/types.ts`](../src/portal/types.ts)). You can implement it in the browser however you like,
or implement the REST routes below once and use `createHttpPortal`. The model is the usual web GIS portal: one organization,
members with roles, groups with owners and managers, and items shared with their owner only, groups, the organization or
everyone.

```tsx
const auth = useOidcAdapter({ issuer, clientId }); // or useClerkAdapter(), or your own AuthAdapter
const authFetch = useAuthFetch();
const portal = useMemo(() => createHttpPortal({ baseUrl: "/api/portal", fetch: authFetch }), [authFetch]);

<AuthProvider adapter={auth}>
  <PortalProvider adapter={portal}>
    <GroupsBrowser /> <MembersTable /> <ShareDialog … />
  </PortalProvider>
</AuthProvider>;
```

`createMemoryPortal(seed)` is an in-memory implementation for Storybook, tests and demos. It runs the same rules engine
a server can run (below), and its tests (`src/portal/portal.test.ts`, `src/portal/engine.test.ts`) are the reference for
a real backend.

## Running the rules on a server

Every rule on this page lives in one headless function, exported from `@earthal-labs/regolith-ui/core` (no React), so a
backend doesn't have to write them again:

```ts
import { claimMembership, createPortalEngine, emptyPortalState } from "@earthal-labs/regolith-ui/core";

let state = (await load()) ?? emptyPortalState(); // a new deploy starts with nothing
// On sign-in: match the verified token to a member (or refuse them).
const claim = claimMembership(state, { sub, email, emailVerified, name, adminEmail });
if (claim.changed) await save(claim.state); // only write when something changed
if (!claim.user) return unauthorized();
// Per request: run one call for that member, save only if it changed the state.
const engine = createPortalEngine(claim.state, { userId: claim.user.id });
const body = await engine.listGroups({ member: true });
if (engine.changed()) await save(engine.toState());
```

- `PortalState` is plain JSON: users, groups, members per group, sharing per item, featured content and roles. Store it
  as one record with a revision check, so two concurrent saves can't overwrite each other.
- The engine never changes the state it was given, and a call that throws keeps nothing it did before throwing.
- `claimMembership` matches, in order: a member whose id is the token's `sub` (null if disabled); an invited member
  with the same **verified** email, who becomes active with `sub` as their id (groups, memberships and items move with
  them); the deploy's admin email while the organization has no active administrator, who becomes one. Anyone else is
  null and is treated as signed out. An unverified email never matches.
- `engine.addItem(id, sharing?)` (needs `content:create`, private by default) and `engine.removeItem(id)` record items
  added and deleted through the backend's own flow. They aren't part of `PortalAdapter`.
- `newId` (default `crypto.randomUUID()`) and `now` are options, for tests and for ids a backend already has.

## Rules a backend must keep

The components only decide what to show. **The backend checks every request**: who is asking (from the session or
bearer token), what their role allows, and whether they can see the thing they named.

1. **Nothing restricted leaks.** A list holds only what the caller can see. A group or item the caller can't see is
   answered exactly like one that doesn't exist (404, or `null` from the adapter), and is never counted, named or
   listed with a flag. Featured content, group item counts and an item's group list are filtered the same way.
2. **Only public things can be featured.** The home page is for everyone.
3. **Saving sharing never removes a share the caller couldn't see.** If an administrator shared an item with a group
   the owner can't see, the owner's save keeps that group.
4. **The organization always has an active administrator.** Refuse changes that would leave none.
5. **The sign-in provider proves identity only.** Roles, groups and memberships are the portal's own data, so swapping
   providers (Cognito, Keycloak, Clerk) loses nothing. Members are matched by the token's `sub`, invitations by email.
6. **A disabled member is signed out**: `/me` answers 401 for them and every other call refuses them.

## Roles and privileges

Components look only at privileges, so a backend can define its own roles. The built-ins (`BUILT_IN_ROLES`):

| Privilege           | Viewer | Contributor | Publisher | Administrator |
| ------------------- | :----: | :---------: | :-------: | :-----------: |
| `groups:join`       |   ✓    |      ✓      |     ✓     |       ✓       |
| `members:view`      |   ✓    |      ✓      |     ✓     |       ✓       |
| `groups:create`     |        |      ✓      |     ✓     |       ✓       |
| `share:groups`      |        |      ✓      |     ✓     |       ✓       |
| `share:org`         |        |      ✓      |     ✓     |       ✓       |
| `content:edit-own`  |        |      ✓      |     ✓     |       ✓       |
| `share:public`      |        |             |     ✓     |       ✓       |
| `content:create`    |        |             |     ✓     |       ✓       |
| `content:edit-any`  |        |             |           |       ✓       |
| `groups:manage-any` |        |             |           |       ✓       |
| `members:manage`    |        |             |           |       ✓       |
| `portal:configure`  |        |             |           |       ✓       |

Who may see what:

- **A group** is visible to its members, to everyone signed in when its access is `org`, to everyone when `public`,
  and to holders of `groups:manage-any`.
- **An item** is visible to everyone when `public`, to everyone signed in when `org`, otherwise to its owner, members
  of a group it is shared with, and holders of `content:edit-any`. An item the backend has no sharing record for is an
  ordinary public catalog item.
- **An item's sharing** is shown and changed by its owner (with `content:edit-own`) and holders of `content:edit-any`.
  Its access may be at most what `share:org` / `share:public` allow, and new groups must be ones the caller belongs to
  (or any group, with `groups:manage-any`).
- **A group's members** are changed by its owner, its managers and holders of `groups:manage-any`. Members may leave;
  the owner can't leave or be removed.
- **Roles are given within one's own privileges.** Inviting someone, changing a member's role or status, and removing a
  member need `members:manage`, and every privilege of both the member's current role and the new one (403 otherwise).
  So a custom role that may manage members can't make anyone, its holder included, an administrator.
- **Members' emails and last sign-in** go only to holders of `members:manage`; others see names and roles of active
  members.

## Routes

All JSON. Errors answer `{ "message": "…" }` with a message fit to show to the person, and the status below.
Item ids are collection ids, URL-encoded (they may contain `/`).

| Method and path                      | Body                                          | Answer                                                   |
| ------------------------------------ | --------------------------------------------- | -------------------------------------------------------- |
| `GET /me`                            |                                               | `PortalSelf`, or 401 when nobody is signed in            |
| `PATCH /me`                          | `ProfileEdit` (`name`, `imageUrl`)            | `PortalSelf`; the caller's own name and https picture    |
| `DELETE /me`                         |                                               | 204; the caller leaves (Settings, Delete account)        |
| `GET /roles`                         |                                               | `PortalRole[]`                                           |
| `GET /users?query=&role=&status=`    |                                               | `PortalUser[]`                                           |
| `POST /users`                        | `{ email, name?, role }`                      | the invited `PortalUser` (status `invited`)              |
| `POST /users/bulk`                   | `{ invitations: Invitation[] }` (at most 100) | `InviteOutcome[]`, one per invitation, in order          |
| `PATCH /users/:id`                   | `{ role?, status?: "active" \| "disabled" }`  | `PortalUser`                                             |
| `DELETE /users/:id`                  |                                               | 204                                                      |
| `GET /groups?query=&member=true`     |                                               | `PortalGroup[]` with `memberCount`, `itemCount`          |
| `GET /groups/:id`                    |                                               | `PortalGroup`, or 404                                    |
| `POST /groups`                       | `NewGroup`                                    | `PortalGroup` (caller is owner)                          |
| `PATCH /groups/:id`                  | part of `NewGroup`                            | `PortalGroup`                                            |
| `DELETE /groups/:id`                 |                                               | 204; also removes it from items and featured content     |
| `GET /groups/:id/members`            |                                               | `GroupMember[]`                                          |
| `POST /groups/:id/members`           | `{ userIds: string[] }`                       | `GroupMember[]`                                          |
| `PATCH /groups/:id/members/:userId`  | `{ role: "manager" \| "member" }`             | `GroupMember[]`                                          |
| `DELETE /groups/:id/members/:userId` |                                               | `GroupMember[]`                                          |
| `POST /groups/:id/join`              |                                               | 204; only for `join: "open"` groups                      |
| `POST /groups/:id/leave`             |                                               | 204                                                      |
| `GET /groups/:id/items`              |                                               | item ids (`string[]`)                                    |
| `GET /items/:id/sharing`             |                                               | `ItemSharing`, or 404/403 when the caller may not see it |
| `PUT /items/:id/sharing`             | `{ access, groups }`                          | `ItemSharing`                                            |
| `GET /items/mine`                    |                                               | item ids the caller owns                                 |
| `PATCH /items/:id/details`           | `ItemDetailsEdit`                             | 204; the dataset's details written to its collection     |
| `GET /featured`                      |                                               | `FeaturedContent`                                        |
| `PUT /featured`                      | `FeaturedContent`                             | `FeaturedContent`                                        |

`ItemSharing.filesPublic` is `true` when a backend uses sharing only to decide who _finds_ an item (catalogs, search,
Home) and leaves its files open to anyone with a link. The share dialog then says so for any level but public. Leave it
out when the backend protects what it hides.

A backend that can also protect an item's files sends `protectFiles` (`true` or `false`) with the sharing, and
`filesMoving: true` while it moves them after a change. The share dialog then offers "Protect its files too" for any
level but public, and `PUT .../sharing` carries `protectFiles` back. Making the item public opens its files again.
`filesFailed: true` says the last move didn't finish; saving again retries.

A web map can't be shared wider than its layers: everyone who can open it must see every layer. A backend that checks
this answers `PUT .../sharing` for a map with 409 and `{ message, layers: [{ id, title, access }] }`, the layers shared
more narrowly. The share dialog lists them and offers "Share the layers too", which sends the same sharing with
`shareLayers: true`; the backend then widens each layer the caller may change, or refuses the whole change. Cancel
leaves the map as it was.

`POST /users/bulk` invites several people at once (the `BulkInviteDialog`, from a CSV file). Each invitation stands
alone: the answer is `{ email, ok: true, user }` or `{ email, ok: false, message, status }` for each, and the valid ones
are saved even when others are refused (409 already a member or invited, 400 a bad email or role). A list over 100 is
refused whole (413); the dialog sends batches of 50. A backend that also creates sign-ins (and sends their emails) does
it per invitation, and answers `ok: false` with the reason for any it couldn't, without saving that one. The route is
optional: a backend without it answers 404 on `POST /users/bulk`, and `PortalAdapter.inviteUsers` may be left out, in
which case the dialog calls `POST /users` once per person.

`FeaturedContent` also carries the Home page's own design as `home` (`HomeContent`: `title`, `tagline`, `image`,
`align`, `search`, `featured`). A `PUT /featured` without `home` keeps the saved one. The engine trims the text, keeps a
picture only if it is an `https://` address or a path on the site, and drops unknown fields.

It also carries the site's brand as `site` (`SiteBrand`: `name`, `logo`, `favicon`, `accent`, `language`, `languageMenu`), set on Organization >
Site. A `PUT /featured` without `site` keeps the saved one. The engine keeps a name of up to 80 characters, pictures
only as `https://` addresses, site paths or `data:image/(png|jpeg|gif|webp|svg+xml);base64` of up to 40,000 characters,
an accent only as `#rrggbb`, `language` (the catalog language the site opens in: `auto` for the visitor's browser, or a
language tag such as `de`) and `languageMenu: false` to hide the language menu. `GET /featured` answers signed-out visitors too, since every page's bar shows the brand.

`PATCH /items/:id/details` is optional (`updateItemDetails`). It is allowed to the item's owner with
`content:edit-own` and to anyone with `content:edit-any` (`engine.canEditItemDetails`); the backend cleans the body with
`itemDetailsFields` and writes it into the collection with `applyItemDetails`, both from the core entry. Web maps change
their details through the web map API instead.

## Optional routes (v0.37)

`createHttpPortal({ features })` turns these on by name; a backend serves only the ones it lists, and each page or
button that needs one stays hidden without it. The engine (core entry) does the checks and the record keeping for the
first three; the rest touch the catalog's files, which only the backend can.

| Feature    | Method and path           | Body                    | Answer                                                                                                                        |
| ---------- | ------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `settings` | `GET /settings`           |                         | `OrganizationSettings` (administrators)                                                                                       |
|            | `PUT /settings`           | `OrganizationSettings`  | `OrganizationSettings`, cleaned by `settingsFields`                                                                           |
| `roles`    | `POST /roles`             | `PortalRole` without id | the saved `PortalRole` (id from its title)                                                                                    |
|            | `PUT /roles/:id`          | `PortalRole`            | the saved `PortalRole`; built-in roles are refused (409)                                                                      |
|            | `DELETE /roles/:id`       |                         | 204; 409 while anyone holds it or it is the starting role                                                                     |
| `activity` | `GET /activity`           |                         | `ActivityEntry[]`, newest first. With `?since=`, a backend that archives entries may reach past `MAX_ACTIVITY`                |
| `delete`   | `DELETE /items/:id`       |                         | 204; the dataset's files and its catalog entry are gone                                                                       |
| `history`  | `POST /items/:id/restore` | `{ version }`           | 204; the files as they were at that version, as a new version                                                                 |
| `styles`   | `POST /items/:id/styles`  | `SavedStyle`            | 204; a Portolan `style` asset on the collection                                                                               |
| `health`   | `GET /health`             |                         | `HealthReport` of the last catalog check                                                                                      |
|            | `POST /health`            |                         | `HealthReport` with `state: "running"`; poll `GET` until done                                                                 |
| `usage`    | `GET /usage`              |                         | `UsageReport`: counts, catalog bytes, a billing link                                                                          |
| `links`    | `POST /items/:id/links`   | `{ days }`              | `FileLinks`: a signed query string for every file of a protected item, and when it stops working; 409 if the files are public |
| `tokens`   | `GET /me/tokens`          |                         | `AccessToken[]`: the caller's tokens, never their secrets                                                                     |
|            | `POST /me/tokens`         | `{ name, days }`        | `NewAccessToken`, the secret in `token` (shown once); sent later as `Authorization: Bearer <token>`                           |
|            | `DELETE /me/tokens/:id`   |                         | 204; the token stops working at once                                                                                          |
| `basemaps` | `POST /basemaps`          | `{ name, size }`        | `{ upload, url, headers? }`: PUT the `.pmtiles` file to `upload`; `url` is its address on the site (administrators)           |

A `HealthReport` finding carries `severity`, `message`, and when the checker says: `rule` (the validator's id, such as `PTL-AST-010`), `fix`, `requirement` (the rule in plain words), `remediation` (`auto`, `instruct` or `external`) and `dataset`. Organization > Status grades the catalog from these and the catalog's own JSON (`gradeCatalog`), and lists each finding under the rubric area it counts against (`findingArea`).

`OrganizationSettings` holds who may join (`joinDomains`: people whose verified email is at one of these domains
become members on first sign-in, as `defaultRole`), the role invitations start with (`defaultRole`), and what new
content gets (`defaultAccess`, `defaultLicense`), and the catalog check rules an administrator has accepted
(`acceptedFindings`, rule ids such as `PTL-PRO-002`), which Status lists apart and leaves out of its counts. Only offer domain joining (`CatalogPortalApp domainJoin`) when the
sign-in provider lets new people sign up at all.

The engine keeps an activity log in its state (`record(action, target)` for things it doesn't do itself, such as a
publish or a restore). `FeaturedContent` also carries `profile` (the organization's name, contact and credit, which a
backend writes into the root catalog's host provider), `map` (the basemap, opening area and units maps start with) and
`footer` (up to six links along the foot of every page) and `banner` (an organization-wide notice under the site bar:
`enabled`, `message` up to 280 characters of plain text, `tone` info, warning or critical, an optional `link`, an
optional `starts`/`ends` window in ISO 8601, and `dismissible`). `getFeatured` gives everyone a banner that is on, and
gives a banner that is off only to administrators (it is their draft). Saving one with no words and off removes it.
`errors` holds the site's own words for its error pages (`notFound`, `signIn`, `noAccess`, `error`; each an optional
`title` of up to 80 characters and `message` of up to 280, plain text); empty ones keep the library's, and a
`PUT /featured` without `errors` keeps the saved ones.

History reads `versions.json` beside each collection (Portolan's version log), so `GET` needs no route; only restoring
does. A saved style is written as `styles/<slug>.json` beside the collection with roles `["style"]`, plus `"default"`
on the one maps open with (and copied into `regolith:symbology`).

Statuses: 400 bad input, 401 not signed in, 403 not allowed, 404 missing or not visible, 409 a clash (duplicate email,
last administrator, owner leaving).

## What this does not do

- **It doesn't protect data files.** Changing an item's sharing here must also change what the data host serves. In
  Regolith, public items stay in the public catalog and restricted ones move behind signed cookies; a catalog JSON the
  caller can read never mentions an item they can't.
- **It doesn't send email.** How an invitation reaches someone (Cognito's invite email, your own) is the backend's job.
