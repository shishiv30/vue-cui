/** Lead mapping: our `Lead` -> the upstream body. Pure. */
import type { Lead } from '../../../helpers/types/lead.js';
import { HOT_LEAD_TYPE } from './enums.js';

export function toSoaLead({ type, consent, ...lead }: Lead) {
	const { text, textVersion, purpose, profiles } = consent;
	return {
		...lead,
		hotLeadType: HOT_LEAD_TYPE[type],
		consent: { context: { purpose, text, textVersion }, profiles },
	};
}
