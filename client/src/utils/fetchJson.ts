/** GET (or `init`) a JSON endpoint. Network error, non-2xx or bad JSON: `null`. */
export async function getJson<T>(url: string, init?: RequestInit): Promise<T | null> {
	try {
		const res = await fetch(url, init);
		return res.ok ? ((await res.json()) as T) : null;
	} catch {
		return null;
	}
}
