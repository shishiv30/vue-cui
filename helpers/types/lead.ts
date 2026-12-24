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
	/** Of the home or the place, when known. */
	state?: string;
	cityName?: string;
	address?: string;
	/** Urls without their query: first page of the visit, sending page, home page. */
	landingPage?: string;
	pageUrl?: string;
	propertyUrl?: string;
	/** The text of the button that sent it. */
	cta: string;
	consent: { text: string; textVersion: string; purpose: string[]; profiles: unknown[] };
};
