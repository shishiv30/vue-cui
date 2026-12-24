/**
 * Our geo -> the vendor geo ids. The only place server code picks them out of a geo.
 * The ids still ride on the local geo records (`data/`, `getGeoIds`).
 */

/**
 * `place`: a local geo record (`findGeoByPath`) or a `getGeoIds` answer. Only a zipcode place
 * sends its zipcode; a missing id is 0.
 */
export function vendorGeoIds(place: any) {
	const isZip = !place.type || place.type === 'zipcode';
	return {
		cityId: place.cityId || 0,
		zipcode: (isZip && place.zipcode) || 0,
		nbhdId: place.nbhdId || 0,
		countyId: place.countyId || 0,
	};
}
