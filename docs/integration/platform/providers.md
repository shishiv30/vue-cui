# Third-party providers

| Doc      | Build | Owner                 | Depends on | Updated    |
| -------- | ----- | --------------------- | ---------- | ---------- |
| approved | todo  | application-developer | —          | 2026-12-23 |

Not SOA: these are public platforms. They do not change when the SOA changes, so they stay outside `server/soa/`.

| Provider       | For                      | Where it lives                                        | Status        |
| -------------- | ------------------------ | ----------------------------------------------------- | ------------- |
| Google sign-in | Login                    | Token check in the login route; client id in root env | todo (ACC-08) |
| Apple sign-in  | Login                    | Same pattern                                          | later         |
| Google Maps    | Map                      | Exists                                                | done          |
| GA4            | Analytics                | One browser adapter, [tracking.md](tracking.md)       | needs id      |
| Split          | Feature flags, A/B tests | One server adapter, [experiments.md](experiments.md)  | needs key     |
| Email and SMS  | Codes                    | **None.** The user service sends them                 | n/a           |

Config names and what an empty value does: [config.md](../../config.md).

## Rules

- One adapter file per provider. Pages and components never call a provider directly.
- The app works when a provider is down or blocked.
- A provider reached **through** the SOA (rates or lead partners today) counts as SOA and goes into `server/soa/`.
