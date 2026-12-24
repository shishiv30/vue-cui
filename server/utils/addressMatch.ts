/** A typed street (GEO-05) against the addresses we hold: schools and POIs. No outside geocoder. */
import { poiAddressGeo } from '../../helpers/poiSearch.js';
import { toAddressGeo } from '../../helpers/geo.js';
import { streetKey } from '../../helpers/geoCanvas/typedPlace.js';
import { allPoiRows, searchPoiFiles, searchPoisByFile, type StatePoiRow } from './poiRows.js';
import { allSchoolRows, searchSchoolStates, searchSchoolsByState } from './schoolRows.js';
import type { SchoolRow } from '../../helpers/schoolSync.js';

export type StreetQuery = { street: string; zip?: string; city?: string; state?: string };

/** A street with a house number: only these are asked for. */
const NUMBERED = /^\d+-/;

const zipKey = (zip: string, street: string) => `${zip}\n${street}`;
const cityKey = (state: string, city: string, street: string) => `${state}\n${city}\n${street}`;

const schools = new Map<string, SchoolRow>();
const pois = new Map<string, StatePoiRow>();

/** The first row of a street wins, by zip and by state + city. */
function addRows<Row extends { zip?: string; city?: string; state?: string }>(
	index: Map<string, Row>,
	rows: Row[],
	getStreet: (row: Row) => string,
) {
	for (const row of rows) {
		const street = streetKey(getStreet(row));
		if (!NUMBERED.test(street)) continue;
		const keys = [
			row.zip && zipKey(row.zip.slice(0, 5), street),
			row.city && cityKey(row.state!, row.city.toLowerCase(), street),
		];
		for (const key of keys) {
			if (key && !index.has(key)) index.set(key, row);
		}
	}
}

/** What is left to index, one state pack a step; listed on first use. */
let steps: (() => void)[] | null = null;

/** Runs the next step. `false`: the index is complete. */
function addNextPack() {
	steps ||= [
		...searchSchoolStates().map(
			(state) => () => addRows(schools, searchSchoolsByState(state), (row) => row.street),
		),
		...searchPoiFiles().map(
			(file) => () =>
				addRows(
					pois,
					searchPoisByFile(file).filter((row) => !row.address.startsWith('Near ')),
					(row) => row.address,
				),
		),
		// The full lists that other searches read, from the packs now loaded.
		() => void (allSchoolRows(), allPoiRows()),
	];
	if (!steps.length) return false;
	steps[0]();
	steps.shift();
	return true;
}

/** Builds the index in the background, so the first search does not wait for it. */
export async function warm() {
	while (addNextPack()) await new Promise((resolve) => setImmediate(resolve));
}

/** The `address` geo of the school or POI at that street, in that zip or city; else null. */
export function searchAddressByStreet({ street, zip, city, state }: StreetQuery) {
	const key = streetKey(street);
	const town = city?.trim().toLowerCase();
	if (!NUMBERED.test(key) || !(zip || (town && state))) return null;
	while (addNextPack());
	const at = zip ? zipKey(zip, key) : cityKey(state!, town!, key);
	const school = schools.get(at);
	if (school) {
		return toAddressGeo(school);
	}
	const poi = pois.get(at);
	return poi ? poiAddressGeo(poi) : null;
}
