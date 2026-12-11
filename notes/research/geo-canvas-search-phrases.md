# Geo canvas search phrases

Real phrases home searchers type, gathered per round. Format: phrase → intent → our filter / metric / dim (or "none").


## Round 1 — Property types

Sources: Zillow/Redfin/Realtor.com home-type filters (Houses, Townhomes, Multi-family, Condos/Co-ops, Lots/Land, Apartments, Manufactured), common autocomplete and buyer-forum wording.

- condo / co-op / loft / apartment (have) → unit in shared building → propertyTypes: condo
- penthouse → top-floor condo unit → propertyTypes: condo
- brownstone → urban attached rowhome → propertyTypes: townhouse
- rowhome → attached row house → propertyTypes: townhouse
- twin home / twinhome → half of a paired house, sold separately → propertyTypes: townhouse
- villa → attached or small HOA home (FL, AZ usage) → propertyTypes: townhouse
- patio home → small attached/semi-detached HOA home → propertyTypes: townhouse
- zero lot line → home built on the lot edge → propertyTypes: single_family
- bungalow → small one-story house → propertyTypes: single_family
- cottage → small house → propertyTypes: single_family
- ranch-style / rambler → one-level house → propertyTypes: single_family (note: bare "ranch" is (have) as other)
- farmhouse → rural house → propertyTypes: single_family
- cabin (have, other) / log cabin → rural or vacation house → propertyTypes: other
- lake house / beach house → waterfront house → propertyTypes: single_family
- tiny house → very small house (often on wheels) → propertyTypes: mobile
- manufactured home (have) / modular home → factory-built house → propertyTypes: mobile
- trailer (have) / double wide / single wide → manufactured home → propertyTypes: mobile
- 4-plex / quadplex / 4 unit → small multi-unit → propertyTypes: multi_family
- 2 unit / two family / income property → rental-income building → propertyTypes: multi_family
- house with ADU / in-law suite → house with extra unit → propertyTypes: single_family
- buildable lot / farm land / ranch land (acreage) → land purchase → propertyTypes: land
- houseboat (have) / floating home → home on water → propertyTypes: other
- timeshare → shared-use vacation interest → none

## Round 2 — Listing status

- foreclosures near me → status:foreclosure + geo:user → top volume; Opendoor says portal foreclosure filters span pre-foreclosure, auction and REO
- bank owned homes → status:reo → synonym of "REO"; map both to one status
- reo properties in {city} → status:reo + geo:city → investor wording
- short sale homes → status:short-sale → often shown as "contingent – short sale"; long lender wait
- pending homes in {city} → status:pending → Redfin: all contingencies met/waived
- under contract homes → status:pending (contingent) → Redfin: "active under contract"; group with contingent
- contingent listings → status:contingent → offer accepted, conditions open; may take backup offers
- accepting backup offers → status:pending-backups → Redfin label "Pending-Taking Backups"
- new listings today → status:active + sort:newest → "just listed" synonym
- just listed homes {zip} → status:active + days-on-market<=7 + geo:zip → recency intent
- coming soon homes → status:coming-soon → Redfin: listed within 21 days; Zillow/Redfin filter "Coming Soon"
- price reduced homes → flag:price-reduced → Realtor.com search option "recent price reductions"
- price drop houses near me → flag:price-reduced + geo:user → casual synonym
- open houses this weekend → flag:open-house + date:weekend → Realtor.com "upcoming open houses"
- recently sold homes {city} → status:sold + sold-within:90d → valuation/comps intent
- off market homes → status:off-market → no live listing; show history/estimate, not results
- foreclosure auction homes → status:auction → separate from REO; cash/as-is warning
- pre foreclosure homes → status:pre-foreclosure → notice of default; not for sale yet
- rent to own homes → type:rent-to-own → rare inventory; fallback to rentals + low-down tips
- houses for rent {city} → listing:rent + geo:city → switch buy/rent mode, not a status

Sources:
- https://support.redfin.com/hc/en-us/articles/360001454231-Status-of-Property
- https://www.redfin.com/resources/what-is-contingent-vs-pending
- https://www.redfin.com/resources/under-contract
- https://www.zillow.com/news/zillows-coming-soon/
- https://www.zillow.com/learn/how-to-find-foreclosures-on-zillow
- https://corpblog.wpengine.com/how-to-personalize-your-home-search-on-realtor-com
- https://www.opendoor.com/articles/how-to-find-foreclosed-homes
- https://www.bankrate.com/real-estate/contingent-meaning/
- Note: the Reddit search returned no Reddit threads; buyer wording comes from portal/lender guides.

## Round 3 — Beds/baths

