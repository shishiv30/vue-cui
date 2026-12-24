/** `/api/lead/send` (docs/integration/apps/lead.md). Never log name, email or phone. */
import express, { type Request, type RequestHandler } from 'express';
import config from '../config.js';
import { guard } from '../middleware/guard.js';
import { checkBody, privately } from '../middleware/private.js';
import { soa } from '../soa/index.js';
import { answer, sendResult } from '../utils/sendResult.js';
import { runOnce } from '../utils/workflowStore.js';
import { getGeoData } from '../../data/index.js';
import leadText from '../../data/comps/lead.js';
import { getGeoByPath, searchZipcodeByPath, titleCase } from '../../helpers/geo.js';
import { fail, ok, type Result } from '../../helpers/types/result.js';
import type { LeadType } from '../../helpers/types/lead.js';
import {
	isEmailField,
	isPhoneNumber,
	isPropertyId,
	isText,
	phoneDigits,
} from '../../helpers/validate.js';

const RATE = { max: 5 };

const RULES = {
	type: (value: unknown) => typeof value === 'string' && Object.hasOwn(leadText.cta, value),
	name: isText(100),
	email: isEmailField,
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

type LeadRequest = Request & { session?: { landingUrl?: string }; sessionID: string };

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

	const open: RequestHandler = (req, res, next) => {
		if (blocked()) sendResult(res, fail('unavailable'));
		else if (!(req as LeadRequest).session) sendResult(res, fail('not_allowed'));
		else next();
	};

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
		open,
		answer(
			'lead.send',
			(req: LeadRequest) => {
				const { session, sessionID } = req;
				const body = req.body as Body & { key: string };
				const send = async () => {
					const place = await searchPlaceByBody(body, geoData);
					if (!place.ok) return place;
					const [firstName, ...others] = body.name.trim().split(/\s+/);
					const lastName = others.join(' ');
					// Without the query: it may hold a one-time token.
					const landingPage = session!.landingUrl?.split('?')[0];
					const pageUrl = pageUrlOf(req);
					// The whole id (`[\w-]` only): `detail_p-1` is not the page of `p-12`.
					const onHome =
						body.propertyId && new RegExp(`/detail_${body.propertyId}(/|$)`).test(pageUrl ?? '');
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
				return runOnce(sessionID, `lead:${body.key}`, send, { again: true });
			},
			({ ok }) => ({ done: ok, textVersion: leadText.consent.textVersion }),
		),
	);

	return router;
}

export default createLeadRouter();
