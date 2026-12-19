import Fuse from 'fuse.js';
import { geoType } from '../helpers/geo.js';

export function buildFuseState(state: any) {
	if ((globalThis as any)[geoType.state]) {
		return (globalThis as any)[geoType.state];
	}
	(globalThis as any)[geoType.state] = new Fuse(state, {
		keys: [
			{
				name: 'state',
				weight: 0.5,
			},
			{
				name: 'name',
				weight: 0.5,
			},
		],
		threshold: 0.1,
	});
	return (globalThis as any)[geoType.state];
}

export function buildFuseCity(city: any) {
	if ((globalThis as any)[geoType.city]) {
		return (globalThis as any)[geoType.city];
	}
	(globalThis as any)[geoType.city] = new Fuse(city, {
		keys: ['input'],
		threshold: 0.1,
		includeScore: true,
		ignoreLocation: true,
		findAllMatches: true,
	});
	return (globalThis as any)[geoType.city];
}

export function buildFuseCounty(county: any) {
	if ((globalThis as any)[geoType.county]) {
		return (globalThis as any)[geoType.county];
	}
	(globalThis as any)[geoType.county] = new Fuse(county, {
		keys: [
			{
				name: 'input',
				weight: 0.8,
			},
			{
				name: 'county',
				weight: 0.15,
			},
			{
				name: 'state',
				weight: 0.05,
			},
		],
		threshold: 0.3,
		includeScore: true,
		ignoreLocation: true,
		findAllMatches: true,
	});
	return (globalThis as any)[geoType.county];
}

export function buildFuseZipcode(zipcode: any) {
	if ((globalThis as any)[geoType.zipcode]) {
		return (globalThis as any)[geoType.zipcode];
	}
	(globalThis as any)[geoType.zipcode] = new Fuse(zipcode, {
		keys: [
			{
				name: 'input',
				weight: 0.8,
			},
			{
				name: 'zipcode',
				weight: 0.2,
			},
		],
		threshold: 0.3,
		includeScore: true,
		ignoreLocation: true,
		findAllMatches: true,
	});
	return (globalThis as any)[geoType.zipcode];
}

export function buildFuseNeighborhood(neighborhood: any) {
	if ((globalThis as any)[geoType.neighborhood]) {
		return (globalThis as any)[geoType.neighborhood];
	}
	(globalThis as any)[geoType.neighborhood] = new Fuse(neighborhood, {
		keys: [
			{
				name: 'input',
				weight: 0.6,
			},
			{
				name: 'neighborhood',
				weight: 0.2,
			},
			{
				name: 'city',
				weight: 0.1,
			},
			{
				name: 'state',
				weight: 0.1,
			},
		],
		threshold: 0.3,
		includeScore: true,
		ignoreLocation: true,
		findAllMatches: true,
	});
	return (globalThis as any)[geoType.neighborhood];
}

export function buildFuseGeo({
	state,
	city,
	county,
	zipcode,
	address,
	neighborhood,
}: Record<string, any>) {
	if (!(globalThis as any)[geoType.state] && state) {
		buildFuseState(state);
	}
	if (!(globalThis as any)[geoType.city] && city) {
		buildFuseCity(city);
	}
	if (!(globalThis as any)[geoType.zipcode] && zipcode) {
		buildFuseZipcode(zipcode);
	}
	if (!(globalThis as any)[geoType.county] && county) {
		buildFuseCounty(county);
	}
	if (!(globalThis as any)[geoType.neighborhood] && neighborhood) {
		buildFuseNeighborhood(neighborhood);
	}
	// if (!(globalThis as any)[geoType.address] && address) {
	// }
}
