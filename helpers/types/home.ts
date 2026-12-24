/**
 * A home the signed-in user claimed (`/api/home/*`, docs/integration/apps/homeowner.md).
 * Whatever the upstream may not know is `null`. Money in whole US dollars.
 */
import type { HomeValue } from './value.js';

export type HomeLoan = {
	id: string | null;
	balance: number | null;
	/** Percent a year. */
	rate: number | null;
	/** Loan term. */
	years: number | null;
	/** `YYYY-MM-DD`. */
	startDate: string | null;
	monthlyPayment: number | null;
};

export type OwnedHome = {
	propertyId: string;
	address: string | null;
	value: HomeValue | null;
	equity: number | null;
	loans: HomeLoan[];
};

/** A loan as `POST /api/home/save` takes it: any field may be left out. */
export type HomeLoanInput = Partial<HomeLoan>;
