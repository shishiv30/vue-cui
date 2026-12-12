// Pure: no IO. Our schoolId is 7 digits: state FIPS (2) + per-state sequence (5). It is the id
// SOA gave each school. NCES ids (public 12 digits, private PSS 8 chars) cannot be converted to it,
// so scripts/schools-idmap.mjs stores nces_id -> school_id in data/schools-idmap/<st>.csv, and new
// schools get FIPS + (state max sequence + 1). FIPS is the physical state (BIE schools too).

export const STATE_FIPS: Record<string, string> = {
	AL: '01',
	AK: '02',
	AZ: '04',
	AR: '05',
	CA: '06',
	CO: '08',
	CT: '09',
	DE: '10',
	DC: '11',
	FL: '12',
	GA: '13',
	HI: '15',
	ID: '16',
	IL: '17',
	IN: '18',
	IA: '19',
	KS: '20',
	KY: '21',
	LA: '22',
	ME: '23',
	MD: '24',
	MA: '25',
	MI: '26',
	MN: '27',
	MS: '28',
	MO: '29',
	MT: '30',
	NE: '31',
	NV: '32',
	NH: '33',
	NJ: '34',
	NM: '35',
	NY: '36',
	NC: '37',
	ND: '38',
	OH: '39',
	OK: '40',
	OR: '41',
	PA: '42',
	RI: '44',
	SC: '45',
	SD: '46',
	TN: '47',
	TX: '48',
	UT: '49',
	VT: '50',
	VA: '51',
	WA: '53',
	WV: '54',
	WI: '55',
	WY: '56',
	AS: '60',
	GU: '66',
	MP: '69',
	PR: '72',
	VI: '78',
};

export const SCHOOL_ID_PATTERN = /^\d{7}$/;
const MAX_SEQ = 99999;

/** Two-digit FIPS of a state code ('tx' or 'TX'), or '' when unknown. */
export function stateFips(state: string): string {
	return STATE_FIPS[String(state || '').toUpperCase()] || '';
}

/** FIPS + 5-digit sequence. */
export function formatSchoolId(fips: string, seq: number): string {
	if (!/^\d{2}$/.test(fips)) throw new Error(`bad FIPS: ${fips}`);
	if (!Number.isInteger(seq) || seq < 1 || seq > MAX_SEQ) throw new Error(`bad sequence: ${seq}`);
	return fips + String(seq).padStart(5, '0');
}

/** Sequence part of a school id of this FIPS, or 0 when the id is not of this state. */
export function seqOf(schoolId: string, fips: string): number {
	return SCHOOL_ID_PATTERN.test(schoolId) && schoolId.startsWith(fips)
		? Number(schoolId.slice(2))
		: 0;
}

/** The next free id of a state: FIPS + (highest used sequence + 1). Ids never get reused. */
export function mintSchoolId(fips: string, usedSeqs: Iterable<number>): string {
	let max = 0;
	for (const s of usedSeqs) if (s > max) max = s;
	return formatSchoolId(fips, max + 1);
}

/** nces_id -> school_id through the stored map. '' when the school has none. */
export function toSchoolId(ncesId: string, map: Map<string, string>): string {
	return map.get(ncesId) || '';
}

/** school_id -> nces_id through the stored map (a reverse lookup). '' when unknown. */
export function toNcesId(schoolId: string, map: Map<string, string>): string {
	for (const [nces, id] of map) if (id === schoolId) return nces;
	return '';
}
