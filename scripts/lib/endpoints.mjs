/** Open-data upstreams used by the sync scripts. One place per host. */
export const CENSUS_FILES = 'https://www2.census.gov';
export const CENSUS_API = 'https://api.census.gov/data';
export const CENSUS_GEOCODER = 'https://geocoding.geo.census.gov/geocoder';
export const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';
export const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';
export const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
export const NOAA_NCEI = 'https://www.ncei.noaa.gov/access/services';

/** Wikidata SPARQL GET url for a query. */
export const wikidataUrl = (query) => `${WIKIDATA_SPARQL}?query=${encodeURIComponent(query)}`;

/** ACS 5-year endpoint of a year. */
export const acs5Url = (year) => `${CENSUS_API}/${year}/acs/acs5`;
