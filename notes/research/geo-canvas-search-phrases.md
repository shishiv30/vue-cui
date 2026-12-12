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

## Round 6 — monthly payment / pre-approval / budget

Rule: monthly payment → maxPrice = payment x 153 (rounded to 5k). Pre-approval / budget → maxPrice = amount. "(own)" = phrase written by us, not seen in a source.

- homes with $2500 monthly payment → payment cap → maxPrice:385000 → 2500 x 153
- what house can I afford with 3000 a month → payment cap → maxPrice:460000 → source wording (Foxes, Zillow research)
- $3000 a month mortgage → payment cap → maxPrice:460000
- mortgage under 2k/month (own) → payment cap → maxPrice:305000
- homes under $2000 a month (own) → payment cap → maxPrice:305000
- monthly payment $1500-$2500 (own) → payment range → minPrice:230000, maxPrice:385000 → Zillow filter shape (range)
- pre-approved for 400k → approval cap → maxPrice:400000 → Reddit wording (via The Cool Down)
- approved for 440k but want a lower payment → approval + comfort → maxPrice:400000 → approval is a ceiling, not a target; trim ~10%
- pre-approval 350k (own) → approval cap → maxPrice:350000
- budget 600k → budget cap → maxPrice:600000
- max budget 500k (own) → budget cap → maxPrice:500000
- budget 400-450k (own) → budget range → minPrice:400000, maxPrice:450000
- under 300k budget (own) → budget cap → maxPrice:300000
- homes I can afford (own) → affordability, no amount → no price filter; show affordability prompt
- how much house can I afford on 100k salary → income → maxPrice:350000 → 30% of gross = 2500/mo x ~140 (DTI-limited, own math)
- mortgage payment on a 400k house → price given → minPrice:360000, maxPrice:440000 → price wins
- $400k mortgage → loan amount → maxPrice:500000 → loan / 0.8
- all-in monthly cost under 3500 (own) → payment cap → maxPrice:535000 → Zillow "all-in monthly cost" label
- buyability 450k (own) → Zillow BuyAbility number → maxPrice:450000
- payment including taxes and insurance under 2800 (own) → payment cap (PITI) → maxPrice:430000

Assumptions (payment → price):
- Rate 7.0% 30-year fixed (Freddie Mac PMMS 7.24% late Oct 2026; round down, recheck monthly).
- 20% down; property tax 1.1%/yr; insurance 0.35%/yr; HOA 0; no PMI.
- P&I = ~81% of total monthly payment; taxes+insurance ~19%.
- Total monthly ≈ 0.00653 x price → price ≈ payment x 153.
- Zillow's monthly payment filter is "all-in" (P&I + taxes + insurance + HOA) with live rates, so treat user payments as PITI.
- Pre-approval is a lender ceiling based on gross income; use as maxPrice as-is.

Sources:
- https://zillow.mediaroom.com/2023-04-10-Zillows-new-search-tool-helps-buyers-find-homes-they-can-afford
- https://www.inman.com/2023/04/10/zillow-unveils-affordability-tool-that-prioritizes-buyers-monthly-budget/
- https://www.zillow.com/learn/what-is-buyability/
- https://freddiemac.gcs-web.com/news-releases/news-release-details/mortgage-rates-average-671
- https://www.freddiemac.com/pmms
- https://www.thecooldown.com/green-business/first-time-homebuyer-mortgage-approval-issues/
- https://redfin.com/blog/income-needed-for-a-400k-mortgage
- https://www.foxessellfaster.com/blog/how-much-house-can-you-afford-with-a-3000-monthly-mortgage-payment/
- https://www.zillow.com/research/3k-mortgage-32106/
- https://finance.yahoo.com/personal-finance/mortgages/article/how-much-house-can-i-afford-214549893.html
- Note: no autocomplete / People Also Ask data returned; Reddit seen only via a news summary. December 2026 rate not found; latest is Oct 29, 2026.

## Round 7 — income affordability and loan types

Rule of thumb: sources quote 3x income (Fool, CNBC) up to ~4.5x (Rocket Mortgage: $100k salary buys $300k-$450k). Lender 28/36 rule is the underlying check. Pick 4x as one number.

