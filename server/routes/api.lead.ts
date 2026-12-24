/** `/api/lead/send` (docs/integration/apps/lead.md). Never log name, email or phone. */
import express, { type Request, type Response, type NextFunction } from 'express';
import config from '../config.js';
import { guard } from '../middleware/guard.js';
import { checkBody, privately } from '../middleware/private.js';
import { soa } from '../soa/index.js';
import { logStep } from '../utils/requestLog.js';
import { sendResult } from '../utils/sendResult.js';
import { runOnce } from '../utils/workflowStore.js';
import { getGeoData } from '../../data/index.js';
import leadText from '../../data/comps/lead.js';
import { getGeoByPath, searchZipcodeByPath, titleCase } from '../../helpers/geo.js';
import { fail, ok, type Result } from '../../helpers/types/result.js';
import type { LeadType } from '../../helpers/types/lead.js';
import { isEmail, isPhoneNumber, isPropertyId } from '../../helpers/validate.js';

const RATE = { max: 5 };

/** A US number as typed → its 10 digits. */
const phoneDigits = (value: unknown) =>
	String(value)
		.replace(/[\s().+-]/g, '')
		.replace(/^1(?=\d{10}$)/, '');
const isText =
	(max: number) =>
	(value: unknown): value is string =>
		typeof value === 'string' && value.trim().length > 0 && value.length <= max;

const RULES = {
	type: (value: unknown) => typeof value === 'string' && Object.hasOwn(leadText.cta, value),
	name: isText(100),
	email: (value: unknown) => isText(200)(value) && isEmail(value),
	phone: (value: unknown) => isText(30)(value) && isPhoneNumber(phoneDigits(value)),
	propertyId: isPropertyId,
	geoPath: (value: unknown) => isText(200)(value) && /^[\w/-]+$/.test(value as string),
	/** Made by the browser, one per filled form. */
	key: (value: unknown) => typeof value === 'string' && /^[\w-]{8,64}$/.test(value),
};

type Body = {
	type: LeadType;
	name: string;
	email: string;
	phone: string;
	propertyId?: string;
	geoPath?: string;
};

type Place = { zipcode: string; state?: string; cityName?: string; address?: string };

/** The place of the home, else of the geo path. Only what has a value. */
async function searchPlaceByBody(
	{ propertyId, geoPath }: Body,
	geoData: typeof getGeoData,
): Promise<Result<Place>> {
	if (propertyId) {
		const listing = await soa.listing.searchPlaceById(propertyId);
		if (!listing.ok) return listing;
		if (listing.data) {
			const { zipcode, state, city, street } = listing.data;
			return ok({
				zipcode,
				...(state && { state }),
				...(city && { cityName: city }),
				...(street && { address: street }),
			});
		}
	}
	const zipcode = geoPath ? searchZipcodeByPath(geoPath, geoData()) : null;
	if (!zipcode) {
		return fail('invalid_input', { [geoPath ? 'geoPath' : 'propertyId']: 'no_zipcode' });
	}
	const { state, city } = getGeoByPath(geoPath!)!;
	return ok({ zipcode, state, ...(city && { cityName: titleCase(city) }) });
}

/** The page that sent the form: ours only, without its query. */
function pageUrlOf(req: Request) {
	const url = req.get('referer')?.split(/[?#]/)[0];
	return url?.startsWith(`${config.appHost}/`) ? url : undefined;
}

export function createLeadRouter({ geoData = getGeoData } = {}) {
	const router = express.Router();
	const placeholder = leadText.consent.textVersion.endsWith('-placeholder');
	/** Production never sends a lead under placeholder consent text. */
	const blocked = () => placeholder && config.mode === 'production';
	if (blocked()) {
		console.warn('[lead] off: the consent text in data/comps/lead.js is a placeholder');
	}

	/**
	 * @openapi
	 * /lead/send:
	 *   post:
	 *     summary: Ask to be contacted. Sending is the consent to the shown text.
	 *     requestBody:
	 *       required: true
	 *       content:
	 *         application/json:
	 *           schema:
	 *             type: object
	 *             required: [type, name, email, phone, key]
	 *             properties:
	 *               type: { type: string, enum: [contact, tour] }
	 *               name: { type: string }
	 *               email: { type: string }
	 *               phone: { type: string }
	 *               propertyId: { type: string, description: This or geoPath }
	 *               geoPath: { type: string, example: tx/austin }
	 *               key: { type: string, description: The same key sends once }
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       400: { description: "invalid_input; `no_zipcode`: no zipcode for this home or place" }
	 *       403: { description: "not_allowed: bad origin or no session" }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Lead]
	 */
	router.post(
		'/send',
		privately,
		guard({ rate: RATE }),
		checkBody(RULES, ['propertyId', 'geoPath']),
		async (req: Request, res: Response, next: NextFunction) => {
			const { session, sessionID } = req as Request & {
				session?: { landingUrl?: string };
				sessionID: string;
			};
			if (blocked()) return sendResult(res, fail('unavailable'));
			if (!session) return sendResult(res, fail('not_allowed'));
			const body = req.body as Body & { key: string };
			const send = async () => {
				const place = await searchPlaceByBody(body, geoData);
				if (!place.ok) return place;
				const [firstName, ...others] = body.name.trim().split(/\s+/);
				const lastName = others.join(' ');
				// Without the query: it may hold a one-time token.
				const landingPage = session.landingUrl?.split('?')[0];
				const pageUrl = pageUrlOf(req);
				const onHome = body.propertyId && pageUrl?.includes(`detail_${body.propertyId}`);
				return soa.lead.sendLead({
					type: body.type,
					firstName,
					...(lastName && { lastName }),
					email: body.email.trim(),
					phone: phoneDigits(body.phone),
					...place.data,
					...(body.propertyId && { propertyId: body.propertyId }),
					...(landingPage && { landingPage }),
					...(pageUrl && { pageUrl }),
					...(onHome && { propertyUrl: pageUrl }),
					cta: leadText.cta[body.type],
					consent: leadText.consent,
				});
			};
			try {
				const result = await runOnce(sessionID, `lead:${body.key}`, send, { again: true });
				logStep('lead.send', {
					done: result.ok,
					textVersion: leadText.consent.textVersion,
				});
				sendResult(res, result);
			} catch (error) {
				next(error);
			}
		},
	);

	return router;
}

export default createLeadRouter();
