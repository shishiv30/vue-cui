// @ts-nocheck
import config from '../config.js';

const APP_HOST = config.appHost || '';

/**
 * Links for the Vue `Sitemap` grid. Relative hrefs get the app host.
 * @param {{ href: string, text: string }[]} links - Array of link items
 */
export function linksData(links) {
	const linksArray = Array.isArray(links) ? links : [];
	const withHost = (href) =>
		href && !/^(http|javascript|#)/.test(href) ? `${APP_HOST}${href}` : href;
	const processedLinks = linksArray.map((link) => {
		if (!link || !link.href) {
			return link;
		}
		link.href = withHost(link.href);
		if (link.extra?.href) {
			link.extra.href = withHost(link.extra.href);
		}
		return link;
	});

	return processedLinks;
}
