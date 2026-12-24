/** The only public entry of the SOA folder (docs/integration/soa/design.md). */
import * as boundary from './boundary/api.js';
import * as listing from './listing/api.js';
import * as market from './market/api.js';

export const soa = { listing, market, boundary };
