# Open questions

| Doc      | Build | Owner           | Depends on | Updated    |
| -------- | ----- | --------------- | ---------- | ---------- |
| approved | n/a   | docs-maintainer | —          | 2026-12-23 |

Asked when the sub-project starts. The recommendation comes first. Move an answer to [decisions.md](decisions.md).

## SOA folder

- [ ] When to add the same-domain check for public routes (SOA-02)?
- [ ] Is a second SOA already planned? If yes, its API document makes the swap drill real.

## Geo and links

- [ ] Finding the position of any typed street address: search its zip or city for now (recommended) / choose a geocoder
- [ ] Street in the browser POI pack: ask the server when a link needs it (recommended, small download) / add it to the pack
- [ ] Unmarked data, 42,496 school rows without merged NCES data: keep (recommended) / remove
- [ ] Unmarked data, school ratings: keep (recommended) / hide / find an open source
- [ ] Gyms, restaurants, cafes, grocery stores: add them to the POI files from Overture / leave out for now (recommended, the files grow a lot)
- [ ] How do the boundary files (277 MB) reach the server: storage read at start (recommended) / inside the image

## Account

- [x] Test accounts: the user tests by hand and may give accounts later (user, 2026-12-24)
- [ ] Google login and `google-auth-library`: later (user, 2026-12-24)
- [ ] Google email matches an existing account: prove ownership first (recommended) / connect automatically
- [ ] Default after email: code (recommended) / password
- [ ] Show "use Google" after a failed password? Yes, rate limited (recommended) / never say it
- [ ] Which notification choices exist, and in which system?

## Workflow

- [ ] Unfinished contact details: keep 1 day (recommended) / only after sending / other
- [ ] With an SOA store: guest answers and saved answers both exist after login. Newest wins (recommended) / ask the user

## Production

- [ ] How many proxies stand before Node? Later (user, 2026-12-24). Roadmap API-06
- [x] Shared session store: not now. One server, sessions in memory (user, 2026-12-24)

## Apps

- [ ] Rates service: which host, and does it accept our key? Later. Our own API comes first (user, 2026-12-24)
- [x] Value service forbids showing its value: not used. We compute our own estimate in the browser (user, 2026-12-24)

Business questions are in each app doc under "Decide at kickoff": [lead](../apps/lead.md), [valuation](../apps/valuation.md), [rates](../apps/rates.md), [homeowner](../apps/homeowner.md). Platform questions: [tracking](../platform/tracking.md), [experiments](../platform/experiments.md).
