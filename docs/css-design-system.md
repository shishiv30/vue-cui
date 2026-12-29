# Pure CSS Design System: Variable Rules and Design Principles

> Version: reviewed against the current `client/scss/` code (2026-12-08)
> Purpose: the layering rules, naming conventions and base token list for the project's CSS custom properties (CSS vars), plus the known gaps. A baseline for a future "universally adaptive responsive approach".

---

## Summary

Pure's styles use no CSS framework (no Tailwind, no CSS-in-JS). Dart Sass compiles them through Vite into `[name].min.css`.

The core idea is not "writing styles". It is **a value-passing chain built from CSS custom properties, which any ancestor can re-route**. SCSS does only two compile-time jobs: media-query breakpoints (`$screen-*`) and icon code points (`$icon-*`). Everything else is a `--*` variable that can be overridden at runtime.

The project declares about **650 custom properties** across 32 source files. The authoritative file is `client/scss/_theme.default.scss` (618 lines, light and dark values).

---

## 1. Architecture: three token layers

Three layers exist. The lower the layer, the more semantic and the closer to the component:

```
Layer 1  Channel primitives          :root
         --color-root-major-hue: 216
         --color-root-major-saturation: 100%
         --color-root-major-lightness: 38%
                        ↓ assembled by hsl()
Layer 2  Semantic roles              body
         --color-major: hsl(hue, sat, light)
         --color / --color-bg / --color-border   ← context aliases
                        ↓ derived in bulk by comp-color() / comp-size()
Layer 3  Component contract          .btn / .input / ...
         --btn-color / --btn-color-bg / --btn-size / --btn-font-size
```

### Principle 1: the atom of color is the HSL channel, not the color value

The project **stores no colors, only hue / saturation / lightness channels**. `hsl()` assembles the final color in layer 2:

```scss
--color-major: hsl(
	var(--color-root-major-hue),
	var(--color-root-major-saturation),
	var(--color-major-lightness)
);
```

Benefit: re-theming means changing one `--color-root-major-hue` (declared in `client/scss/_theme.default.scss`). The server-side inline theme (`data/comps/theme.js` + `comp_theme`) was removed together with EJS.

Dark mode works the same way: it flips only the lightness channel and rewrites no color value.

### Principle 2: variables re-route through DOM inheritance, not selector stacking

A component never reads a global token directly. It reads its own `--<comp>-*`, and `--<comp>-*` points to the context aliases `--color` / `--color-bg`. Any ancestor that rewrites `--color` re-routes the whole subtree, with no extra selector specificity.

`comp-color($name)` (`client/scss/mixins/_color.scss`) keeps one set of `--<comp>-color*` tokens. `.active` points that same set at the active palette, so components do not restyle color, background, or border inside `&.active`.

```scss
@mixin comp-color($name) {
	.#{$name} {
		--#{$name}-border-weight: 1px;
		&:not(.active) {
			--#{$name}-color: var(--color);
			--#{$name}-color-bg: var(--color-bg);
			--#{$name}-color-border: var(--color-border);
			--#{$name}-color-hover: var(--color-hover);
			--#{$name}-color-border-hover: var(--color-border-hover);
			--#{$name}-color-bg-hover: var(--color-bg-hover);
		}
		&.active {
			--#{$name}-color: var(--color-active);
			--#{$name}-color-bg: var(--color-active-bg);
			--#{$name}-color-border: var(--color-active-border);
			--#{$name}-color-hover: var(--color-active-hover);
			--#{$name}-color-bg-hover: var(--color-active-bg-hover);
			--#{$name}-color-border-hover: var(--color-active-border-hover);
		}
	}
}
```

The companion `color()` mixin (`client/scss/mixins/_color.scss:23`) defines 7 semantic classes `.default .gray .major .minor .danger .safe .tip`. Each class rewrites the `--color` alias family to the matching role. Hover values come from the theme's `-hover` channels (for example `--color-hover: var(--color-root-hover)`), not from `color-mix()`.

`_header.scss:28-72` is the fullest example of this principle. The dark header wires child-component tokens to its own tokens, so inputs and buttons invert automatically:

```scss
--input-color: var(--header-color);
--input-color-bg: var(--header-color-bg);
--btn-color: var(--header-color);
--btn-color-bg: var(--header-color-bg);
```

