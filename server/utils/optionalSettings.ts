/** Settings that switch a feature off when empty (docs/config.md). Names only, never values. SOA ones: server/soa/config.ts. */
export const OPTIONAL_SETTINGS = [
	'GA_ID',
	'SPLIT_API_KEY',
	'GOOGLE_LOGIN_CLIENT_ID',
	'ADMIN_TOKEN',
];

export const searchEmptySettings = (env: NodeJS.ProcessEnv = process.env) =>
	OPTIONAL_SETTINGS.filter((name) => !env[name]);
