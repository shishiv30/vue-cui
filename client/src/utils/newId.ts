/**
 * A random id for a workflow run or an idempotency key: 23 of `0-9a-z-`, which both server checks
 * take. `getRandomValues` works without https, unlike `randomUUID`.
 */
export const newId = () =>
	Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) =>
		n.toString(36).padStart(7, '0'),
	).join('-');
