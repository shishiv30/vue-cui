/** The school of a school search: our own data, no SOA. */
import { geoSlug } from '../../helpers/geo.js';
import { logStep } from './requestLog.js';
import { searchSchoolById } from './schoolRows.js';

/**
 * The local school of `geo.schoolId`, or null. Fills what the page reads from the geo:
 * `schoolName`, `poi` (pin, title) and `poiBoundaryKey`.
 */
export function withSchool(geo: Record<string, any>) {
	// Our school ids are 7 digits (helpers/schoolId.ts); anything else matches no school.
	if (!/^\d+$/.test(String(geo.schoolId))) {
		return null;
	}
	// Local school packs only (data/schools/<st>.csv).
	const school = searchSchoolById(geo.schoolId, geo.state);
	if (school) logStep('school.local', { schoolId: school.id });
	if (!school?.id) {
		return null;
	}
	if (!geo.schoolName && school.name) {
		geo.schoolName = school.name;
	}
	const lat = Number(school.location?.lat);
	const lng = Number(school.location?.lon);
	if (Number.isFinite(lat) && Number.isFinite(lng)) {
		geo.poi = {
			name: school.name || '',
			lat,
			lng,
			rating: Number(school.rating) || 0,
			level: school.level || '',
			districtName: school.districtName || '',
			type: school.type || '',
		};
	}
	// No boundaryId: guess the boundary key from the name (school-<name>-<st>-p-<id>). The
	// boundary service answers 404 when there is none, so the map just shows no boundary.
	geo.poiBoundaryKey =
		school.boundaryId ||
		`school-${geoSlug(school.name)}-${geoSlug(geo.state)}-p-${geoSlug(school.id || geo.schoolId)}`;
	return school;
}
