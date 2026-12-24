# Links and filters: standard

| Doc      | Build | Owner                 | Depends on                     | Updated    |
| -------- | ----- | --------------------- | ------------------------------ | ---------- |
| approved | done  | application-developer | [geo design](../geo/design.md) | 2026-12-24 |

One rule for every search link, for every content type. Tasks: LNK-* in the [roadmap](../plan/roadmap.md). Steps: [guide](guide.md).

## Link

```
/{type}/('search' || geoPath)/{filterPath}?sw,ne,zoom&{filterQuery}
```

| Part          | Meaning                                                                       | Example                               |
| ------------- | ----------------------------------------------------------------------------- | ------------------------------------- |
| `type`        | Content type                                                                  | `property`, `history`                 |
| `geoPath`     | The place                                                                     | `tx/austin`, `tx/78701`               |
| `filterPath`  | The one filter that makes its own page                                        | `sold`, `rentals`                     |
| `search`      | Stands in place of `geoPath`: the map box decides the area, no place boundary | `search`                              |
| `sw ne zoom`  | Map box, `lat,lng` with 4 decimals. All three or none                         | `sw=30.2,-97.8&ne=30.3,-97.6&zoom=13` |
| `filterQuery` | All other filters                                                             | `bed=3_&price=_500000`                |

`sw,ne,zoom` is short for `sw=lat,lng&ne=lat,lng&zoom=N`. `filterPath`, the box and `filterQuery` may be missing.

Rules:

1. The order never changes: place or `search` first, then the filter word. This is how property links work today.
2. A link has a `geoPath` or `search`, never both.
3. A box with a `geoPath` keeps the boundary and only moves the map.
4. A content type puts at most one filter in the path. It is never repeated in the query.
5. Path filter words and `search` are reserved: no place may use them.
6. Query order when reading does not matter. When writing: box first (`ne`, `sw`, `zoom`, as today), then filters in schema order.
7. An item page is not a search: `/property/detail_<id>` stays. Its search tail follows the same order: `[/search][/{filterPath}]?…`.

Examples:

| Search                          | Link                                                |
| ------------------------------- | --------------------------------------------------- |
| 3 beds under 500k in Austin     | `/property/tx/austin?price=_500000&bed=3_`          |
| Sold homes in 78701             | `/property/tx/78701/sold`                           |
| Rentals around a point          | `/property/search/rentals?sw=…&ne=…&zoom=14`        |
| Homes around an office          | `/property/search?sw=…&ne=…&zoom=13&poi[]=<id>`     |
| History of Austin, 1900 to 1950 | `/history/tx/austin?year=1900_1950`                 |
| Fire creatures around a point   | `/creature/search?sw=…&ne=…&zoom=14&element[]=fire` |

`history` and `creature` are examples of the rule, not planned features.

## Filters: keywords change, formats do not

A content type chooses its keywords. Each keyword uses one of these formats.

| Kind     | Format                         | Examples                                                           |
| -------- | ------------------------------ | ------------------------------------------------------------------ |
| `range`  | `min_max`, a side may be empty | `price=300000_500000`, `price=_500000`, `bed=3_`, exact: `bed=3_3` |
| `number` | One plain number               | `size=20`, `index=2`                                               |
| `one`    | One value of a list            | `sort=price`                                                       |
| `many`   | `key[]` once per value         | `propertyType[]=condo&propertyType[]=land`                         |
| `flag`   | `true`, or not there           | `openhouse=true`                                                   |
| `ids`    | `key[]` once per id            | `poi[]=<id>`                                                       |

Rules:

1. Keys are camelCase. Values are lowercase `snake_case` words or plain numbers: no `$`, `k` or commas.
2. A date uses `YYYY-MM-DD`. A date range is a normal range: `built=2020-01-01_2021-12-31`.
3. Many values mean "any of these". Different keys mean "all of these".
4. An unknown key or a bad value is ignored. It never breaks the page.
5. A default is not written.
6. The same idea uses the same key in every type: `year` is always `year`.
7. Reserved in every type: `sw`, `ne`, `zoom`, `sort`, `order`, `size`, `index`.
8. The URL never carries SOA words. `server/soa/` maps our values to theirs.

## Differences today

| Today                                              | Standard                     | Change                                      |
| -------------------------------------------------- | ---------------------------- | ------------------------------------------- |
| `?propertyStatus[]=sold` written by the geo canvas | `/sold` in the path          | Write the path. The 301 for old links stays |
| `/property/` typed in many files                   | `type` from the content type | One builder                                 |
| Filter object uses SOA words (`INACTIVE`)          | Our words (`sold`)           | Together with SOA-07                        |

All other property links already follow the standard and must not change.

## Functions (sketch)

```ts
type FilterField = {
	key: string;
	kind: 'range' | 'number' | 'one' | 'many' | 'flag' | 'ids';
	values?: string[];
	/** Value -> path word. At most one field per type. */
	inPath?: Record<string, string>;
	/** Written as `key[]`, for a single value too (`propertyStatus[]`). */
	brackets?: boolean;
	/** `one`: matched as it is, no trim or lowercase (`sort`). */
	exact?: boolean;
};
type ContentType = { type: string; fields: FilterField[] };
/** item: the id in `detail_<id>`. A geo wins over roam; an item has no geo. */
type Search = { type: string; geo?: Geo; filter: Filter; box?: MapCoords; roam?: boolean; item?: string };

formatFilter(fields, filter): string; // -> 'price=_500000&bed=3_'
parseFilter(fields, query): Filter; //   and back
buildLink(search): string;
parseLink(url): Search | null; //        exact opposite of buildLink
getReferenceLinks(geo, filter, contentType): ReferenceLink[];
```

- All are pure: no fetch, no clock, no browser objects. Server and client share them.
- Fetching schools, POIs and profiles happens before. The results are passed in as geos.
- `parseLink(buildLink(x))` gives `x` back. A test proves it for every type.

## Adding a content type

1. Write its `ContentType`: name and fields.
2. Add its words to the search vocabulary, each linked to a field.
3. If its items have `lat` and `lng`, add them as a data pack, like POIs.
4. Add its page route.

The parser's place part, the geo code and the link code stay untouched. If not, the design is wrong.
