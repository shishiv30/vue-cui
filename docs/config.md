# Config names

Every name is listed with an empty value in `.env.example` (root) or `server/soa/.env.example`. Dev values go in the `.env.local` next to it; on a platform, in its env settings. An empty value never stops the server. At startup, one log line each for the root and the SOA names the optional features that are off.

## Features

| Name                          | File | Turns on                         | When empty                                                             |
| ----------------------------- | ---- | -------------------------------- | ---------------------------------------------------------------------- |
| `SESSION_SECRET`              | root | Stable session cookies           | Dev: random per start. Stage and production: the server does not start |
| `ADMIN_TOKEN`                 | root | Geo canvas admin                 | Admin is off                                                           |
| `GA_ID`                       | root | GA4                              | No script, no request                                                  |
| `SPLIT_API_KEY`               | root | Split flags                      | Treatments from `data/split/local.json`, else default                  |
| `GOOGLE_LOGIN_CLIENT_ID`      | root | Google sign-in (not built yet)   | Off                                                                    |
| `GOOGLE_MAPS_API_KEY`         | root | Google map (build time)          | No map key in the build                                                |
| `SOA_API_KEY`                 | soa  | Key for all SOA calls            | No key header; upstream calls are refused                              |
| `SOA_TIMEOUT`                 | soa  | Upstream timeout in ms           | 5000                                                                   |
| `SOA_CONSUMER_SOURCE`         | soa  | `Soa-Api-Consumer-Source` header | Header not sent                                                        |
| `PROPERTY_API_DOMAIN`         | soa  | Listings                         | Service unavailable                                                    |
| `USER_API_DOMAIN`             | soa  | Accounts and leads               | Service unavailable                                                    |
| `MARKETSTATISTICS_API_DOMAIN` | soa  | Market data                      | Service unavailable                                                    |
| `GEO_BOUNDARY_DOMAIN`         | soa  | Remote boundaries                | Local boundary files only                                              |
| `AVM_API_DOMAIN`              | soa  | Home value                       | Service unavailable                                                    |
| `RATES_API_DOMAIN`            | soa  | Mortgage rates                   | Service unavailable                                                    |
| `HOMEOWNER_GRPC_HOST`         | soa  | Homeowner data                   | Service unavailable                                                    |
| `HOMEOWNER_PROTO_PATH`        | soa  | Homeowner data                   | Service unavailable                                                    |

## App, build and tools

All in the root file. Empty means the built-in default.

| Name                                                                    | For                                               |
| ----------------------------------------------------------------------- | ------------------------------------------------- |
| `NODE_ENV`                                                              | Mode; set by the npm scripts                      |
| `PORT`, `DOMAIN`, `APP_HOST`, `CDN_HOST`, `APP_NAME`                    | Server address and name                           |
| `GEO_BOUNDARY_DIR`                                                      | Local boundary files (`data-out/boundaries/out`)  |
| `GIT_SHA`                                                               | Build id in geo canvas feedback (package version) |
| `DEV_SERVER_HOST`, `DEV_SERVER_PORT`                                    | Vite dev server                                   |
| `DOCKER_PORT`, `DOCKER_BUILD_TARGET`                                    | Docker                                            |
| `STORYBOOK_BASE`, `PUBLIC_PATH`, `SB_URL`                               | Storybook build and tests                         |
| `CENSUS_API_KEY`                                                        | Geo profile sync                                  |
| `ANTHROPIC_API_KEY`, `REVIEW_MODEL`                                     | Feedback review script                            |
| `POI_DATABASE_URL`, `POI_SERVICE_PORT`                                  | POI service                                       |
| `SOA_PROXY_ALLOW` (`server/soa/.env.local`)                             | Client IPs allowed on the SOA reverse proxy       |
| `NAS_HOST`, `NAS_SSH_PORT`, `NAS_USER`, `NAS_DIR`                       | [NAS deploy](nas-deploy.md)                       |
| `SOA_PROXY_PORT`, `BOUNDARY_OUT`, `LIGHTHOUSE_URL`, `LIGHTHOUSE_OUTPUT` | Scripts                                           |
