/**
 * Point → the places it lies in (docs/integration/geo/design.md), from the local boundary files
 * `{GEO_BOUNDARY_DIR}/{key}`. Server only. Only outer boxes stay in memory, built in the
 * background (`warm`, a few seconds). Shapes are read on demand. A point is never logged.
 *
 * When no boundary smaller than a state holds the point (no files, or still building), the state
 * comes from its shape (files, else the repo's copy) and the nearest centers of that state answer.
 * The state is then certain; city and zip are a guess, so `exact` is false. In no state: null.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import {
	boundarySlug,
	getBoundaryKey,
	geoType,
	isBoundaryRings,
	toPageGeo,
} from '../../helpers/geo.js';
import { searchNearestGeoByPoint } from '../../helpers/geoQuery.js';
import { decodePolylines } from '../../helpers/polyline.js';
import {
	buildStateIndex,
	inRing,
	searchIndexedStateByPoint,
	type StateIndexEntry,
} from '../../helpers/stateBoundary.js';
import type { Geo } from '../../helpers/types/geo.js';
import { getGeoData } from '../../data/index.js';
import config from '../config.js';
import { getGeoIndex } from '../../helpers/geoIndex.js';
import { logStep } from './requestLog.js';
import { searchFileBoundaryByKey, searchStateBoundaryRows } from './searchBoundaryFile.js';

const KINDS = ['state', 'county', 'city', 'zipcode', 'neighborhood'] as const;
type Kind = (typeof KINDS)[number];
type Ring = { lat: number; lng: number }[];
/** `box`: south, west, north, east. `record`: the local geo data row the file is the shape of. */
type Entry = { key: string; record: any; box: [number, number, number, number] };

export type Located = Record<Kind, Geo | null> & {
	/** Smallest useful: zip, else city, county, state. */
	best: Geo;
	/** False when only the state is certain: the nearest centers in it name the rest. */
	exact: boolean;
};

/** Census place names that are one of our cities under another name. */
const CENSUS_NAMES: Record<string, string> = { 'HI|urban-honolulu': 'honolulu' };

const MAX_SHAPES = 300;
const READS_AT_ONCE = 64;

/** Boundary key → local record, for the file names present. */
export function matchKeys(files: Set<string>, data: any) {
	const found: Record<Kind, Map<string, any>> = {
		state: new Map(),
		county: new Map(),
		city: new Map(),
		zipcode: new Map(),
		neighborhood: new Map(),
	};
	const add = (kind: Kind, key: string | null, record: any) => {
		if (key && files.has(key) && !found[kind].has(key)) found[kind].set(key, record);
		return !!key && files.has(key);
	};
	for (const record of data.county) add('county', getBoundaryKey(record), record);
	for (const record of data.zipcode) add('zipcode', getBoundaryKey(record), record);

	const counties = new Set(data.county.map((c: any) => `${c.state}|${boundarySlug(c.county)}`));
	const cityCounty = new Map<string, string>();
	// Cities whose own county has no file: the Census may file them under another county.
	const unfiled = new Map<string, any>();
	for (const record of data.city) {
		const name = `${record.state}|${boundarySlug(record.city)}`;
		if (!cityCounty.has(name)) cityCounty.set(name, record.county);
		if (!add('city', getBoundaryKey(record), record) && !unfiled.has(name)) {
			unfiled.set(name, record);
		}
	}
	for (const record of data.neighborhood) {
		const county = cityCounty.get(`${record.state}|${boundarySlug(record.city)}`);
		add('neighborhood', getBoundaryKey({ ...record, county }), record);
	}
	for (const key of files) {
		if (key.startsWith('state-')) {
			const state = key.slice(6).toUpperCase();
			const record = data.state.find((item: any) => item.state === state);
			found.state.set(key, record || { type: geoType.state, state });
		} else if (key.startsWith('city-') && !found.city.has(key)) {
			const parts = key.slice(5).split('-');
			const state = (parts.pop() as string).toUpperCase();
			for (let i = parts.length - 1; i > 0; i--) {
				const county = parts.slice(i).join('-');
				const name = `${state}|${parts.slice(0, i).join('-')}`;
				const record = unfiled.get(CENSUS_NAMES[name] ? `${state}|${CENSUS_NAMES[name]}` : name);
				// Puerto Rico's counties are municipios in the Census.
				if (record && (counties.has(`${state}|${county}`) || /-(county|municipio)$/.test(county))) {
					found.city.set(key, { ...record, county: undefined });
					break;
				}
			}
		}
	}
	return found;
}

const toGeo = (record: any): Geo | null => {
	const geo = toPageGeo({ ...record, lat: Number(record.lat), lng: Number(record.lng) });
	// A renamed twin city keeps its own path.
	return geo && record.path ? { ...geo, path: record.path } : geo;
};

const ringArea = (ring: Ring) =>
	Math.abs(
		ring.reduce((sum, a, i) => {
			const b = ring[(i + 1) % ring.length];
			return sum + a.lng * b.lat - b.lng * a.lat;
		}, 0),
	) / 2;

/** `lat` / `lng` of a request, cut to 3 decimals (about 100 m); null when bad. */
export function toPoint(query: { lat?: unknown; lng?: unknown }) {
	const read = (value: unknown, max: number) => {
		const n = typeof value === 'string' && value.trim() ? Number(value) : NaN;
		return Math.abs(n) <= max ? Math.round(n * 1000) / 1000 : null;
	};
	const lat = read(query.lat, 90);
	const lng = read(query.lng, 180);
	return lat === null || lng === null ? null : { lat, lng };
}

