/** Estimated value of one home (GET /api/value/get). Whole US dollars; `date` is an ISO timestamp. */
export type HomeValue = {
	value: number;
	low: number;
	high: number;
	date: string;
};