| phrase | intent | our filter/metric | source |
| --- | --- | --- | --- |
| how much house can I afford making 100k a year | income to max price | maxPrice = income x 4 | Google / bankrate.com, rocketmortgage.com |
| i make 100k a year how much house can i afford | income to max price | maxPrice = income x 4 | fool.com, sofi.com |
| how much house can i afford on a 60k salary | income to max price | maxPrice = income x 4 | Google autocomplete pattern (bankrate, chase) |
| homes i can afford with 80k income | income to max price | maxPrice = income x 4 | (own) |
| house for 2500 a month mortgage | monthly payment to price | maxPrice from payment | (own) |
| fha approved condos | loan type | condo + FHA flag | Google / Realtor (own wording) |
| homes that qualify for fha loan | loan type | FHA flag / price under FHA limit | (own) |
| va loan homes for sale | loan type | VA flag | (own) |
| usda eligible homes for sale | loan type, rural | USDA flag / rural geo | (own) |
| cash only homes | buyer type | fixer / cash-only remark | Redfin keyword search (own) |
| cash buyer fixer upper | buyer type | fixer + low price | (own) |
| first time home buyer homes under 300k | first-time + price | maxPrice 300000 | (own) |
| starter homes | first-time | low price, 2-3 beds | Redfin/Zillow SEO pages |
| loan amount 400k what can i buy | loan amount to price | maxPrice = loan / 0.8 | (own) |
| assumable mortgage homes | loan feature | assumable remark | Zillow keyword (own) |

## Round 8 — fees and taxes

| phrase | intent | our filter/metric | source |
| --- | --- | --- | --- |
| no hoa homes for sale | no HOA fee | hoa = 0 | homes.com /no-hoa, redfin.com amenity/no+hoa |
| homes with no hoa near me | no HOA + geo | hoa = 0 | Google autocomplete pattern |
| low hoa condos | low HOA | hoa <= low threshold | (own) |
| hoa under 200 | HOA cap | maxHoa 200 | (own) |
| hoa less than 300 a month | HOA cap | maxHoa 300 | (own) |
| no mello roos | no CFD tax (CA) | remark / tax flag | homes.com Rocklin listing text |
| no hoa no mello roos | both | hoa = 0 + remark | homes.com listing text |
| no cfd | CA special tax | remark / tax flag | abeelengroup.com (Brea) |
| low property tax areas | tax rate | low tax-rate metric | (own) |
| property tax under 5000 | tax cap | maxTax 5000 | (own) |
| no hoa townhomes | type + no HOA | townhouse + hoa = 0 | (own) |
| no hoa with pool | no HOA + amenity | hoa = 0 + pool | (own) |
| 55+ community low hoa | age + HOA | senior + low HOA | (own) |
| no ccrs | no deed rules | remark | homes.com listing text |
| no special assessment | fee risk | remark | (own) |

## Round 9 — rent money talk

| phrase | intent | our filter/metric | source |
| --- | --- | --- | --- |
| apartments under 1500 for rent | rent cap | rent max 1500 | redfin.com apartments-under-1500-for-rent |
| apartments under 1500 | rent cap | rent max 1500 | rentcafe.com |
| 1000 to 1500 apartments | rent range | rent 1000-1500 | apartments.com /1000-to-1500/ |
| 2 bedroom for 1200 a month | beds + rent | beds 2, rent max 1200 | (own) |
| rent 1800 a month | rent cap | rent max 1800 | (own) |
| utilities included apartments | bills in rent | utilitiesIncluded | redfin listing text (Kilauea) |
| all bills paid apartments | bills in rent (TX wording) | utilitiesIncluded | (own) |
| water sewer trash included | partial utilities | utilitiesIncluded | redfin listing text (Hutchinson) |
| section 8 accepted | voucher | section8 flag | evernest.appfolio.com listings |
| section 8 apartments under 1500 | voucher + rent | section8 + rent max | apartments.com low-income page |
| low income apartments | income-restricted | income-restricted flag | apartments.com /low-income/ |
| room for rent | single room | propertyType room | (own) |
| room for rent under 800 | room + cap | room + rent max 800 | (own) |
| no deposit apartments | move-in cost | remark | (own) |
| month to month rentals | lease term | lease flag | (own) |

## Round 10 — size and lot

