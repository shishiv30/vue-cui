import type { NextFunction, Request, Response } from 'express';
import { ERROR_STATUS, type Result } from '../../helpers/types/result.js';
import { getRequestId, logStep } from './requestLog.js';

/** Turns a `Result` into the HTTP answer of docs/integration/api (the data itself, or `error`). */
export function sendResult(res: Response, result: Result<unknown>) {
	if (result.ok) {
		res.status(200).json(result.data ?? { ok: true });
		return;
	}
	const { code, fields } = result.error;
	logStep(`error.${code}`);
	res.status(ERROR_STATUS[code]).json({
		error: {
			code,
			requestId: getRequestId(),
			...(code === 'invalid_input' && fields && { fields }),
		},
	});
}

/** The last handler of a route: run, log the step (`detail` of the result), answer. */
export const answer =
	<R extends Request = Request>(
		step: string,
		run: (req: R, res: Response) => Promise<Result<unknown>>,
		detail: (result: Result<unknown>) => Record<string, unknown> = ({ ok }) => ({ done: ok }),
	) =>
	async (req: Request, res: Response, next: NextFunction) => {
		try {
			const result = await run(req as R, res);
			logStep(step, detail(result));
			sendResult(res, result);
		} catch (error) {
			next(error);
		}
	};
