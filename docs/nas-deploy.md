# Deploy to llmwikil.com (NAS + Cloudflare Tunnel)

## How it fits together

```
visitor → Cloudflare Access → tunnel magewords-nas → NAS:3012 (pure-ui) → Mac:8787 → SOA
```

| Part                   | Where                     | Notes                                       |
| ---------------------- | ------------------------- | ------------------------------------------- |
| App container          | NAS, `NAS_DIR`, port 3012 | `docker-compose.nas.yml`, image `pure-web`  |
| Tunnel `magewords-nas` | Already runs on the NAS   | Also serves other sites; change only routes |
| Login                  | Cloudflare Access         | Whole site, both host names                 |
| SOA reverse proxy      | The Mac                   | `scripts/soa-reverse-proxy.js`              |
| Old site               | NAS container, port 3002  | Kept for rollback                           |

The site needs the Mac: when it is off or asleep, pages that call SOA fail.

**Login required:** SOA data is for signed-in users only. Never point a public route at the app
without an Access application. On the LAN, `http://NAS_HOST:3012` has no login.

## First-time setup

### 1. NAS access

Needs Docker with Compose (Synology: Container Manager) and SSH. In `.env.local` on the Mac set
`NAS_HOST`, `NAS_SSH_PORT`, `NAS_USER` and `NAS_DIR` (a folder under the user's home, such as
`pure-web`). The deploy script does not use the NAS password from any file.

Install your SSH key, then check:

```bash
ssh-copy-id -p NAS_SSH_PORT NAS_USER@NAS_HOST
./scripts/deploy-nas.sh --check
```

If SSH still asks for the password, the home folder is probably too open for key login. On the NAS:

```bash
chmod 755 ~; chmod 700 ~/.ssh; chmod 600 ~/.ssh/authorized_keys
```

### 2. Env files on the NAS

Create them in `NAS_DIR`. The deploy script never uploads `.env*`.

`.env.production`:

```bash
APP_HOST=https://llmwikil.com
CDN_HOST=https://llmwikil.com
SESSION_SECRET=
GOOGLE_MAPS_API_KEY=
DOCKER_PORT=3012
ADMIN_TOKEN=
```

- `SESSION_SECRET`: long random text (`openssl rand -hex 32`). The app does not start without it.
- `GOOGLE_MAPS_API_KEY`: read at build time; redeploy after a change.
- `ADMIN_TOKEN`: signs in to `/geo/console`. Empty turns the console off.

`server/soa/.env.production` (`MAC_IP` is the Mac's fixed LAN address):

```bash
SOA_API_KEY=
PROPERTY_API_DOMAIN=http://MAC_IP:8787/property
USER_API_DOMAIN=http://MAC_IP:8787/user
MARKETSTATISTICS_API_DOMAIN=http://MAC_IP:8787/market
GEO_BOUNDARY_DOMAIN=http://MAC_IP:8787/boundary
AVM_API_DOMAIN=http://MAC_IP:8787/avm
RATES_API_DOMAIN=http://MAC_IP:8787/rates
```

Leave out the lines whose upstream is empty on the Mac. The proxy does not forward gRPC
(`HOMEOWNER_GRPC_HOST`).

### 3. Cloudflare

The domain is already on Cloudflare. No router port is opened.

1. Zero Trust → Access controls → Applications → Add → Self-hosted and private → Public DNS. Add
   `llmwikil.com` and `www.llmwikil.com`, with an Allow policy for the emails that may open the
   site. Check that the policy is attached to the application.
2. Networking → Tunnels → `magewords-nas` → Routes: point both host names at
   `http://172.17.0.1:3012` (the Docker host as the tunnel container sees it).

### 4. SOA reverse proxy on the Mac

In `server/soa/.env.local` set `SOA_PROXY_ALLOW` to the NAS IP. Other machines are refused; the
Mac itself is always allowed. Give the Mac a fixed LAN IP in the router and keep it awake.

```bash
node scripts/soa-reverse-proxy.js on
```

`off` stops it, `status` shows it. It does not restart by itself after a reboot.

## Deploy and redeploy

Run in your own terminal, since `sudo` on the NAS asks for the password:

```bash
./scripts/deploy-nas.sh
```

It sends the source and the boundary files as `tar` over SSH, then builds and starts on the NAS.
`.env*`, `node_modules`, `dist`, `logs` and `data/nces-raw` are not sent. Files deleted in the repo
stay on the NAS; remove them there by hand.

After a change of env files only, restart on the NAS (in `NAS_DIR`):

```bash
sudo /usr/local/bin/docker compose -f docker-compose.nas.yml --env-file .env.production up -d
```

## Verify

| Check                                            | Expected                      |
| ------------------------------------------------ | ----------------------------- |
| `curl -I http://NAS_HOST:3012`                   | `200`                         |
| `curl -I https://llmwikil.com` (and `www`)       | `302` to the Cloudflare login |
| `node scripts/soa-reverse-proxy.js status` (Mac) | on                            |
| Sign in, open the home page and a property page  | Listing data shows            |

## Geo search feedback

Users' Good / Bad reports are saved in `NAS_DIR/logs/geo-canvas-feedback/`, one file per UTC day
([details](geo-canvas-feedback.md)). They reach the file within 10 minutes. Rebuilds keep them.
`https://llmwikil.com/geo/console` shows them live; sign in with `ADMIN_TOKEN`.

## Logs and rollback

App logs, on the NAS in `NAS_DIR`:

```bash
sudo /usr/local/bin/docker compose -f docker-compose.nas.yml --env-file .env.production logs --tail 100
```

To go back to the old site, point both tunnel routes at `http://172.17.0.1:3002`.

## Troubleshooting

| Problem                              | Cause and fix                                                            |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `docker: command not found` over SSH | Synology: use `/usr/local/bin/docker`                                    |
| `permission denied ... docker.sock`  | Run Docker with `sudo`                                                   |
| `rsync` is refused                   | Synology blocks it unless its rsync service is on; the script uses `tar` |
| Console shows "Admin is off"         | `ADMIN_TOKEN` is empty, or the container was not recreated               |
| Pages load but have no listing data  | The proxy is off, the Mac sleeps or its IP changed                       |
| Proxy answers `403`                  | `SOA_PROXY_ALLOW` does not hold the NAS IP                               |
| The site opens without a login       | The Access application misses that host name or its policy               |