### Principle 3: sizes use T-shirt steps, not per-property tweaks

`comp-size($name, $width, $radius, $default)` (`client/scss/mixins/_size.scss:4`) gives every component four steps, `tiny / small / normal / large`, and rewrites gap, font-size, font-weight, size, line-height and radius at once. `$radius` picks the radius rule, `'container'` (default) or `'form'` (see §2.3). `$default: 'large'` makes the bare `.name` use the large step (default `'normal'`; `dialog` uses `'large'`):

```scss
&,
&.normal {
	--#{$name}-gap: var(--g1);
	--#{$name}-font-size: var(--font-size-5);
	--#{$name}-font-weight: var(--font-weight-regular);
	--#{$name}-size: var(--comp-size-3);
	--#{$name}-line-height: var(--line-height-3);
	--#{$name}-radius: #{$r-normal};
}
&.tiny {
	--#{$name}-gap: 0rem; // unit needed inside calc()
	--#{$name}-font-size: var(--font-size-6);
	--#{$name}-size: var(--comp-size-1);
}
&.large {
	--#{$name}-font-size: var(--font-size-4);
	--#{$name}-size: var(--comp-size-4);
	--#{$name}-border-weight: 2px;
}
```

The component itself only consumes tokens, with no hard-coded sizes (`_button.scss:28-29`):

```scss
font-size: var(--btn-font-size);
height: var(--btn-size);
```

### Principle 4: responsive design changes the variable's value, not the property's value

**This is the responsive idea most worth keeping.** Media queries never write `width` / `font-size`. They only reassign tokens, so each declaration stays unique:

```scss
// client/src/pages/Property.scss (--item-width, around line 165)
.page-property {
	--item-width: 260px;

	@media (min-width: $screen-sm-min) and (max-width: $screen-sm-max) {
		--item-width: 280px;
	}
	@media (min-width: $screen-md-min) and (max-width: $screen-md-max) {
		--item-width: 340px;
	}
	@media (min-width: $screen-lg-min) {
		--item-width: 360px;
	}
}
```

`_grid.scss:4-16` uses the same pattern to turn grid tracks into tokens (`--grid-col-1` … `--grid-col-6`, then `--grid-xs` … `--grid-xl`). `_layout.scss` does the same for `--record-*` and `--market-overview-*`.

### Principle 5: spacing and font size are two projections of one sequence

Each `--g*` step states its relation to font size in a comment. Spacing is not picked at random. It is half a font size, or the sum of the previous two steps (Fibonacci-style accumulation):

```scss
--gxs: 0.125rem; // half of gs
--g0: 0.25rem; // half of f7
--g1: 0.5rem; // half of f5
--g2: 0.75rem; // half of f3 or g0 + g1
--g3: 1rem; // g1 + g2
--g4: 1.75rem; // g2 + g3
--g5: 2.75rem; // g3 + g4
--g6: 4.5rem; // g4 + g5
```

`--comp-size-*` also documents its derivation (golden ratio 1.618):

```scss
--comp-size-1: 1.75rem; // f3 (f5 × 1.618)
--comp-size-2: 2rem; // gxs + f3 + gxs
--comp-size-3: 2.75rem; // 1.75 + .5 × 2
--comp-size-4: 3.2rem; // 1.25 × 1.25 + 0.5 × 2
```

### Principle 6: pin and overlay states are classes on `.map-marker`

Map pins follow the same chain. All state rules sit under the top-level `.map-marker` block in `client/scss/_map.scss`, as `&.on`, `&.leaving`, `&.group`, and so on. The stacking order is also a token chain:

```scss
.map-marker {
	--map-marker-index: 1; // base
	--map-marker-index-hover: 1000; // :hover
	--map-marker-index-open: 2147483646; // .on, .group.open
	z-index: var(--map-marker-index);
}
```

Z-index is never written from JS as an inline style. The only inline style the map sets is the pin position.

### Principle 7: colors are roles, not literals

Use the role tokens for any color that must follow the theme:

- **Text on a surface:** `var(--color)`. Muted text: `var(--color-l1)`.
- **Surface:** `var(--color-bg)`.
- **Borders:** `var(--color-border)`.
- **Text on a colored role:** `var(--color-bg)`, so it inverts with the theme.

Keep a literal only when the color must not change with the theme:

