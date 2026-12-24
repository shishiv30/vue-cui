---
name: add-ga-event
description: Add a tracked event in vue-cui — list it in helpers/trackEvents.ts and emit `track` on the one event bus; the collector posts batches to /api/track. Use when a page or component needs analytics, when defining event names or data keys, or when wiring GA4 (not built yet).
---

# Tracking events

**Status:** the collector (`client/src/utils/track.ts`) and `POST /api/track` are built. GA4 (PLT-03) is not. Design: [tracking.md](../../../docs/integration/platform/tracking.md).

## Principle

Never call `gtag` or `dataLayer`. Say what happened on the one bus (`client/src/utils/event.ts`).

## Add an event

1. List it in `TRACK_EVENTS` (`helpers/trackEvents.ts`): `<object>_<action>` -> allowed `data` keys.
2. Emit exactly `track`:

   ```ts
   emit('track', { component: 'workflow', event: 'workflow_step', data: { id, version, step } });
   ```

   Never `track.x`: a namespaced emit skips the collector.
3. Unknown events and keys are dropped. Values are booleans, integers 0 to 1000000, or code names (letter first; letters, digits, `_` and `-`; max 64).
4. Never email, phone, name, address, answers, amounts or search text.

## Delivery

`installTracking()` in `client/src/main.ts` batches to `POST /api/track`, which writes log lines. App only, not a library export.

GA4 later: a second `on('track.<namespace>')` listener with one table (our event -> GA event).

## Check

`test/api.track.test.js`, then the `verify` skill.
