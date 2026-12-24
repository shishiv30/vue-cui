# SOA config

| Doc      | Build | Owner                 | Depends on          | Updated    |
| -------- | ----- | --------------------- | ------------------- | ---------- |
| approved | done  | application-developer | [design](design.md) | 2026-12-23 |

## Decision

Every SOA setting lives in `server/soa/`: names, defaults, checks **and** the local value files. This is the user's rule.

| File                                       | In git | Content                                             |
| ------------------------------------------ | ------ | --------------------------------------------------- |
| `server/soa/config.ts`                     | yes    | Reads env, applies defaults, checks required values |
| `server/soa/.env.example`                  | yes    | Names only, no values                               |
| `server/soa/.env.local`                    | no     | Dev values                                          |
| `server/soa/.env.stage`, `.env.production` | no     | Stage and production values, when run from files    |

- `config.ts` picks the file by `NODE_ENV`, the same way `server/config.ts` does.
- **Platform env wins.** On a container platform, values come from its env settings. The folder owns the names; the platform must hold the values.
- A missing host makes that service `unavailable`. It does not stop the server.
- Values never go in docs or code: env names only.

## Names that move out of the root files

`SOA_API_KEY`, `SOA_TIMEOUT`, `PROPERTY_API_DOMAIN`, `USER_API_DOMAIN`, `MARKETSTATISTICS_API_DOMAIN`, `GEO_BOUNDARY_DOMAIN`, `AVM_API_DOMAIN`, `HOMEOWNER_GRPC_HOST`, `HOMEOWNER_PROTO_PATH`, `RATES_API_DOMAIN`, `SOA_CONSUMER_SOURCE` (optional header `Soa-Api-Consumer-Source`, sent only when set).

All names and their empty behaviour: [config.md](../../config.md).

Stay in the root: `GEO_BOUNDARY_DIR` (our files), `GOOGLE_LOGIN_CLIENT_ID`, `GOOGLE_MAPS_API_KEY`, `SESSION_SECRET`, app and CDN hosts.

## Must change before any value file is created

These are real leak risks, checked in the repo on 2026-12-23.

| File                                                      | Today                                    | Needed                                                                                |
| --------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `.gitignore`                                              | Ignores only `.env.local`                | Ignore `server/soa/.env.*`, keep `!server/soa/.env.example`                           |
| `.dockerignore`                                           | `.env*` rules match the root only        | Add `**/.env`, `**/.env.*`, `!**/.env.example`. Without this, secrets enter the image |
| `docker-compose.yml`, `run-docker.sh`, `run-container.sh` | Read root env files                      | Also read `server/soa/.env.<mode>`                                                    |
| `scripts/soa-reverse-proxy.js`, `scripts/boundaries/*`    | Read host names from root env            | Read them through `server/soa/config.ts`                                              |
| `local-dev`, `create-api` skills                          | Name `.env.local` and `server/config.ts` | New path (team-config approval, charter §9)                                           |

Done on 2026-12-23 (SOA-05). Checked: the files Docker copies into the image hold no `.env` file except `server/soa/.env.example`. `docker-compose.yml` covers the two shell scripts, so they did not change.

Any place that runs from files must move these names from its root `.env.<mode>` to `server/soa/.env.<mode>`. The root copies are no longer the place to edit.

## One key

All services share `SOA_API_KEY` ([decision 2026-12-01](../../../notes/decisions.md)). If another SOA needs a key per service, only `config.ts` and `client.ts` change.