- **Brand colors:** `--color-brand-*`.
- **Photo or map overlays** where the text sits on an image: see §2.4 for the `color-mix()` pattern.
- **Decorative skin:** slider tracks, scrollbar tints, icon-font strokes.

Overlays use `color-mix(in srgb, var(--color) N%, transparent)` so their text and background invert together, as in `_map.scss` and `_welcome.scss`.

---

## 2. Base token list

### 2.1 Typography

| Token                   | Value      | Note                                                           |
| ----------------------- | ---------- | -------------------------------------------------------------- |
| `--cui-font`            | `'Roboto'` | The only token with a vendor prefix                            |
| `--font-size-1`         | `2rem`     | Note: **a smaller number is a larger size** (reverse order)    |
| `--font-size-2`         | `1.75rem`  |                                                                |
| `--font-size-3`         | `1.5rem`   |                                                                |
| `--font-size-4`         | `1.25rem`  |                                                                |
| `--font-size-5`         | `1rem`     | Base body size                                                 |
| `--font-size-6`         | `0.875rem` |                                                                |
| `--font-size-7`         | `0.75rem`  |                                                                |
| `--line-height-1`       | `1`        | Icon-level line box (9 uses)                                   |
| `--line-height-2`       | `1.25`     | Global default in `_reset.scss`                                |
| `--line-height-3`       | `1.75`     | Component default                                              |
| `--font-weight-light`   | `300`      |                                                                |
| `--font-weight-regular` | `400`      |                                                                |
| `--font-weight-medium`  | `500`      |                                                                |
| `--font-weight-bold`    | `700`      | No bold font file: the browser synthesizes it (no bold font file; the browser synthesizes it) |

Line heights are unitless. Do not write `line-height: 24px` in a component: use a token, or `--comp-line-height`.

The root font size is **hard-coded to `16px`** in `_reset.scss:54` and is not a token. This is the biggest blocker for fluid typography.

Aliases: mixins `f1`…`f7` (`client/scss/mixins/_font.scss`) and utility classes `.h1` … `.h7` / `.f1` … `.f7` (`_typograph.scss`).

### 2.2 Spacing

Atoms: `--gxs --g0 --g1 --g2 --g3 --g4 --g5 --g6` (see above)

Layout semantic layer (`_theme.default.scss:511-516`, scoped to `body`):

```scss
--section-gap-x: var(--g3);
--section-gap-y: var(--g5);
--panel-gap-x: var(--g2);
--panel-gap-y: var(--g3);
```

The `gap-size()` mixin (`client/scss/mixins/_size.scss:52`) remaps these four values per `tiny/small/normal/large`.

Utility classes (`_gap.scss`, 327 lines): `.m-{x,y,t,b,l,r}-{0,xs,1,2,3,4}`, with `.p-…` built the same way.

### 2.3 Radius

```scss
--radius-0: 0.25rem;
--radius-1: 0.5rem; // default of --comp-border-radius
--radius-2: 1rem;
--radius-3: 1.5rem;
--radius-4: 2rem;
```

Utility classes `.corner-0..3` (`_utilities.scss`, no `.corner-4`).

`comp-size()` sets `--<name>-radius` per size:

| `$radius`               | Used by                                                                                                  | tiny         | small        | normal       | large        |
| ----------------------- | -------------------------------------------------------------------------------------------------------- | ------------ | ------------ | ------------ | ------------ |
| `'container'` (default) | list, breadcrumb, circle, tab, dialog                                                                    | `--radius-0` | `--radius-1` | `--radius-2` | `--radius-3` |
| `'form'`                | btn, input, selectbox, checkbox, radio, group-btn, group-dropdown-button, autocomplete / suggestion list | `--radius-0` | `--radius-0` | `--radius-0` | `--radius-1` |

### 2.4 Color

**Channels (light, `:root` and `body`)**

```scss
--color-root-saturation: 1%;
--color-root-lightness: 20%;
--color-root-lightness-l1: 45%;
--color-root-bg-saturation: 1%;
--color-root-bg-lightness: 100%;
--color-root-bg-lightness-l1: 90%;
--color-root-border-lightness: 80%;
```

Dark mode (`theme-dark-tokens`, `_theme.default.scss:538`) rewrites only the lightness channels.

**Semantic roles (5)**: each role has a hue, saturation, lightness and `-l1` channel, plus assembled tokens:

