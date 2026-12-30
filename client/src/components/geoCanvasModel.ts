import type { GeoItem } from '../../../helpers/geoQuery';
import type { SchoolRow } from '../../../helpers/schoolSync';
import type { Chip } from '../../../helpers/geoCanvas/extract';

/** GeoCanvas props. The component loads and keeps its own data (IndexedDB caches). */
export interface GeoCanvasModel {
	/** Text to run on mount. */
	query?: string;
	/** Focus the input on mount. */
	autofocus?: boolean;
	/** Show the result cards under the canvas. */
	showResults?: boolean;
	/** Show the background photo of the place. */
	showGeoImg?: boolean;
	/** Geo path (`tx/austin`) of the background photo until a query finds a place. */
	geoPath?: string | null;
}

/** Background photo (`GET /api/geo/image/<geo path>`). */
export type GeoCanvasPhoto = {
	src: string;
	/** CC licenses ask for the author, the source and the license. */
	credit: { author: string; href?: string; license?: string; licenseHref?: string };
};

export type GeoCanvasPoi = { id: string; name: string; lat: number; lng: number; miles: number };

/** A query finished. */
export type GeoHitEvent = {
	query: string;
	phase: 'completed' | 'noMatch';
	matches: GeoItem[];
	schools: SchoolRow[];
};

/** The detail panel moved to a geo. */
export type GeoChangeEvent = { geo: GeoItem; chip?: Chip };

/** A node or link was picked. The component never navigates; the host decides. */
export type GeoNodeClickEvent =
	| { type: 'link'; href: string; geo: GeoItem | null; filterId: string; label: string }
	| { type: 'poi'; href: string; geo: GeoItem | null; poi: GeoCanvasPoi }
	| { type: 'school'; school: SchoolRow; geo: GeoItem | null }
	| { type: 'geo'; geo: GeoItem; chip?: Chip }
	| { type: 'bench'; chip?: Chip; geo: GeoItem | null };