/** A locator over one boundary folder. The app uses `searchGeoByPoint`. */
export function createLocator(dir: string) {
	const shapes = new Map<string, Promise<Ring[]>>();
	let building: Promise<void> | null = null;
	let built: Record<Kind, Entry[]> | null = null;

	const read = async (key: string): Promise<Ring[]> => {
		try {
			const raw = JSON.parse(await readFile(path.join(dir, key), 'utf8'));
			return isBoundaryRings(raw) ? decodePolylines(raw) : [];
		} catch {
			return [];
		}
	};

	/** Least recently used shapes go first. */
	const shape = (key: string) => {
		const rings = shapes.get(key) || read(key);
		shapes.delete(key);
		shapes.set(key, rings);
		if (shapes.size > MAX_SHAPES) shapes.delete(shapes.keys().next().value as string);
		return rings;
	};

	async function build(data: any) {
		const started = Date.now();
		let files: Set<string>;
		try {
			files = new Set(await readdir(dir));
		} catch (err: any) {
			console.warn(`[geo-locate] no boundary files in ${dir} (${err.code}): nearest centers only`);
			return null;
		}
		const found = matchKeys(files, data);
		const built = {} as Record<Kind, Entry[]>;
		for (const kind of KINDS) {
			const keys = [...found[kind]];
			built[kind] = [];
			for (let i = 0; i < keys.length; i += READS_AT_ONCE) {
				await Promise.all(
					keys.slice(i, i + READS_AT_ONCE).map(async ([key, record]) => {
						const box: Entry['box'] = [90, 180, -90, -180];
						for (const ring of await read(key)) {
							for (const { lat, lng } of ring) {
								box[0] = Math.min(box[0], lat);
								box[1] = Math.min(box[1], lng);
								box[2] = Math.max(box[2], lat);
								box[3] = Math.max(box[3], lng);
							}
						}
						built[kind].push({ key, record, box });
					}),
				);
			}
		}
		logStep('geo.locate.index', {
			files: KINDS.reduce((sum, kind) => sum + built[kind].length, 0),
			ms: Date.now() - started,
		});
		return built;
	}

	/** The smallest shape of one kind holding the point. */
	async function searchSmallestRecordByPoint(entries: Entry[], lat: number, lng: number) {
		let best: any = null;
		let bestArea = Infinity;
		for (const { key, record, box } of entries) {
			if (lat < box[0] || lng < box[1] || lat > box[2] || lng > box[3]) continue;
			const rings = await shape(key);
			if (!rings.some((ring) => inRing(ring, lat, lng))) continue;
			const area = rings.reduce((sum, ring) => sum + ringArea(ring), 0);
			if (area < bestArea) {
				best = record;
				bestArea = area;
			}
		}
		return best;
	}

	let states: Promise<StateIndexEntry[]> | null = null;
	/** The state shapes of this locator, read once. */
	function getStateIndex(data: any) {
		states ||= searchStateBoundaryRows(data.state, (key) => searchFileBoundaryByKey(dir, key)).then(
			buildStateIndex,
		);
		return states;
	}

	/** The nearest centers inside one state; only the state when none is near. */
	function searchNearestRecordsByPoint(data: any, lat: number, lng: number, code: string) {
		const state = data.state.find((item: any) => item.state === code) || {
			type: geoType.state,
			state: code,
		};
		const search = getGeoIndex();
		const near = search && searchNearestGeoByPoint(search, lat, lng, code);
		if (!near) return { state };
		const record = (kind: Kind, itemPath?: string) =>
			data[kind].find((item: any) => item.path === itemPath);
		return {
			state,
			county: record('county', near.county?.path),
			city: record('city', near.city.path),
			zipcode: record('zipcode', near.zipcode?.path),
			neighborhood: record('neighborhood', near.neighborhood?.path),
		};
	}

	/** Builds the box index once; resolves when boundaries answer (or the folder is missing). */
	function warm(): Promise<void> {
		const data = getGeoData();
		if (!data) return Promise.resolve();
		getGeoIndex(); // the fallback's index, ready for the first lookup
		void getStateIndex(data);
		building ||= build(data).then(
			(result) => {
				built = result;
			},
			(error) => console.warn(`[geo-locate] index failed: ${error.message}`),
		);
		return building;
	}

	/** Null off the map, or before the geo data is loaded. Never waits for the index. */
	async function search(lat: number, lng: number): Promise<Located | null> {
		const data = getGeoData();
		if (!data || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
		void warm();
		let records: Partial<Record<Kind, any>> = {};
		for (const kind of built ? KINDS : []) {
			records[kind] = await searchSmallestRecordByPoint(built![kind], lat, lng);
		}
		const exact = KINDS.some((kind) => kind !== 'state' && records[kind]);
		if (!exact) {
			const home = searchIndexedStateByPoint(await getStateIndex(data), lat, lng);
			if (!home) return null;
			records = searchNearestRecordsByPoint(data, lat, lng, home.state);
		}
		const places = Object.fromEntries(
			KINDS.map((kind) => [kind, records[kind] ? toGeo(records[kind]) : null]),
		) as Record<Kind, Geo | null>;
		// A simplified state line can miss a point that a smaller place holds.
		const inside = places.county || places.city || places.zipcode;
		places.state ||= inside && toPageGeo({ type: geoType.state, state: inside.state });
		const best = places.zipcode || places.city || places.county || places.state;
		return best ? { ...places, best, exact } : null;
	}

	return Object.assign(search, { warm });
}

export const searchGeoByPoint = createLocator(config.geoBoundaryDir);