| phrase | intent | our filter/metric | source |
| --- | --- | --- | --- |
| half acre lot homes for sale | lot min 0.5 ac | lotMin 21780 sqft | redfin.com amenity/half+acre+lot |
| homes on 1 acre | lot min 1 ac | lotMin 43560 sqft | (own) |
| homes with acreage | large lot | lotMin ~1 ac | landwatch.com |
| 5 acres with house | lot min 5 ac | lotMin 5 ac | landwatch.com pattern |
| big backyard | large yard | lot size high vs sqft | (own) |
| large lot homes | large lot | lot size high | (own) |
| under 2000 sq ft | size cap | sqftMax 2000 | (own) |
| 3000 sq ft homes | size target | sqftMin ~3000 | (own) |
| over 2500 square feet | size min | sqftMin 2500 | (own) |
| small house under 1000 sqft | size cap | sqftMax 1000 | (own) |
| oversized lot | large lot | lot size high | volusia landwatch listing text |
| corner lot | lot position | remark | (own) |
| room for rv parking | lot use | remark / lot size | (own) |
| no neighbors behind | privacy lot | remark | (own) |
| 0.25 acre lot | lot min | lotMin 10890 sqft | (own) |

## Round 11 — age/features

| phrase | intent | our filter/metric | source |
|---|---|---|---|
| homes with a pool in Las Vegas NV | feature | pool | zillow.com/learn/zillow-advanced-search |
| house with garage | feature | garage | zillowgroup.com top 10 search terms 2023 |
| 2 car garage | feature | garage | masterclass.com real-estate-abbreviation-guide (1C/2C) |
| single story homes | feature | singleStory | searchapi.io/docs/zillow-api |
| waterfront homes for sale | feature | waterfront | searchapi.io/docs/zillow-api |
| homes with basement | feature | basement | searchapi.io/docs/zillow-api |
| homes built after 2010 | age | yearBuilt min | serpapi.com/zillow-search-api (year built) |
| new construction homes | age | newConstruction | (own) |
| gated community homes | feature | gated | (own) |
| bsmt finished | feature | basement | masterclass.com abbreviations |
| att garage / det garage | feature | garage | masterclass.com abbreviations |
| ranch style no stairs | feature | singleStory | (own) |

## Round 12 — metric synonyms I

| phrase | intent | our filter/metric | source |
|---|---|---|---|
| median home price in X | metric | homeValue | redfin/zillow market pages |
| home values in X | metric | homeValue | (own) |
| median household income X | metric | income | (own) |
| unemployment rate / jobless rate | metric | unemployment | (own) |
| average rent in X | metric | rent | (own) |
| cost of living X | metric | homeValue+rent | rocketmortgage.com deciding-where-to-live |
| population of X | metric | population | (own) |
| fastest growing cities | metric | growth | privatecommunities.com fastest-growing 2024 |
| median age X | metric | age | (own) |
| poverty rate X | metric | poverty | (own) |
| college educated area | metric | education | (own) |
| homeownership rate | metric | ownership | (own) |

## Round 13 — metric synonyms II

| phrase | intent | our filter/metric | source |
|---|---|---|---|
| booming job market | metric | unemployment (low) / growth | aol.com best places young adults (Austin) |
| best suburbs for young professionals | metric | age (25-34) + income | niche.com methodology; movoto.com Denver guide |
| best suburbs for retirees | metric | age (65+) | thisoldhouse.com best-suburbs-for-retirees |
| best cities for every stage of life | metric | age | kiplinger.com |
| top-rated schools | metric | schools | yahoo 10 best suburbs |
| great schools low crime | metric | schools | kiplinger.com criteria |
| affluent / wealthy neighborhoods | metric | income (high) | (own) |
| booming suburb | metric | growth | (own) |
| job opportunities near X | metric | unemployment | yahoo 10 best suburbs |
| retirement community | metric | age (65+) | (own) |
| young area nightlife | metric | age (low) | aol.com best suburbs (Evanston) |
| good school district | metric | schools | (own) |

## Round 14 — intent/lifestyle

