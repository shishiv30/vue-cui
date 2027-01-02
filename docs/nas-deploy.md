# Deploy to llmwikil.com (NAS + Cloudflare Tunnel)

```
visitor → Cloudflare → tunnel → NAS container pure-ui:3000 → Mac:8787 → SOA
```

The site needs the Mac: when it is off or asleep, pages that call SOA fail.

**Login required:** SOA data is for signed-in users only. Before the tunnel goes live, add a
Cloudflare Access application for `llmwikil.com` (Zero Trust → Access → Applications, self-hosted)
with an Allow policy for the emails that may open the site.

## 1. NAS

Needs Docker with Compose, rsync, and SSH with a key. Set `NAS_HOST`, `NAS_SSH_PORT`, `NAS_USER` and `NAS_DIR` in
`.env.local` on the Mac, then:

```bash
./scripts/deploy-nas.sh --check
```

## 2. Env files on the NAS

Create them in `NAS_DIR`. The deploy script never uploads `.env*`.

`.env.production`:

```bash
APP_HOST=https://llmwikil.com
CDN_HOST=https://llmwikil.com
SESSION_SECRET=
GOOGLE_MAPS_API_KEY=
```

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

`.env.cloudflared`:

```bash
TUNNEL_TOKEN=
```

## 3. Cloudflare

1. Add `llmwikil.com` to Cloudflare and set the registrar's name servers to the ones it shows.
2. Zero Trust → Networks → Tunnels → create a Cloudflared tunnel. Put its token in `.env.cloudflared`.
3. Create the Access application (see the top) first.
4. Public hostname: `llmwikil.com` → `HTTP` → `pure-ui:3000`.

No router port is opened.

## 4. SOA reverse proxy on the Mac

The proxy is off until you start it, and refuses every other machine until `SOA_PROXY_ALLOW` in
`server/soa/.env.local` holds the NAS IP. Then:

```bash
node scripts/soa-reverse-proxy.js on
```

`off` stops it, `status` shows it. Give the Mac a fixed LAN IP in the router and keep it awake. It
does not restart by itself after a reboot.

## 5. Deploy

```bash
./scripts/deploy-nas.sh
```

Run it in your own terminal: `sudo` on the NAS asks for the password.

Check `http://NAS_HOST:3002` on the LAN, then `https://llmwikil.com`.
