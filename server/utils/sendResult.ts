import type { Response } from 'express';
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
