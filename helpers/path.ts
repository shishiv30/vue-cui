/**
 * Path conversion helpers (no hosts, no full URLs).
 * Transform path strings between formats — e.g. our geo slug paths vs SOA API paths.
 * For prefixing paths with appHost or cdnHost at render time, use helpers/url.js.
 */

/**
 * Maps SOA API path format back to our geo path format
 * @param {string} soaPath - SOA API path format (e.g., "round-rock-tx/")
 * @param {string} stateCode - State code to use in our format (e.g., "tx")
 * @returns {string} - Our geo path format (e.g., "tx/round-rock")
 */
export function mapSOAToGeoPath(soaPath: any, stateCode = 'tx') {
	if (!soaPath) {
		throw new Error('Path is required');
	}

	// Remove trailing slash
	const cleanPath = soaPath.replace(/\/$/, '');
	const segments = cleanPath.split('/').filter((segment: any) => segment.trim());

	if (segments.length === 0) {
		throw new Error('Invalid path format');
	}

	if (segments.length === 1) {
		// State only: ca -> tx (or provided stateCode)
		return stateCode;
	}

	if (segments.length === 2) {
		const firstSegment = segments[0];
		const secondSegment = segments[1];

		// Check if it's a zipcode
		if (/^\d{5}$/.test(secondSegment)) {
			// ca/78664 -> tx/78664
			return `${stateCode}/${secondSegment}`;
		}

		// Check if it's a county
		if (firstSegment.endsWith('-county')) {
			// williamson-county-ca -> tx/williamson_county
			const countyName = firstSegment.replace('-county', '').replace(/-/g, '_');
			return `${stateCode}/${countyName}_county`;
		}

		// Check if it's a city (ends with state code)
		if (firstSegment.includes('-') && firstSegment.endsWith(`-${stateCode}`)) {
			// round-rock-tx -> tx/round-rock
			const cityName = firstSegment.replace(`-${stateCode}`, '').replace(/-/g, '_');
			return `${stateCode}/${cityName}`;
		}
	}

	if (segments.length === 3) {
		// round-rock-tx/old-town -> tx/round-rock/old-town_neighborhood
		const citySegment = segments[0];
		const neighborhood = segments[2];

		if (citySegment.includes('-') && citySegment.endsWith(`-${stateCode}`)) {
			const cityName = citySegment.replace(`-${stateCode}`, '').replace(/-/g, '_');
			const neighborhoodName = neighborhood.replace(/-/g, '_');
			return `${stateCode}/${cityName}/${neighborhoodName}_neighborhood`;
		}
	}

	throw new Error(`Unsupported SOA path format: ${soaPath}`);
}
