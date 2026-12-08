/** Lat/lng → canvas points by order only: north on top, west on the left; distance is ignored. */
export type LatLng = { lat: number; lng: number };
export type Box = { x: number; y: number; w: number; h: number };
export type OrderOptions = { maxGapX: number; maxGapY: number; aspect: number };

/**
 * Grid positions for `points`, centered in `box` with even gaps.
 * Rows are filled north → south; each row is sorted west → east and centered on its own.
 */
export function orderLayout(points: LatLng[], box: Box, opt: OrderOptions) {
	const n = points.length;
	const out: { x: number; y: number }[] = new Array(n);
	if (!n) return out;
	const cols = Math.min(n, Math.max(1, Math.round(Math.sqrt(n * opt.aspect))));
	const rowCount = Math.ceil(n / cols);
	const gapX = Math.min(opt.maxGapX, box.w / cols);
	const gapY = Math.min(opt.maxGapY, box.h / rowCount);
	const byLat = points.map((_, i) => i).sort((a, b) => points[b].lat - points[a].lat);
	const cy = box.y + box.h / 2;
	for (let r = 0; r < rowCount; r++) {
		const row = byLat.slice(r * cols, (r + 1) * cols).sort((a, b) => points[a].lng - points[b].lng);
		const y = cy + (r - (rowCount - 1) / 2) * gapY;
		row.forEach((idx, c) => {
			out[idx] = { x: box.x + box.w / 2 + (c - (row.length - 1) / 2) * gapX, y };
		});
	}
	return out;
}
