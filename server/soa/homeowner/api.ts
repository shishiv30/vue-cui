/**
 * Homeowner SOA: the claimed homes of one user. The upstream is gRPC (APP-06).
 * Every function answers with the user's homes after the call.
 */
import type { HomeLoanInput, OwnedHome } from '../../../helpers/types/home.js';
import { fail, type Result } from '../../../helpers/types/result.js';

type Homes = Promise<Result<OwnedHome[]>>;

// Missing for all four: the gRPC client, the service proto file and the host.
const pending = async (): Homes => fail('unavailable');

export const searchHomesByUserId: (userId: string) => Homes = pending;
export const claimHome: (userId: string, propertyId: string) => Homes = pending;
export const removeHome: (userId: string, propertyId: string) => Homes = pending;
export const saveHomeLoans: (userId: string, propertyId: string, loans: HomeLoanInput[]) => Homes =
	pending;