- 3 bed 2 bath homes for sale → beds:3 + baths:2 → most common combo; Redfin slug "3-bedroom-2-bath"
- 3 bedroom 2 bath {city} → beds:3 + baths:2 + geo:city → Redfin city landing page wording
- 3br 2ba / 3br/2ba → beds:3 + baths:2 → listing shorthand; parse "br"/"ba"
- 3/2 house → beds:3 + baths:2 → agent shorthand; only when next to home words
- 4 bedroom houses for sale → beds:4+ + type:house → Zillow "4-bedrooms", Homes.com "4-bedroom"
- 4 bed homes {zip} → beds:4+ + geo:zip → Compass "4-bed" slug
- at least 3 bedrooms → beds:3+ → explicit minimum
- 3+ beds / 3 beds or more → beds:3+ → portal filter label "3+"
- 5 bedroom house with 3 bathrooms → beds:5 + baths:3 → large-family intent
- 2.5 bath homes → baths:2.5+ → half bath counts as 0.5
- 2 full baths → baths.full:2 → ignore half baths
- 1.5 bath townhouse → baths:1.5 + type:townhouse → half-bath common on townhomes
- 2 bedroom 2 bath condo → beds:2 + baths:2 + type:condo → condo shoppers want split baths
- one bedroom condo for sale → beds:1 + type:condo → Redfin slug "1-bedroom-condo"
- 1 bed 1 bath apartment → beds:1 + baths:1 → often rent intent; check buy/rent
- studio apartment / studio condo → beds:0 → studio = 0 bedrooms, not "any"
- max 2 bedrooms / up to 2 beds → beds.max:2 → Homes.com uses "bed-max"
- single story 3 bedroom → beds:3 + stories:1 → beds plus a feature filter
- 3 bedroom with basement → beds:3 + feature:basement → beds plus a feature filter
- 6+ bedroom homes → beds:6+ → top bucket of the filter
- master on main 4 bed → beds:4 + feature:primary-on-main → beds plus a layout feature

Sources:
- https://www.redfin.com/city/8903/TX/Houston/3-bedroom-2-bath
- https://www.redfin.com/city/16409/CA/Sacramento/3-bedroom-2-bath
- https://www.redfin.com/city/16163/WA/Seattle/1-bedroom-condo
- https://www.zillow.com/bellevue-wa/4-bedrooms/2_p/
- https://www.compass.com/homes-for-sale/burbank-il/4-bed
- https://www.homes.com/houston-tx/houses-for-sale/4-bedroom
- https://www.homes.com/redmond-wa/downtown-redmond-neighborhood/?bed-max=1
- Note: the search tool gave no autocomplete or People Also Ask data. Shorthand forms (3br/2ba, 3/2, 2 full baths) come from common listing wording, not from a source above.

## Round 4 — price amounts

- homes for sale under 300k → max price → maxPrice:300000 → Homes.com slug "under-300k"
- homes for sale under 300000 {city} → max price + geo → maxPrice:300000 → Redfin slug "homes-for-sale-under-300000"
- houses under 500k in {city} → max price + geo → maxPrice:500000 → Redfin "under-500000" city pages
- under $300K → max price → maxPrice:300000 → "$" and capital "K" allowed
- below 250,000 → max price → maxPrice:250000 → comma thousands
- less than 400k → max price → maxPrice:400000 → synonym of "under"
- max 500k / 500k max → max price → maxPrice:500000 → budget cap wording
- up to 600k → max price → maxPrice:600000 → inclusive cap
- 300-400k → range → minPrice:300000, maxPrice:400000 → "k" applies to both ends
- between 300 and 400k → range → minPrice:300000, maxPrice:400000 → buyer forum wording
- $350k to $450k → range → minPrice:350000, maxPrice:450000
- 300k-1m → range → minPrice:300000, maxPrice:1000000 → mixed units
- over 1 million / $1M+ → min price → minPrice:1000000 → luxury intent
- above 750k → min price → minPrice:750000
- $1.2 million → around → minPrice:1080000, maxPrice:1320000 → bare amount = ±10%
- around 400k / about 400k → around → minPrice:360000, maxPrice:440000 → ±10%
- 414,900 → around → minPrice:373000, maxPrice:456000 → exact figure, round to ±10%
- half a million → around → minPrice:450000, maxPrice:550000 → word number
- under a million → max price → maxPrice:1000000 → word number
- 2.5m homes → around → minPrice:2250000, maxPrice:2750000 → "m" = million
- starter home under 200k → max price → maxPrice:200000 → price plus a label word

