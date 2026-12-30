# REQ-20261229-header-geo-search: page geo in the header search

- Owner: component-developer. Status: built (human check pending).

## Request

Header combines with page geo: geo text in the search box, a "Save search" bookmark in the header, save button leaves the filter bar.

## Requirements

- R1 Geo pages (search, geo, trends): box shows the geo label, same format as suggestions. Focus selects it; no list until typing.
- R2 Property search/listing pages with filters (with or without a geo, e.g. map area `/property/search`): bookmark button on the left of the box (`icon-bookmark` when this search is saved, else `icon-bookmark-o`), search icon stays on the right. `aria-pressed`, saves the current search.
- R2a Saved state on page load and after sign-in: saved searches are read into `savedUrls`, compared in their written form (`getSearchUrlByLink`).
- R3 Other pages (trends, states list `/property`, ...): search icon only.
- R4 Save button removed from `Nav.vue`.

## API

- `HeaderSearch.value?`, `HeaderSearch.save?: { saved }`, `PageHeader` event `save`, `getLabelByGeo` (helpers/geo).

## Human check

- Text selection on click/tap, bookmark look, long labels on phones.
