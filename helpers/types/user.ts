/** Account data in our words. Whatever the user service may not know is `null`. */
import type { Listing } from './listing.js';

/** Kept in the server session. The browser gets `firstName` only. */
export type SessionUser = { id: string; firstName: string; email: string };

/** The account is there but not activated; the id is only for the activation email. */
export type PendingActivation = { activationId: string };

export type Profile = {
	firstName: string | null;
	lastName: string | null;
	email: string | null;
	phone: string | null;
};

export type ProfileChanges = { firstName?: string; lastName?: string; phone?: string };

export type NewUser = {
	email: string;
	password: string;
	firstName: string;
	lastName: string;
	phone?: string;
};

export type CodeChannel = 'email' | 'phone';

export type Favorite = { propertyId: string; listing: Listing | null };

export type SavedSearch = { searchId: string; name: string | null; url: string | null };