| Role   | hue | saturation | lightness | l1  |
| ------ | --- | ---------- | --------- | --- |
| major  | 216 | 100%       | 38%       | 98% |
| minor  | 280 | 100%       | 31%       | 96% |
| safe   | 150 | 100%       | 25%       | 95% |
| danger | 343 | 100%       | 58%       | 98% |
| tip    | 45  | 100%       | 34%       | 95% |

**Context aliases (the layer components actually read)**

```scss
--color: var(--color-root);
--color-bg: var(--color-root-bg);
--color-border: var(--color-root-border);
--color-hover: var(--color-root-hover);
--color-bg-hover: var(--color-root-bg-hover);
--color-l1: var(--color-root-l1);
--color-bg-l1: var(--color-root-bg-l1);
--color-active: var(--color-root-bg);
--color-active-bg: var(--color-root);
--color-active-border: var(--color-root-border);
--color-disabled: var(--color-root-l1);
```

**Selection**

```scss
--selection-background: var(--color-bg);
--selection-color: var(--color-root);
```

**Neutral scale** `--color-0..9` (lightness 100% → 10%) and **rainbow scale** `--color-r0..r9` (10 fixed hues). Neither has a consumer today.

**Brand colors** `--color-brand-<id>` (Facebook, WhatsApp, X, ChatGPT…): official brand hex values on `:root`, fixed in every theme. They are the one exception to the HSL rule, because a brand color can't change. Only Sharelink's hover uses them.

**Literal colors that stay in the SCSS:**

- Map and welcome overlays use `color-mix()` on `--color`, so they invert with the theme.
- `_ranger.scss` and `_scroll.scss` keep the gray slider tracks and scrollbar tints as skin.
- `animation.scss` keeps its illustration strokes.

### 2.5 Component size

```scss
--comp-size-1: 1.75rem;
--comp-size-2: 2rem;
--comp-size-3: 2.75rem;
--comp-size-4: 3.2rem;

--comp-height: var(--comp-size-3);
--comp-font-size: var(--font-size-5); // no consumer
--comp-border-radius: var(--radius-1);
--comp-max-width: auto; // no consumer
--comp-line-height: var(--line-height-3);
```

### 2.6 Z-index

Two scopes:

- **Global layers** on `html` (`_reset.scss:52-66`): `--ui-tooltip-index` through `--ui-modal-index`. Note the scope is `html`, not `:root`.
- **Map pins** on `.map-marker` (`_map.scss`): `--map-marker-index` (base 1), `--map-marker-index-hover` (1000), `--map-marker-index-open` (2147483646). See Principle 6.

`--ui-pin-index` (1930) is used once. `--ui-pin-hover-index` (1940) has no consumer after the map moved to `--map-marker-index-*`: it is a candidate for removal.

### 2.7 Motion

`--animation-time: 0.1s` is used in **9 files** (sharelink, article, property-page, section-animation, geo-canvas, slider, autocomplete, the reduced-motion mixin and the theme itself). There is no easing token and no duration scale. Other transitions still use magic numbers (0.2s, 0.3s, 0.5s, 1s…).

`prefers-reduced-motion` appears in **10 files**. Animation uses `animation-timeline: scroll() / view()` in 8 places (`_section-animation.scss` and others), also without tokens.

### 2.8 Breakpoints

`:root` mirrors them as CSS variables (`--screen-xs-min` … `--screen-lg-max`), for `var()` and JS. `@media` conditions must still use the compile-time `$` variables below, so **the two places must be kept in sync by hand**.

```scss
// client/scss/_var.screen.scss
$screen-xs-min: 320px; // phone
$screen-sm-min: 640px; // tablet
$screen-md-min: 960px; // desktop
$screen-lg-min: 1600px; // wide desktop
$screen-xl-min: 2561px; // HD+

$screen-xs-max: $screen-sm-min - 1; // 639px
$screen-sm-max: $screen-md-min - 1; // 959px
$screen-md-max: $screen-lg-min - 1; // 1599px
$screen-lg-max: $screen-xl-min - 1; // 2560px
```

The strategy is **range-based (min + max in pairs)**, not a mobile-first cascade. The canonical form (`_grid.scss:23-41`):

