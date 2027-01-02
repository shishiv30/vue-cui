# REQ-20261229-header-menu: Reorganized header menu

| Field        | Value                            |
| ------------ | -------------------------------- |
| Status       | done (user visual check pending) |
| Owner (dev)  | application-developer            |
| Requested by | user                             |
| Branch / PR  | master                           |
| Release      | —                                |
| Related docs | —                                |

## Why

The flat header menu had separate Geo and Trends entries, and Trends was fixed to Austin.

## Scope

- In: header menu order and submenus, "Sign In" label in the header.
- Out: header component and CSS, sign-in dialog text.

## Requirements

- [x] R1 Menu: Home, Property, Document (Geo Demo, Storybook, Layout Demo), Sign In (signed out) or user circle.
- [x] R2 Property has "Geo Trends" only on a property search, listing or trends page with a geo; no item for a state or county (no trends page).

## Acceptance criteria

- [x] AC1 `test/header.menu.ssr.test.js` passes.
- [ ] User checks the menu on desktop and phone.

## Design and decisions

Geo Trends is added in `client/src/pages/usePageHeader.ts`, gated by route name, so a geo left in the store does not show. Sitemap pages have none (their first paint carries no geo).

## Changelog

- 2026-12-29: created and built (application-developer)
- 2026-12-30: phone drawer also lists the signed-in user (`header-menu-user`, Profile, Log out); circle unchanged; hidden from tablet up (component-developer)
- 2026-12-31: Layout Demo added to the Document menu, below Storybook. `/layout` stays.
- 2026-12-31: Layout Demo removed from the public header menu. `/layout` stays.
- 2026-12-31: Layout Demo restored to the Document menu, below Storybook. The later removal dropped this morning's change.
- 2027-01-01: Document menu adds Geo Search → `/about/geosearch`.
