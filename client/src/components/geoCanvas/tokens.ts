/**
 * Token estimate for the "tokens saved" readout: raw input vs the words the active line sends.
 * No tokenizer is bundled; this follows the usual BPE shape (a short word ≈ 1 token, longer words
 * ≈ 1 per 6 letters, digits ≈ 1 per 3, each punctuation mark 1). Shown as ≈ in the UI.
 */
export function estimateTokens(text: string): number {
	let n = 0;
	for (const [s] of text.matchAll(/[A-Za-z]+|\d+|[^\sA-Za-z\d]/g)) {
		n += /^[A-Za-z]/.test(s)
			? Math.ceil(s.length / 6)
			: /^\d/.test(s)
				? Math.ceil(s.length / 3)
				: 1;
	}
	return n;
}

export type TokenStats = {
	rawChars: number;
	rawTokens: number;
	sentTokens: number;
	saved: number;
	pct: number;
};

/** `sent`: the active line words (matched results) — what the query actually sends. */
export function tokenStats(raw: string, sent: string[]): TokenStats {
	const rawTokens = estimateTokens(raw);
	const sentTokens = estimateTokens(sent.join(' '));
	const saved = Math.max(0, rawTokens - sentTokens);
	return {
		rawChars: raw.length,
		rawTokens,
		sentTokens,
		saved,
		pct: rawTokens ? Math.round((saved / rawTokens) * 100) : 0,
	};
}
