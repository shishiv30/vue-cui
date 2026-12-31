---
name: add-feature-flag
description: Add or use a Split (split.io) feature flag at the application layer in vue-cui — evaluate treatments server-side in controllers, pass them through the page model and Pinia so SSR and hydration agree, and keep components flag-agnostic. Use when gating a feature, running an experiment, or connecting the app to Split.
---

# Split feature flags (application layer)

**Status:** the adapter is built: `server/utils/split.ts`, `server/utils/splitFlags.ts`, `SPLIT_API_KEY` in `server/config.ts`, and local treatments in `data/split/local.json`. The Split package `@splitsoftware/splitio` is still not installed. Without a key, treatments come from the local file. With a key, install the package first (step 1). Design: [experiments.md](../../../docs/integration/platform/experiments.md).

## Principle

Flags are an application decision. The server evaluates them once per request, and the result flows down as plain data. Components never import the Split SDK. They receive a model field, such as `variant: 'a' | 'b'` or `showMap: boolean`.

## 1. Connect to Split (one time)

The adapter already exists. Do this step only when live Split is needed.

- Install the Node SDK: `npm i @splitsoftware/splitio`. Ask the user before adding the dependency. The package is not installed yet.
- **Config:** `splitApiKey` comes from `SPLIT_API_KEY` in `server/config.ts`. Put the key in `.env.local`. Never commit keys.
- **Client:** `server/utils/split.ts` loads the SDK when a key is set. It waits with a timeout, and falls back to `control`.
  - **Local mode:** when no key is set, treatments come from `data/split/local.json` so dev works offline.
- **Traffic key:** a random anonymous ID from the session (`server/middleware/session.ts`). Attributes are things like `page_type`, `geo_state` and `device`.
- **Shutdown:** call `client.destroy()` on process exit.

## 2. Gate a feature

1. **Name the flag** in snake_case with a team prefix, e.g. `app_property_map_view`. List it in one constant file, `server/utils/splitFlags.ts`.
2. **Evaluate it once per request** with `split.searchTreatmentsByRequest(req)` (`server/utils/split.ts`). Flags currently land on first paint in page state. Treatments inside controller `get()` are not built yet.
3. **Map the treatment to a plain model field** in the page model, e.g. `model.flags = { mapView: flags[FLAG] === 'on' }`. `control` or an error means the default (off) experience.
4. **Pass it to the client.** Page state `flags` hydrates into Pinia (`client/src/store.ts`). SSR and the client must render the same variant, with no flicker.
5. **Components** receive the derived field through `model`. Never pass a raw treatment string to a component.
6. **Impressions:** Split records impressions on the server. If an experiment needs GA, emit a `track.experiment` bus event with `{ flag, treatment }` (see the `add-ga-event` skill).

## Clean up

When a flag reaches 100%, remove it from Split, from `splitFlags.ts`, from the controller and from the model field, in one change.

## Check

- Test the controller with the treatment stubbed `on`, `off` and `control`.
- Run the `verify` skill.
