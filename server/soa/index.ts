/** The only public entry of the SOA folder (docs/integration/soa/design.md). */
import * as boundary from './boundary/api.js';
import * as homeowner from './homeowner/api.js';
import * as lead from './lead/api.js';
import * as listing from './listing/api.js';
import * as market from './market/api.js';
import * as rates from './rates/api.js';
import * as user from './user/api.js';
import * as value from './value/api.js';

export const soa = { listing, market, boundary, value, rates, homeowner, lead, user };