```scss
@media (max-width: $screen-xs-max)                                  { … }
@media (min-width: $screen-sm-min) and (max-width: $screen-sm-max)  { … }
@media (min-width: $screen-md-min) and (max-width: $screen-md-max)  { … }
@media (min-width: $screen-lg-min) and (max-width: $screen-lg-max)  { … }
@media (min-width: $screen-xl-min)                                  { … }
```

The cost of ranges: all five branches must be declared. Miss one and that width has no value. Mobile-first only declares the change points. This is the main source of today's boilerplate.

### 2.9 Load order

```
index.scss
├── _theme.default.scss        ← all token definitions
└── base.scss                  ← @forward list
    ├── fonts (_font.roboto.scss)
    ├── _icon.scss             icons: fonticon (FA 4.7)
    ├── _reset.scss            reset + z-index tokens
    ├── _responsive.scss       .hidden-xs/sm/md/lg
    ├── _text / _typograph / _color / _gap / _utilities
    ├── _grid / _flex
    └── ~80 component partials
```

`client/scss/_mixins.scss` is only an index: it `@forward`s the files in `client/scss/mixins/` (font, color, size, radius, text, viewport, position, shadow, scroll, clear, skeleton, layout, interaction).

No `@layer`. The cascade is forced by a `#body` id-selector prefix (`_typograph.scss` / `_color.scss` / `_gap.scss` / `_utilities.scss`).

### z-index layers

Single source: the block after `//z-index` in `client/scss/_reset.scss` (on `html`). Use `z-index: var(--ui-*-index)` at the call site. Conflict? Compare values here.

**Local rule:** stacking inside a component uses `0`-`4` only, no vars. Anything that must beat another component goes into the scale.

| Var | Value | Layer |
| --- | --- | --- |
| `--ui-dropdown-menu-index` | 196 | dropdown menu panel |
| `--ui-tooltip-index` | 1000 | tooltip |
| `--ui-map-marker-hover-index` | 1000 | map marker, hovered |
| `--ui-popover-index` | 1050 | popover |
| `--ui-buttongroup-index` | 1100 | button group |
| `--ui-pin-index` | 1930 | pin |
| `--ui-pin-hover-index` | 1940 | pin, hovered |
| `--ui-stick-index` | 1960 | sticky bar |
| `--ui-header-overlay` | 1990 | header overlay |
| `--ui-header-nav-index` | 1999 | property page nav |
| `--ui-header-index` | 2000 | header |
| `--ui-header-list-index` | 2010 | header dropdown list |
| `--ui-datepicker-index` | 2100 | date picker |
| `--ui-gautocomplete-overlay-index` | 2999 | autocomplete overlay |
| `--ui-gautocomplete-index` | 3000 | autocomplete list |
| `--ui-dropdown-index` | 3100 | group dropdown list |
| `--ui-progress-index` | 9999 | scroll progress bar |
| `--ui-modal-overlay` | 10000 | modal overlay |
| `--ui-modal-index` | 10010 | modal |
| `--ui-locker-index` | 999999 | locker cover |
| `--ui-map-marker-open-index` | 2147483646 | map marker, open |

---

## 3. Known gaps (direct impact on the responsive approach)

### 3.1 Four structural gaps blocking "universal adaptivity"

1. **No fluid typography.** `clamp()` appears in 4 files, all for component geometry (map panel, welcome, an icon size). The font scale (`--font-size-*`) and spacing (`--g*`) are still fixed `rem`, on a hard-coded `16px` root, so a 320px phone and a 4K display share one type scale.
2. **Breakpoints** are mirrored as CSS variables; `:root` mirrors all breakpoints as `--screen-*`. `@media` still only accepts the compile-time `$screen-*`, so keep the two in sync by hand.
3. **Container queries are barely used.** `container-type: inline-size` is set in 2 places (`_map.scss`, `_welcome.scss`), but there is no `@container` rule. Responsiveness is still viewport-based, so the same component cannot adapt between a sidebar and the main area.
4. **Spacing does not scale with breakpoints.** `--g*` is constant globally. Only the manual steps of `gap-size()` can change it. There is no automatic shrink by viewport.

### 3.2 Missing token categories

