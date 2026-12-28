# Common components: plan

| Doc      | Build | Owner               | Depends on | Updated    |
| -------- | ----- | ------------------- | ---------- | ---------- |
| approved | doing | component-developer | —          | 2026-12-24 |

Reuse first (charter §10). Of the parts the outside plan lists, few are new.

| Part              | Decision                    | What to do                                                                                                                                       | Task   |
| ----------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| Price range       | **Exists**                  | `GroupDropdown` with `Ranger` or `RangeSlider`. Nothing to build                                                                                 | —      |
| Favorite button   | **Exists**                  | Heart in `Article`. Take it out into its own component only when a second place needs it                                                         | ACC-10 |
| Date picker       | **Built**                   | `DatePicker.vue` (date only). Time and datetime: [REQ-20261219-datetime-pickers](../../../notes/requirements/REQ-20261219-datetime-pickers.md)   | CMP-01 |
| Workflow progress | **Built**                   | `WorkflowProgress.vue`; [workflow/ui.md](../workflow/ui.md)                                                                                      | WF-06  |
| 6-digit code      | **Built**                   | `Passcode.vue` and `utils/sendLock.ts` (60 s "Send again" lock). [REQ-20261227](../../../notes/requirements/REQ-20261227-email-first-sign-in.md) |        |
| Lead form         | **App form, not library**   | It has business fields and consent. [apps/lead.md](../apps/lead.md)                                                                              | APP-01 |
| Sign-in           | **App dialog, not library** | [account/design.md](../account/design.md)                                                                                                        | ACC-04 |
| Video player      | **Later**                   | `Player` is an image slideshow. Start with the native `<video controls>`. Build a component only for a real page                                 | CMP-02 |

## Rules for all

- A library component never calls an API, tracks, or reads a feature flag. It takes a `model` and emits events. The page does the rest.
- No CSS in `.vue` files. States are CSS classes.
- A new component has a model, a story, an export and a `dts.include` entry.
- Business forms live in `client/src/pages/`.

## Tasks

| Task   | Do                                  | Check             |
| ------ | ----------------------------------- | ----------------- |
| CMP-01 | Date picker, by its own requirement | Its own criteria  |
| CMP-02 | Video player, when a page needs it  | Decide at kickoff |
