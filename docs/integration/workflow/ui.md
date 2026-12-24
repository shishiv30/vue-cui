# Workflow: screen, progress, animation

| Doc      | Build | Owner                               | Depends on                  | Updated    |
| -------- | ----- | ----------------------------------- | --------------------------- | ---------- |
| approved | todo  | ui-ux-designer, component-developer | [definition](definition.md) | 2026-12-23 |

## Step screen

Order: progress, heading (`h1`), one line of help, fields, actions.

- One primary button. Back is secondary. Buttons are at least 44px high.
- Labels above fields (`.form` + `.input`).
- Phone: one column; the action bar is `position: sticky; bottom: 0`, never `fixed`, because the keyboard can cover it.
- Tablet and desktop: one centered column.
- Enter submits. A single choice may go on by itself on click, never on arrow keys.

## Step component contract

```ts
props: {
	model: {
		data: object;
		value: unknown;
		answers: Readonly<Answers>;
		busy: boolean;
		error: string;
	}
}
emits: {
	change: [value];
	next: [value];
	back: [];
}
```

A step does not know its workflow. The host component sends the bus events. Tracking gets step ids, never answers.

## Progress: `WorkflowProgress`

A library component. It knows nothing about workflows; it draws a list.

```ts
interface WorkflowProgressUiModel {
	steps: {
		id: string;
		title: string;
		text?: string;
		state?: 'done' | 'active' | 'error';
		optional?: boolean;
	}[];
	readonly?: boolean;
	percent?: number; // only when the caller really knows it
	className?: string;
}
```

| State           | Class            | Interactive       | Read-only |
| --------------- | ---------------- | ----------------- | --------- |
| Coming          | none             | text              | text      |
| Now             | `.active`        | text              | text      |
| Done            | `.done`          | button, goes back | text      |
| Failed          | `.error`         | text              | text      |
| Before the lock | `.done.disabled` | text              | text      |

- A step skipped by a branch is not in the list.
- **Total known** (only fixed `next` ahead): "Step 2 of 4". **Not known:** "Step 2". No percentage then: it would jump backward.
- Interactive: `<nav aria-label="Progress"><ol>`. Read-only: `<ol>` only, no tab stop. Now: `aria-current="step"`. State is shown by icon and text, not color alone.
- Phone: the current title and a thin bar. Desktop: all titles.
- `Shifter` is a card scroller, so it is not a base for this.

## Animation

CSS only. No height measuring in JS.

- Height: `grid-template-rows` from `0fr` to `1fr`, as the FAQ in `Property.scss` does.
- Content: fade and a small slide. Next comes from the right, Back from the left.
- Progress and actions stay still.
- While Next waits for the server, the old step stays, with a loading button and `aria-busy`.
- After the change: focus the new heading. On error: focus the first bad field. Scroll only if the top is off screen.
- `prefers-reduced-motion`: no animation.

**Rule exception (user, 2026-12-23).** `design-principles.md` allows only `transform` and `opacity`. Add a narrow exception for `grid-template-rows` on content the user opened or moved to. Task WF-07 edits the rule.

Risk: both steps are on the page for a moment and stack vertically. Build a small story first. If it looks wrong, ask the user before dropping the height part.

## Flow messages

| State                | Behavior                | Text                                    |
| -------------------- | ----------------------- | --------------------------------------- |
| Loading              | Skeleton of fixed size  | "Loading…"                              |
| Save failed          | Keep answers, may go on | "We couldn't save. Try again."          |
| Resumed              | Open the saved step     | "Welcome back. Continue or start over." |
| Expired              | First step              | "This session expired. Start again."    |
| Newer in another tab | Load it                 | "Updated from another tab."             |
| Upstream down        | Keep answers, retry     | "Not available now. Try again soon."    |
| Sent                 | Locked                  | "Thanks. We got your request."          |

## Fix first (found in the code)

1. Radio inputs are hidden with `display: none`, so the keyboard cannot reach them.
2. Field errors sit inside the field and can cover the value. No `aria-invalid`.
3. `.btn.loading` changes only the cursor.

## Human check

- [ ] 375, 768 and 1280px: nothing overflows
- [ ] Phone keyboard open: the button is reachable
- [ ] The whole flow works by keyboard; focus is visible in both themes
- [ ] Animation is smooth both ways; reduced motion has none
- [ ] Refresh returns to the same step