| Category       | Status                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Shadow         | No `--shadow-*`. 3 mixins (`mixins/_shadow.scss`) and about 58 hard-coded `box-shadow` declarations                                              |
| Motion         | Only `--animation-time` (9 files). No duration scale, no easing                                                                                  |
| Letter spacing | No token. Only one `0.08em` in `_autoscroller.scss`                                                                                              |
| Border         | No width/style token, only component-level `--<comp>-border-weight`                                                                              |
| Opacity / blur | None                                                                                                                                             |
| Focus ring     | Partial. `_reset.scss:121` still sets `outline: none` on form controls. `:focus-visible` appears in 3 places only: an accessibility gap to close |

### 3.3 Consistency issues

- **Tokens are spread over three root scopes with no rule**: `:root` (raw channels), `html` (z-index), `body` (assembled colors + spacing + component sizes). Result: contexts outside `<body>`, such as `::backdrop` and the `html` scrollbar, **cannot read any color token**. (Note: the semantic colors' `-lightness` aliases **must** stay on `body`, because a `:root` alias freezes the light value. When unifying scopes, move the `-root-` sources together with them, not just the aliases.)
- `_goldenratio.scss` hard-codes `992px` and `640px` media queries, unrelated to `_var.screen.scss`.
- **Dead tokens** (0 consumers, safe to delete after a check): `--color-r0..r9`, `--color-0..9`, `--comp-font-size`, `--comp-max-width`, `--color-root-bg-l1-lightness`, `--color-root-l1-lightness`, `--ui-pin-hover-index`.
- `.csscomb.json` exists at the repo root, but the code uses tabs + single quotes and the config asks for 4-space indent: the config does not match the code.

---

## 4. Conclusion

**What the system already has:** a well-disciplined three-layer value chain; HSL channels that cut re-theming to a few numbers; `comp-color()` / `comp-size()` that keep the component contract uniform; and the responsive pattern **"media queries change variables, never declarations"**, used in `_grid.scss`, `client/src/pages/Property.scss` and `_layout.scss`.

**What is not connected yet:** the chain is broken on one axis, "size changes continuously with the viewport". Font size, spacing and root font size are all breakpoint-independent constants. Responsiveness shows up only in grid column counts and a few widths. To look good on every device, the missing pieces are:

1. Upgrade `--font-size-*` and `--g*` from constants to `clamp()` expressions (or make them follow a fluid root font size);
2. Add real `@container` rules for "same component in different containers", replacing some viewport breakpoints;
3. Unify token scope on `:root`, so contexts like `::backdrop` can use them;
4. Delete the dead tokens in §3.3 and close the `outline: none` focus gap.

The first three can land **without touching any component SCSS**, because components never read the font-size and spacing atoms directly, only `--<comp>-font-size` and `--<comp>-gap`. This is the biggest room the current architecture leaves.

---

## Appendix: File index

| File                              | Lines | Role                                                                         |
| --------------------------------- | ----- | ---------------------------------------------------------------------------- |
| `client/scss/_theme.default.scss` | 618   | Authoritative token definitions + dark overrides                             |
| `client/scss/_mixins.scss`        | 13    | Index: `@forward`s `client/scss/mixins/*`                                    |
| `client/scss/mixins/_color.scss`  | 86    | `comp-color()` and `color()` (7 semantic classes)                            |
| `client/scss/mixins/_size.scss`   | 81    | `comp-size()` and `gap-size()`                                               |
| `client/scss/mixins/_font.scss`   | 39    | `f1`…`f7`                                                                    |
| `client/scss/mixins/_shadow.scss` | 29    | Shadow mixins (3)                                                            |
| `client/scss/_var.screen.scss`    | 32    | Breakpoint SCSS variables                                                    |
| `client/scss/_reset.scss`         | 191   | Reset + z-index tokens + `color-scheme`                                      |
| `client/scss/_grid.scss`          | 292   | Grid tokens + `.grid-{xs..xl}-{1..6}` matrix                                 |
| `client/scss/_gap.scss`           | 327   | Spacing utility classes                                                      |
| `client/scss/_color.scss`         | 117   | Color utility classes                                                        |
| `client/scss/_typograph.scss`     | 114   | Typography utility classes                                                   |
| `client/scss/_responsive.scss`    | 30    | Show/hide utility classes                                                    |
| `client/scss/_map.scss`           | 539   | Map pins: `.map-marker` state classes and stacking tokens                    |
| `client/scss/_icon.scss`          | 4776  | Icon font (FA 4.7) classes. Newer brands (X, TikTok, AI tools…) have no icon |

---

