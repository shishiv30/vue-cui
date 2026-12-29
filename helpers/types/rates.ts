/** Mortgage rate estimate (GET /api/rates/get). `rate` is in percent; `date` is an ISO timestamp. */
export type RateEstimate = {
	rate: number;
	date: string;
};

/** Loan terms in years that can be asked for. */
export const LOAN_YEARS = [15, 20, 30];