| phrase | intent | our filter/metric | source |
|---|---|---|---|
| fixer upper | condition | keyword fixer | redfin.com/blog/buying-a-fixer-upper |
| move-in ready | condition | keyword | redfin.com/blog move-in-ready vs fixer-upper |
| mother-in-law suite | feature | inLaw | redfin.com/blog/what-is-a-mother-in-law-suite |
| in law suite homes | feature | inLaw | homes.com/downey-ca/in-law-suite |
| granny pod / ADU | feature | adu | redfin.com/blog granny pods |
| investment property cash flow | investor | rent/price ratio | homelight.com ADU income |
| starter home | budget | price (low) | (own) |
| retire somewhere quiet | lifestyle | age (65+) | (own) |
| pet friendly | lifestyle | (no filter, ignore) | (own) |
| luxury homes | budget | price (high) | (own) |
| walkable neighborhood | lifestyle | (no data) | (own) |
| airbnb friendly | investor | (no data) | (own) |

## Round 15 — SEO long-tail

| phrase | intent | our filter/metric | source |
|---|---|---|---|
| homes for sale in X under 300k | listing | price max | homes.com/<city>/under-300k |
| new houses for sale in Houston under $150,000 | listing | newConstruction + price | fitsmallbusiness.com real-estate-keywords-seo |
| 3 bedroom homes for sale in Riverside CA under $600K | listing | beds + price | help.sierrainteractive.com long-tail |
| 3 bedroom homes with pools in Mesa AZ under $700K | listing | beds + pool + price | help.sierrainteractive.com |
| places to buy a home under $300K | listing | price max | redfin.com/blog cities under 300k |
| best neighborhoods in X for families | area | schools + age | kiplinger.com |
| best suburbs of Denver for young professionals | area | age + income | movoto.com guide |
| best places to live in North Dakota | area | composite | rockethomes.com |
| cheap houses in X | listing | price (low) | (own) |
| condos for sale near downtown X | listing | type condo | (own) |
| homes with land in X | listing | lot size | (own) |
| X homes under 200k | listing | price max | (own) |

## Round 16 — SEO question form

| phrase | intent | our filter/metric | source |
|---|---|---|---|
| is Houston a good place to live | area | composite | zillow.com/learn/is-houston-a-good-place-to-live |
| is Chicago a good place to live | area | composite | redfin.com/blog/is-chicago-a-good-place-to-live |
| is Rochester NY a good place to live | area | composite | redfin.com/blog |
| where should i live | area | composite | zillow.com/learn/where-should-i-live |
| what neighborhood is the best fit for me | area | composite | smartasset.com |
| how to choose a neighborhood | area | composite | zillow.com/learn/how-to-choose-a-neighborhood |
| how much is a house in X | metric | homeValue | (own, PAA pattern) |
| what is the median home price in X | metric | homeValue | (own) |
| X vs Y cost of living | compare | homeValue+rent | (own) |
| is X safe | area | (no crime data) | (own) |
| are home prices dropping in X | metric | growth | (own) |
| can i afford a house in X on 60k | budget | income vs homeValue | (own) |

## Round 17 — typos and slang

| phrase | intent | our filter/metric | source |
|---|---|---|---|
| sfh | type | singleFamily | masterclass.com; caflatfee.com MLS acronyms |
| 3br2ba / 2br2ba | beds+baths | beds, baths | (own, common shorthand) |
| 3bd 2ba | beds+baths | beds, baths | (own) |
| bsmt | feature | basement | masterclass.com |
| 2c garage | feature | garage | masterclass.com |
| AC / central air | feature | (no filter) | masterclass.com |
| REO / bank owned | condition | foreclosure | nbcnews.com post-recession terms |
| adu | feature | adu | redfin.com/blog ADU |
| condoo | type | condo | (own) |
| townhose / town home / th | type | townhouse | (own) |
| bedrom / bedroon | beds | beds | (own) |
| single fam / sf home | type | singleFamily | (own; note "sfh" may mean sq ft heated, superbrokers.ca) |

## Round 18 — negatives/noise

| phrase | intent | our filter/metric | source |
|---|---|---|---|
| price is not an issue | noise | ignore price | (own) |
| i sold my house | noise | ignore | (own) |
| not a condo | negative | exclude condo | (own) |
| no basement | negative | basement=false | (own) |
| no hoa | negative | hoa=0 | (own) |
| no fixer uppers | negative | exclude fixer | (own) |
| not in a flood zone | negative | (no data) | (own) |
| no stairs | negative->feature | singleStory | (own) |
| don't need a pool | negative | pool=false | (own) |
| we have 2 kids and a dog | noise | ignore / schools hint | (own) |
| just browsing | noise | ignore | (own) |
| no new construction | negative | exclude new | (own) |
