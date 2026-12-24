/**
 * Market statistics (dpp-data3) → market section UI model: tiles, "Under $X" links and FAQ.
 * Text lives in data/comps/market.js. Contract: docs/api/marketstatistics.md.
 */
import marketText from '../data/comps/market.js';
import { formatNumber, formatShortNumber } from './format';
import { getPathByGeo } from './geo.js';
import { buildLink } from './searchLink';
import type { Market, MarketMonth } from './types/market';

/** Most local geo first: the section describes the first geo that has data. */
const AREAS = ['neighborhood', 'zipcode', 'city', 'county'] as const;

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
 * @param data - months by area (`soa.market.searchMarketByGeo`)
 * @param geo - standard geo object; its neighborhood / zipcode / city / county are the names
 * @param path - search page path for the price links, e.g. `/property/tx/austin`
 * @returns `{ title, month, tiles, priceLinks, faq }`, or null when no geo has data.
 */
export function mapMarket(data: Market | null, geo: Record<string, any>, path: string) {
	const found = AREAS.map((field) => ({ list: data?.[field], field, name: geo?.[field] })).find(
		(item) => item.list?.length && item.name,
	);
	if (!found) {
		return null;
	}
	const list = found.list as MarketMonth[];
	const first = list[0];
	const last = list[list.length - 1];
	const listPrice = last.listPrice as number;
	if (!(listPrice > 0)) {
		return null;
	}
	const change = first.listPrice ? Math.round((listPrice / first.listPrice - 1) * 100) : 0;
	// A missing or zero upstream number is left out: its tile and FAQ entry are dropped.
	const count = (value = 0) => (value > 0 ? formatNumber(Math.round(value)) : '');
	const values: Record<string, string> = {
		name: found.name,
		month: monthText(last.month),
		listPrice: money(listPrice),
		pricePerSqft: last.pricePerSqft! > 0 ? money(last.pricePerSqft!) : '',
		dom: count(last.daysOnMarket),
		inventory: count(last.inventory),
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
	{ title: 'Median list price', key: 'listPrice' as const, money: true },
	{ title: 'Days on market', key: 'daysOnMarket' as const, money: false },
	{ title: 'Price per sq ft', key: 'pricePerSqft' as const, money: true },
	{ title: 'Inventory', key: 'inventory' as const, money: false },
];

/**
 * Market months → trend bars: one block per metric, one line per geo that has data (neighborhood,
 * zip, city, county), up to 6 months each. `percent` is the bar width against the metric's
 * largest value. Months with no value are left out; a metric with no rows is dropped.
 * @returns blocks `{ title, lines: [{ label, rows: [{ month, value, percent }] }] }`, or null.
 */
export function mapTrends(data: Market | null, geo: Record<string, any>) {
	const geoLines = AREAS.map((field) => ({ list: data?.[field], name: geo?.[field] })).filter(
		(item) => item.list?.length && item.name,
	);
	const blocks = TREND_METRICS.map((metric) => {
		const lines = geoLines.map((item) => ({
			label: item.name,
			points: (item.list as MarketMonth[])
				.slice(-6)
				.filter((stat) => stat[metric.key]! > 0)
				.map((stat) => ({
					month: monthText(stat.month).split(' ')[0],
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
