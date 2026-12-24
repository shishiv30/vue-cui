/** A lead as the lead adapter takes it (`POST /api/lead/send`). */
export type LeadType = 'contact' | 'tour';

export type Lead = {
	type: LeadType;
	firstName: string;
	lastName?: string;
	email: string;
	/** 10 digits. */
	phone: string;
	zipcode: string;
	propertyId?: string;
	landingUrl?: string;
	timezone?: string;
	/** The text of the button that sent it. */
	cta: string;
	consent: { text: string; textVersion: string; purpose: string[]; profiles: unknown[] };
};
