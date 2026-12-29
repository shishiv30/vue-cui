import type { ListUiModel } from './listModel';
import type { SliderUiModel } from './sliderModel';

export interface DetailTagItem {
	text?: string;
	value?: string;
	/** Full font icon class, e.g. `icon-level-up`. */
	icon?: string;
	className?: string;
}

export interface DetailAttrs {
	items: DetailTagItem[];
}

export interface DetailParagraph {
	text: string;
}

export interface DetailRecordItem {
	key?: string;
	value?: string | number;
	desc?: string;
	className?: string;
}

export interface DetailRecord {
	heading?: string;
	items: DetailRecordItem[];
}

export interface DetailOpenHouseItem {
	startDate?: string;
	startTime?: string;
	endDate?: string;
	endTime?: string;
	/** ISO timestamp of the start; missing when upstream sends no day. */
	startAt?: string;
	/** ISO timestamp of the end. */
	endAt?: string;
}

export interface DetailOpenHouses {
	heading?: string;
	/** IANA zone of the listing: days are read in it. Default UTC. */
	timeZone?: string;
	items: DetailOpenHouseItem[];
}

export interface DetailTimelineEntry {
	type: 'title' | 'desc';
	label?: string;
	date?: string;
	text?: string;
	price?: string;
}

export interface DetailTimeline {
	heading?: string;
	intro?: string;
	entries: DetailTimelineEntry[];
}

/** Price, `/Mo` for rentals, one status line, and Bed / Bath / Sqft. Missing values are "-". */
export interface DetailSummary {
	price: string;
	unit?: string;
	note?: string;
	facts: { value: string; label: string }[];
}

/** Shape returned by mapPropertyDetailToArticle for the detail panel. */
export interface PropertyDetailModel {
	/** Property id and listing geo (`mapAddressToGeo`); the geo point feeds the geo sections below the fold. */
	metadata?: {
		/** Property record id (`Listing.propertyId`), also the `detail_<id>` URL segment. */
		propertyId?: string;
		geo?: { lat?: number; lng?: number; zipcode?: string; state?: string } | null;
	};
	/** Street address (the h1). */
	title?: string;
	/** City, state and zipcode, shown after the address. */
	subtitle?: string;
	/** Price headline under the title (`mapDetailSummary`). */
	summary?: DetailSummary | null;
	attrs?: DetailAttrs | null;
	album?: SliderUiModel | null;
	paragraph?: DetailParagraph | null;
	record?: DetailRecord | null;
	openHouses?: DetailOpenHouses | null;
	timeline?: DetailTimeline | null;
}
