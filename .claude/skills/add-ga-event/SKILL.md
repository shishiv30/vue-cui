---
name: add-ga-event
description: Add a tracked event in vue-cui — list it in helpers/trackEvents.ts and emit `track` on the one event bus; the collector posts batches to /api/track. Use when a page or component needs analytics, when defining event names or data keys, or when wiring GA4.
---

# Tracking events

**Status:** the collector (`client/src/utils/track.ts`), `POST /api/track`, and GA4 (`client/src/utils/ga.ts`) are built. `GA_ID` may still be empty: then GA loads nothing. Design: [tracking.md](../../../docs/integration/platform/tracking.md).

## Principle

Never call `gtag` or `dataLayer`. Say what happened on the one bus (`client/src/utils/event.ts`).

## Add an event

1. List it in `TRACK_EVENTS` (`helpers/trackEvents.ts`): `<object>_<action>` -> allowed `data` keys and the GA event name.
2. Emit exactly `track`:

   ```ts
   emit('track', { component: 'workflow', event: 'workflow_step', data: { id, version, step } });
   ```

   Never `track.x`: a namespaced emit skips the collector.
3. Unknown events and keys are dropped. Values are booleans, integers 0 to 1000000, or code names (letter first; letters, digits, `_` and `-`; max 64).
4. Never email, phone, name, address, answers, amounts or search text.

## Delivery

`installTracking()` in `client/src/main.ts` batches to `POST /api/track`, which writes log lines. App only, not a library export.

GA4: `installGa` in `client/src/main.ts` listens on `track.ga`. It maps our event to the GA name in `TRACK_EVENTS`. Empty `GA_ID`: no script, no request, no listener.

## Check

`test/api.track.test.js`, then the `verify` skill.
