/** Estimated value of one home (GET /api/value/get). Whole US dollars; `date` is `YYYY-MM-DD`. */
export type HomeValue = {
	value: number;
	low: number;
	high: number;
	date: string;
};
