/**
 * Bench dimensions + the resolved geo → reference filter links: /property/<geo path>?<query>, the
 * query built by helpers/filter.ts getQueryStringByFilter (getFilterByQuery reads it back).
 * Only a dimension with a real listing filter becomes a link; "high home value" becomes a price
 * filter only when the geo profile has the median to compare with. Nothing is made up.
 */
import { getQueryStringByFilter } from '../filter';
import { geoLabel, type Parsed } from './extract';
import type { GeoItem } from '../geoQuery';

type GeoRef = Pick<GeoItem, 'name' | 'state' | 'path' | 'type'>;
export type FilterLink = { id: string; label: string; href: string | null; note?: string };

export function readField(profile: any, field: string | null): number | null {
	if (!profile || !field) return null;
	const value = field.split('.').reduce((o, k) => o?.[k], profile);
	return typeof value === 'number' ? value : null;
}

function levelOf(parsed: Parsed, metricStart: number): 'high' | 'low' | null {
	// The nearest ranking / level / comparison word before the metric decides its direction.
	const before = parsed.chips
		.filter((c) => !c.supersededBy)
		.filter(
			(c) =>
				c.start < metricStart &&
				c.dimension &&
				['ranking', 'level', 'comparison'].includes(c.dimension.type),
		)
		.pop();
	const v = before?.dimension?.value;
	return v === 'high' || v === 'above' ? 'high' : v === 'low' || v === 'below' ? 'low' : null;
}

export function buildFilterLinks(parsed: Parsed, geo: GeoRef | null, profile?: any): FilterLink[] {
	if (!geo) return [];
	// Listing page: /property/<geo path>?<filter query> (helpers/filter.ts reads it back).
	const base = `/property/${geo.path}`;
	const place = geoLabel(geo);
	const href = (filter: Record<string, unknown>) => {
		const query = getQueryStringByFilter(filter);
		return query ? `${base}?${query}` : base;
	};
	const links: FilterLink[] = [];
	const all: Record<string, any> = {};
	for (const chip of parsed.chips.filter((c) => !c.supersededBy)) {
		const dim = chip.dimension;
		if (dim?.type === 'intent') {
			// Intent: static filter plus one built from this geo's profile (median home value).
			const median = readField(profile, 'realEstateMarket.medianHomeValue');
			const derived =
				dim.derive === 'belowMedian' && median
					? { maxPrice: median }
					: dim.derive === 'aboveMedian' && median
						? { minPrice: median }
						: {};
			const filter = { ...dim.filter, ...derived };
			const usable = Object.keys(filter).length > 0;
			if (usable) Object.assign(all, filter);
			links.push({
				id: chip.id,
				label: `${place} · ${chip.label}`,
				href: usable ? href(filter) : null,
				note:
					[
						median && dim.derive?.endsWith('Median') && `median ${median.toLocaleString()}`,
						dim.needs && `needs ${dim.needs}`,
					]
						.filter(Boolean)
						.join(' · ') || undefined,
			});
			continue;
		}
		const filter = dim?.filter;
		// "For Sale" has an empty filter: it adds nothing to the listing link.
		if (filter && Object.keys(filter).length) {
			Object.assign(all, filter);
			links.push({ id: chip.id, label: `${place} · ${chip.label}`, href: href(filter) });
			continue;
		}
		if (!chip.metric) continue;
		const value = readField(profile, chip.metric.field);
		const level = levelOf(parsed, chip.start);
		if (chip.metric.key === 'homeValue' && value && level) {
			const filter = level === 'high' ? { minPrice: value } : { maxPrice: value };
			Object.assign(all, filter);
			links.push({
				id: chip.id,
				label: `${place} · ${chip.label} · ${level === 'high' ? 'above' : 'below'} median`,
				href: href(filter),
				note: `median ${value.toLocaleString()}`,
			});
		} else {
			links.push({
				id: chip.id,
				label: `${place} · ${chip.label}${level ? ` · ${level}` : ''}`,
				href: null,
				note: value !== null ? value.toLocaleString() : 'reference only',
			});
		}
	}
	const actionable = links.filter((l) => l.href);
	// Conflicting bounds (e.g. "under 500k" + "high home value" above a 555k median) → keep the typed range.
	for (const k of ['Price', 'Bed', 'Bath'])
		if (all[`min${k}`] > all[`max${k}`]) delete all[`min${k}`];
	if (actionable.length > 1) {
		links.unshift({ id: 'all', label: `${place} · all filters`, href: href(all) });
	}
	if (!links.length) links.push({ id: 'base', label: `${place} · homes`, href: base });
	return links;
}
