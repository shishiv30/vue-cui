// Pure leaf: no imports.
/** Regex alternation of phrases: longest first (so "close to" beats "close"), spaces match any gap. */
export const alt = (list: string[]) =>
	[...list]
		.sort((a, b) => b.length - a.length)
		.map((p) => p.replace(/ /g, '\\s+'))
		.join('|');
