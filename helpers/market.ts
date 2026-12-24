/**
 * Market statistics (dpp-data3) → market section UI model: tiles, "Under $X" links and FAQ.
 * Text lives in data/comps/market.js. Contract: docs/api/marketstatistics.md.
 */
import marketText from '../data/comps/market.js';
import { formatNumber, formatShortNumber } from './format';
import { getPathByGeo } from './geo.js';
import { buildLink } from './searchLink';

/** Most local geo first: the section describes the first geo that has data. */
const LISTS = [
	['dailyNeighborhoodStatisticsList', 'neighborhood'],
	['dailyZipcodeStatisticsList', 'zipcode'],
	['dailyCityStatisticsList', 'city'],
	['dailyCountyStatisticsList', 'county'],
];

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

function money(value: number) {
	return `$${formatNumber(Math.round(value))}`;
}

/** `$450K`, `$1.2M`: market tiles and map pin labels. */
export function shortMoney(value: number) {
	return `$${formatShortNumber(value)}`;
}

/** "2026/11" → "Nov 2026" */
function monthText(monthYear: string) {
	const [year, month] = String(monthYear).split('/');
	return MONTHS[Number(month) - 1] ? `${MONTHS[Number(month) - 1]} ${year}` : monthYear;
}

/** Two significant digits: 393750 → 390000. */
function round2(value: number) {
	const step = 10 ** Math.max(Math.floor(Math.log10(value)) - 1, 0);
	return Math.round(value / step) * step;
}

function fill(template: string, values: Record<string, string>) {
	return template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
}

/**
 * @param raw - dpp-data3 response
 * @param geo - standard geo object; its neighborhood / zipcode / city / county are the names
 * @param path - search page path for the price links, e.g. `/property/tx/austin`
 * @returns `{ title, month, tiles, priceLinks, faq }`, or null when no geo has data.
 */
export function mapMarket(raw: any, geo: Record<string, any>, path: string) {
	const found = LISTS.map(([key, field]) => ({ list: raw?.[key], field, name: geo?.[field] })).find(
		(item) => Array.isArray(item.list) && item.list.length > 0 && item.name,
	);
	if (!found) {
		return null;
	}
	const first = found.list[0];
	const last = found.list[found.list.length - 1];
	const listPrice = last.allTypeMedianListPrice;
	if (!(listPrice > 0)) {
		return null;
	}
	const change = first.allTypeMedianListPrice
		? Math.round((listPrice / first.allTypeMedianListPrice - 1) * 100)
		: 0;
	// A missing or zero upstream number is left out: its tile and FAQ entry are dropped.
	const count = (value: number) => (value > 0 ? formatNumber(Math.round(value)) : '');
	const values: Record<string, string> = {
		name: found.name,
		month: monthText(last.monthYear),
		listPrice: money(listPrice),
		pricePerSqft:
			last.allTypeMedianPricePerSqftHouse > 0 ? money(last.allTypeMedianPricePerSqftHouse) : '',
		dom: count(last.allTypeMedianDom),
		inventory: count(last.allTypeTotalInventory),
		change: change === 0 ? 'unchanged' : `${change > 0 ? 'up' : 'down'} ${Math.abs(change)}%`,
	};
	const complete = (text: string) =>
		[...text.matchAll(/\{(\w+)\}/g)].every(([, key]) => values[key]);
	// Price links search the same geo the numbers describe.
	const geoPath = geo?.state ? getPathByGeo({ ...geo, type: found.field }) : null;
	const priceHref = (max: number) =>
		geoPath
			? buildLink({ type: 'property', geo: { path: geoPath }, filter: { price: { max } } })
			: `${path}?price=_${max}`;
	return {
		title: fill(marketText.title, values),
		month: values.month,
		tiles: marketText.tiles
			.filter((tile) => values[tile.key])
			.map((tile) => ({ label: tile.label, value: values[tile.key] })),
		priceLinks: marketText.priceSteps.map((step) => {
			const max = round2(listPrice * step);
			return {
				text: fill(marketText.priceLink, { price: shortMoney(max) }),
				href: priceHref(max),
			};
		}),
		faq: marketText.faq
			.filter((item) => complete(item.q + item.a))
			.map((item) => ({ q: fill(item.q, values), a: fill(item.a, values) })),
	};
}

const TREND_METRICS = [
	{ title: 'Median list price', key: 'allTypeMedianListPrice', money: true },
	{ title: 'Days on market', key: 'allTypeMedianDom', money: false },
	{ title: 'Price per sq ft', key: 'allTypeMedianPricePerSqftHouse', money: true },
	{ title: 'Inventory', key: 'allTypeTotalInventory', money: false },
];

/**
 * dpp-data3 → trend bars: one block per metric, one line per geo that has data (neighborhood,
 * zip, city, county), up to 6 months each. `percent` is the bar width against the metric's
 * largest value. Months with no value are left out; a metric with no rows is dropped.
 * @returns blocks `{ title, lines: [{ label, rows: [{ month, value, percent }] }] }`, or null.
 */
export function mapTrends(raw: any, geo: Record<string, any>) {
	const geoLines = LISTS.map(([key, field]) => ({ list: raw?.[key], name: geo?.[field] })).filter(
		(item) => Array.isArray(item.list) && item.list.length > 0 && item.name,
	);
	const blocks = TREND_METRICS.map((metric) => {
		const lines = geoLines.map((item) => ({
			label: item.name,
			points: item.list
				.slice(-6)
				.filter((stat: any) => stat[metric.key] > 0)
				.map((stat: any) => ({
					month: monthText(stat.monthYear).split(' ')[0],
					number: stat[metric.key] as number,
				})),
		}));
		const max = Math.max(0, ...lines.flatMap((line) => line.points.map((point) => point.number)));
		return {
			title: metric.title,
			lines: lines
				.filter((line) => line.points.length)
				.map((line) => ({
					label: line.label,
					rows: line.points.map((point) => ({
						month: point.month,
						value: metric.money ? money(point.number) : formatNumber(Math.round(point.number)),
						percent: Math.max(Math.round((point.number / max) * 100), 2),
					})),
				})),
		};
	}).filter((block) => block.lines.length);
	return blocks.length ? blocks : null;
}
