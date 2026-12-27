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

/** The phone changes apart, by SMS code. */
export type ProfileChanges = { firstName?: string; lastName?: string };

/** What the sign-in dialog may know about an email: never an id, a name or a full phone. */
export type EmailCheck = {
	exists: boolean;
	hasPassword: boolean;
	emailVerified: boolean;
	phoneVerified: boolean;
	phoneLast4: string | null;
};

export type CodeChannel = 'email' | 'phone';

export type Favorite = { propertyId: string; listing: Listing | null };

export type SavedSearch = { searchId: string; name: string | null; url: string | null };
