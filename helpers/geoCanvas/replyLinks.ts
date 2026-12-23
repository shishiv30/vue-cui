/**
 * Search page link of each reply keyword. Pure: the canvas fills `ReplyLinkCtx` after a search.
 * A place → its geo's search link; a POI → homes around the nearest matched POI; a school → its
 * school-id search; a filter → the first place's search link, else the POI or school link; the other same-name choice → that place's search link.
 */
import type { Segment } from './reply';

export type ReplyLinkCtx = {
	/** Geo path → its search link (the first filter link of that geo). */
	geoHref: Map<string, string>;
	/** Place chip id → the geo path it matched (in match order). */
	chipGeo: Map<string, string>;
	/** Homes around the first (nearest) matched POI. */
	poiHref?: string;
	/** School-id search of the first matched school, and the chip that named it. */
	schoolHref?: string;
	schoolChipId?: string;
	/** Geo path of the other same-name choice → its search link. */
	choiceHref: Map<string, string>;
};

export function segmentHref(seg: Segment, ctx: ReplyLinkCtx | null): string | undefined {
	if (!seg.chipId || !ctx) return undefined;
	if (seg.kind === 'choice') return seg.geoPath && ctx.choiceHref.get(seg.geoPath);
	if (seg.kind === 'poi' && ctx.poiHref) return ctx.poiHref;
	if (ctx.schoolHref && seg.chipId === ctx.schoolChipId) return ctx.schoolHref;
	const path = ctx.chipGeo.get(seg.chipId);
	if (path) return ctx.geoHref.get(path);
	// A filter or POI keyword (no place of its own): the first place's search link.
	return ctx.geoHref.values().next().value ?? ctx.poiHref ?? ctx.schoolHref;
}
