// @ts-nocheck
/**
 * One query on the canvas path, on local data: NLP tags, parser, then the runtime place lookups.
 * Used by the admin "Mark fixed" route, the feedback scripts and the tests. It loads the NLP
 * model, so the server imports it only on the first fix.
 */
import winkNLP from 'wink-nlp';
import model from 'wink-eng-lite-web-model';
import { initialGeoData, getGeoData } from '../../data/index.js';
import { extractQuery } from '../../helpers/geoCanvas/extract.js';
import { toFeedbackOutput } from '../../helpers/geoCanvas/feedback.js';
import { addRuntimePlace } from '../../helpers/geoCanvas/runtimePlace.js';
import {
	buildGeoIndex,
	buildGeoPacks,
	searchGeoByText,
	unpackGeoRows,
} from '../../helpers/geoQuery.js';
import { searchNearestPoiByName } from '../../helpers/poiSearch.js';
import { searchSchoolsByName, pickSchool } from '../../helpers/schoolSearch.js';
import { tagText } from '../../client/src/components/geoCanvas/tagger.js';
import { allPoiRows } from '../utils/poiRows.js';
import { allSchoolRows } from '../utils/schoolRows.js';

// The same part-of-speech tags the canvas gets from its NLP worker: without them the replay
// can pass while the live canvas fails (tags change how words are read).
const nlp = winkNLP(model);

/** The offline geo index the canvas parser uses, for scripts and tests (the server has its own). */
export async function loadIndex() {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	return buildGeoIndex(Object.entries(packs).flatMap(([s, rows]) => unpackGeoRows(s, rows)));
}

/**
 * The canvas place lookups on local data: the same rows as the server, sidecar aliases
 * included, loaded once per process. `locate` knows nothing: pass the record's city to `replayQuery`.
 */
export function loadLookups(index) {
	const byText = (text) => searchGeoByText(index, text);
	return {
		searchGeoByText: byText,
		async searchSchoolByName(q) {
			return pickSchool(searchSchoolsByName(allSchoolRows(), q), q.name ?? []);
		},
		async searchGeoByPoiName(name, near) {
			const row = searchNearestPoiByName(allPoiRows(), name, near ?? undefined);
			return row ? byText(`${row.city} ${row.state}`) : null;
		},
		async searchUserGeo() {
			return null;
		},
	};
}

/**
 * Current output of one query, with the runtime place the canvas adds, and its source. `near` is
 * the record's `input.near` ("Austin TX"); old records have none, so their `anchor` / `user`
 * places can differ from what the user saw.
 */
export async function replayQuery(query, index, lookups, near) {
	const result = extractQuery(query, tagText(nlp, query), index);
	const source = await addRuntimePlace(
		result,
		query,
		near ? lookups.searchGeoByText(near) : null,
		lookups,
	);
	return { now: toFeedbackOutput(result), source };
}