Sources:
- https://www.homes.com/home-wa/under-300k/
- https://www.homes.com/asheville-nc/houses-for-sale/under-300k
- https://www.redfin.com/city/8903/TX/Houston/homes-for-sale-under-300000
- https://www.redfin.com/blog/cities-where-you-can-buy-a-home-for-under-300k/
- https://www.redfin.com/city/16163/WA/Seattle/homes-for-sale-under-500000
- https://redfin.com/city/30794/TX/Dallas/homes-for-sale-under-500000
- https://www.redfin.com/blog/one-million-dollar-homes-across-us/
- https://zillow.mediaroom.com/2026-06-15-A-record-242-US-cities-now-have-starter-homes-that-cost-1M
- https://serpapi.com/zillow-search-api
- https://www.teamblind.com/search/firstTimeHomeBuyer
- https://www.thecooldown.com/?p=833662
- Note: no Reddit threads, autocomplete or People Also Ask data came back. "half a million", "max 500k", "2.5m" and the ±10% "around" rule are common wording, not taken from a source above.

## Round 5 — down payment / equity

Rule: price = down / pct. Default pct = 20% when the buyer gives no percent. Cash or equity alone does not set a price floor: map to maxPrice only. A full price given with a percent ("10% down on 400k") maps to that price as "around" (±10%).

- how much house can I afford with 50k down → budget from cash → maxPrice:250000 → 50k / 20%
- homes I can afford with 50k down → budget from cash → maxPrice:250000 → same, listing intent
- how much house can I afford with $50,000 down → budget from cash → maxPrice:250000 → Lower.com title wording
- 50k down payment → budget from cash → maxPrice:250000 → bare form
- have 100k cash for down payment → budget from cash → maxPrice:500000 → 100k / 20%
- 100k down → budget from cash → maxPrice:500000
- 20 percent down on 400k house → price given → minPrice:360000, maxPrice:440000 → percent is financing, not a filter
- 20% down on a 400k home → price given → minPrice:360000, maxPrice:440000
- down payment for a 400k house → price given → minPrice:360000, maxPrice:440000 → SoFi title wording
- 10% down on 400k → price given → minPrice:360000, maxPrice:440000
- 10% down with 40k → budget from cash + pct → maxPrice:400000 → 40k / 10%
- 3% down first time home buyer 12k → budget from cash + pct → maxPrice:400000 → 12k / 3%
- 3.5% down FHA with 14k → budget from cash + pct → maxPrice:400000 → 14k / 3.5%
- 5 percent down 25k → budget from cash + pct → maxPrice:500000
- house with 20 percent down → financing only → no price filter → ignore pct without an amount
- low down payment homes → financing only → no price filter
- using home equity to buy another house → equity → no price filter unless amount given
- use 150k equity for down payment → equity amount → maxPrice:750000 → 150k / 20%
- HELOC to buy a second home → equity → no price filter
- how much house can I afford with $25k down → budget from cash → maxPrice:125000 → Rocket example amount
- 80k down 400k house → cash + price → minPrice:360000, maxPrice:440000 → explicit price wins over cash math

Calculator defaults:
- NerdWallet affordability calculator: about 20% down by default; DTI 36%.
- Zillow affordability calculator: DTI 36% default; down payment default not stated in results; Zillow reports median buyer put 20% down in 2024.
- Bankrate: not confirmed.
- Low-down options cited: 3% (conventional first-time buyer, SoFi); 20% avoids PMI.

Sources:
- https://www.lower.com/mortgages/how-much-house-can-i-afford-with-50000-down
- https://www.rocketmortgage.com/learn/how-much-house-afford-50k-salary
- https://www.redfin.com/blog/how-much-house-can-you-afford-with-50k-salary/
- https://sofi.com/learn/content/how-much-down-payment-for-a-400k-house
- https://wealthvieu.com/20-percent-down-on-400k-house/
- https://www.mortgagedaily.com/buying/20-percent-down-payment-myth/
- https://www.opendoor.com/articles/mortgage-payment-on-400k-house
- https://www.pnc.com/insights/personal-finance/borrow/using-equity-to-buy-another-home.html
- https://rocketmortgage.com/learn/use-home-equity-loan-to-buy-another-house
- https://www.bankrate.com/real-estate/buy-house-with-home-equity
- https://www.opendoor.com/articles/can-you-use-a-heloc-to-buy-another-house
- https://www.nerdwallet.com/blog/mortgages/how-much-house-can-i-afford/
- https://zillow.com/mortgage-calculator/house-affordability
- https://www.zillow.com/learn/pros-and-cons-of-20-down-payment
- Note: no autocomplete or People Also Ask data came back; Reddit only indirectly (Mortgage Daily summary). Forms like "100k down", "10% down with 40k", "use 150k equity" are common wording, not taken from a source above.
