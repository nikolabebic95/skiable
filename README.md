# Skiable

A ski map for your phone that shows **which runs and lifts are open right now**. It's an installable web app (PWA) for Android and iPhone: an OpenSkiMap-style piste map with your live GPS position and live open/closed status for each run and lift. It needs a connection: the base map loads live, worldwide.

Every folder in [resorts/](resorts/) is a resort on the map. Its `resort.yaml` says where the status comes from, what the source covers and what it leaves out.

## What you see

- **All resorts on one map**: zoomed out, every resort is a dot; tap one to go there. Zoomed in (from zoom 9), the runs and lifts of every resort on screen are there, each with its own live status. They load as you get to them and stay loaded until you close the app. The resort button at the top shows the resort in view (or "All resorts" when zoomed out) and its list just takes you there; the status pill and banners describe the resort in view, and when there is none the pill asks you to zoom in or pan to one. On launch the app opens where you left off, or at the resort you're standing in.
- **Runs** coloured by difficulty in the colours of the region (Europe blue/red/black, North America green/blue/black with ◆◆ on double black runs, Japan green/red/black); the legend follows the resorts on screen, **lifts** in dark red, your position as a blue dot with an accuracy circle and (where the phone provides it) a heading cone.
- **Open** runs and lifts are the bold, coloured lines with a white halo. **Closed** ones fade into the background as thin, faint dashed lines, so your eye goes to what you can actually ski. **Unknown** (the resort didn't report it, or status is unavailable) is a thinner plain light-grey line, so nothing is ever shown as open by mistake. The full legend is in the menu.
- **Freshness**, always visible: "Status updated 6 min ago" (green), amber when older than 30 minutes or offline, red after 12 hours. However old it is, the last known status stays on the map — the label tells you its age and you decide. If a resort's website stops answering, the map keeps that resort's last good status and the label keeps ageing; only a resort that has never had a good status (and isn't one of those shown without status on purpose, which say "No live status here") shows "Status unavailable" with grey runs and a banner explaining them. In the evening and at night, most resorts show their status from before the lifts closed, so that you can plan the next day; the label then says "Before closing, 5 h 12 min ago" without a colour. Banners are kept for a map that's wrong or missing (status unavailable, map data or resort list failed to load, a link that didn't work), never for status that's merely old.
- **Tap** a run or lift for its name, resort, status, what the resort calls it, and when the status was updated. Where the resort publishes operating hours it also shows today's hours ("Hours today: 08:30–16:00 · last ascent 15:45", marked *resort-wide* when they aren't that lift's own) and the chip says "Open until 16:00", "Open · closes in 25 min" or "Opens 08:30" (after closing time it stays "Open today · until 16:00", so you can still see what ran today).
- **How steep a run really is**: a run's sheet shows its length, descent, average and maximum slope, and an elevation profile coloured by steepness (OpenSkiMap's grading, in the resort's colours: in Europe blue under 25 %, red under 40 %, black under 100 %, orange beyond). Drag along the profile and a dot follows on the map. Elevations come from OpenSkiData and are loaded only when you tap a run.
- **Operating hours**: under the freshness line the status pill shows "Lifts close 16:15 · 1 h 10" for the resort in view ("Lifts open 08:30" before opening, "Lifts 08:30–16:15" after closing). Runs and lifts on the map never change with the time of day: they're drawn as reported, before, during and after operating hours. Hours are only used on the day they were fetched (in the resort's timezone), and resorts without published hours just don't show any of this.
- **Links to a place**: `?resort=hintertux` opens the map at that resort (its folder name in [resorts/](resorts/)), and `?at=47.087,11.667,14` at that latitude, longitude and zoom; with both, `at` wins. For example https://nikolabebic95.github.io/skiable/?resort=hintertux. The browser's address always follows the map as an `at` link, so you can copy it at any moment, and reloading opens the same view; a `?resort=` link turns into one as soon as it opens. Moving the map adds nothing to the browser history, so Back leaves the app. ☰ → **Share this view** makes the same link, for the installed app, which has no address bar, and opens the phone's share sheet or copies it. A link wins over where you left off and the resort you're standing in, and isn't remembered as where you left off. If it doesn't work, the app opens as usual and a banner says so.
- **Battery-friendly**: no polling and no wake lock. Status is fetched when the app opens or comes back to the foreground, only if what you have is older than 15 minutes, plus the big refresh button. GPS runs only while the app is visible.
- Big text and big buttons (≥ 48 px, most 72 px) for gloves and bright sun.

## Install on your phone

The app lives at **https://nikolabebic95.github.io/skiable/** once GitHub Pages is enabled (see [Deploying](#deploying)).

**Android (Chrome)**

1. Open the link in Chrome.
2. Tap **Install app** in the menu (☰), or Chrome's ⋮ menu → **Install app** / **Add to Home screen**.
3. Open Skiable from the home screen and allow location when asked.

**iPhone (Safari)**

1. Open the link in **Safari** (other iOS browsers can't install web apps on older iOS versions).
2. Tap the **Share** button → **Add to Home Screen** → **Add**. The app explains this once on first visit, and again via ☰ → **Install app**.
3. Open Skiable from the home screen and allow location when asked.

**No signal on the mountain**: the installed app still opens and shows the last status it got, clearly labelled with its age, but the map itself (base map, runs and lifts) needs a connection.

## Run it locally

Requires Node.js 22+.

```sh
npm ci
npm start
```

`npm start` is the one command that does everything: it downloads [OpenSkiData](https://openskimap.org) once (≈ 1 GB, cached in `.cache/`, re-used while the OpenSkiData build is unchanged; git worktrees use the main checkout's copy), extracts each resort's runs and lifts, fetches live status for every resort (one request per source, except Alta Badia's paged list) and starts the dev server on http://localhost:5173/ (also on your LAN, so you can open it on your phone; geolocation needs HTTPS on a phone, so for GPS on a real device use the deployed site).

| Command | What it does |
|---|---|
| `npm start -- --refresh` | Re-extract runs and lifts even if extracts exist |
| `npm start -- --fixtures` | Use the saved fixtures in `resorts/<id>/fixtures/` instead of calling the resorts' websites |
| `npm start -- schmitten` | Only one (or a few) resorts |
| `npm run status -- --match-report` | Re-fetch status and rewrite the match reports |
| `npm test` | Unit tests (adapters against fixtures, matching, status freshness) |
| `npm run e2e` | Playwright on a Pixel 7 (Chromium) and an iPhone 14 (WebKit) viewport, plus links on a desktop screen — needs `npm start` data, internet access (for the base map) and `npx playwright install chromium webkit` once |
| `npm run typecheck` | TypeScript |

Extracted map data and status are generated into `app/public/{data,status}/` and are **never committed**; each status run also writes its raw responses, normalized items and match report to `.runs/<timestamp>/` for debugging.

## How it works

```
OpenSkiData (weekly) ──► runs/lifts GeoJSON per resort ─┐
resort websites (30 min) ─► adapter ─► matcher ─────────┴──► GitHub Pages ──► app (MapLibre)
                                                              status/<id>.json     ▲
OpenFreeMap (base map) + Mapterhorn (terrain), live ───────────────────────────────┘
```

- **Status adapters** (`resorts/<id>/adapter.ts`) are pure functions: raw response → `[{kind: run|lift, source_name, source_id?, status: open|closed|unknown}]`. They're tested against saved fixtures.
- **Matching** joins each reported item to OpenStreetMap features: hand overrides first (`resorts/<id>/matching.yaml`), then piste number, then exact name, then a conservative fuzzy name match. Unmatched items stay "unknown" on the map, never "open".
- **Published status** `status/<id>.json` has `fetched_at`, the source, per-item status joined to OSM ids, and matched/unmatched counts.
- **Operating hours** are supplementary and never block the status. An item's own hours come from the adapter (`hours` on an item); resort-wide hours come, in order, from the adapter's optional `hours(raw, config)` (dated periods, optionally per `sector` or per `item`), then the hand-maintained `hours:` block in `resort.yaml`, then are derived from the items' own hours (earliest opening to latest closing). Only the periods covering the day of `fetched_at` in the resort's `timezone` are published, with `hours_basis` saying which of the three it was. A status source marked `optional: true` (e.g. Kitzsteinhorn's and Gerlitzen's opening-hours pages) only logs a warning when it fails, unless runs or lifts come from it: those keep their last good status, and the resort's age is then that status's age.
- **Evenings**: many websites show everything closed once the day is over, which is no help for planning. So after closing time a resort keeps its last status from before the lifts started to close, and its website isn't asked again until the resort opens the next morning: at the opening time the app shows for it, or at 08:00 if it publishes none. All of this is in the resort's `timezone`. "Before the lifts started to close" is an hour before most lifts close, and closing time is when the last one does, but no later than 17:00, so night skiing isn't shown; without hours they are 15:00 and 17:00. Something that closed earlier in the day because of wind stays closed. Until closing time the live status is published, and the one to keep waits next to it as `status/<id>.day.json`. A website that is still useful at night, because it keeps the day's status or already shows the plan for tomorrow, needs `evening: live` in `resort.yaml`, which turns this off. To tell, compare the resort's line in the Status run logs at noon, 20:00 and 05:00 local time over two or three days: if the numbers of open runs and lifts don't drop, set it. When in doubt leave it out.

### Match reports and the debug view

Every run writes a match report per resort: matched / unmatched counts, which method matched each item, source items with no map feature, map features with no status, and — compared to the previous week — **regressions** (items that matched before but don't now) and **stale overrides** (hand matches pointing at OSM features that are gone). The weekly workflow also lists features removed, added or renamed in OpenStreetMap since last week.

- In the app: ☰ → **Debug: status and matching**. It starts with the status health: the resorts that need attention, why and since when, and those whose website doesn't say when it was updated, where frozen data would go unnoticed.
- In the repo: `app/public/data/<id>/match-report.md` after `npm start` or `npm run status -- --match-report`.
- In GitHub: the job summary of each **Weekly extract** run, plus its artifact.

## Add a resort

1. **Find its ski area in OpenSkiData**: search for it on [openskimap.org](https://openskimap.org), open the ski area and note its OpenStreetMap id (e.g. `relation/14346576`). OpenSkiData's own ids change daily, so always use the OSM id. If it only links to Skimap.org, use that id, e.g. `skimap.org/510` (see Breckenridge).
2. **Find a status source**: the resort's "open lifts & slopes" page, or the JSON behind its interactive map (many Alpine resorts use Intermaps: `https://winter.intermaps.com/<resort>/data?lang=en`). Skimore's resorts use the keys `official` and `hours` and `skimoreAdapter()` from [resorts/_shared/skimore.ts](resorts/_shared/skimore.ts) (see Skimore Oslo), and Branäsgruppen's the key `official` and `branasgruppenAdapter()` from [resorts/_shared/branasgruppen.ts](resorts/_shared/branasgruppen.ts) (see Branäs). Switzerland Tourism's snow reports date what a Swiss resort reports and sometimes have its lifts one by one: [resorts/_shared/myswitzerland.ts](resorts/_shared/myswitzerland.ts) (see Nara). Check the site's terms and keep it to one request per run. If the list is paged, set `paginate` on the source and `min_interval_minutes` on the resort so the many requests don't happen on every run (see Alta Badia). If robots.txt sets a `Crawl-delay`, put it on the source as `crawl_delay_seconds`; requests to that host are then spaced out, even across resorts (see the Serbian resorts). If the page is large and its data comes first, `stop_at` ends the download at a given text (see Corviglia). If the site makes a new page every day, `follow_link` fetches the one that `url` links to (see Iwappara). If `url` isn't a page for people, `page_url` is what the app links to as the source. A run fetches from up to 8 websites at once, but never sends one website two requests at the same time. Requests that fail briefly are tried again (`scripts/lib/http.ts`). If the source says when it was last updated, return that from the adapter's `sourceChangedAt`, so that a frozen source shows up in the debug view and the job summary. If that leaves out part of the resort, name the part in `undatedPart`. Check that the time moves every day while the resort is running: Pitztal's "Modified at" only moves with some edits, so it isn't used.
3. **Create `resorts/<id>/resort.yaml`** (copy an existing one): `id`, `name`, `country`, `timezone` (IANA, e.g. `Europe/Vienna`), `bbox` `[west, south, east, north]`, `center`, `zoom`, `ski_areas`, `status_sources` and `matching_last_verified`. Run colours follow the difficulty convention OpenSkiData gives each run; set `run_convention` (`europe` / `north_america` / `japan`) only if that is wrong for the resort. If the status source doesn't publish operating hours but the resort's website does, add an `hours:` block with its `source` (`name`, `url`) and `periods`, each with `opens`, `closes` (`"HH:MM"`), and optionally `from`/`to` (`"YYYY-MM-DD"`, open-ended when absent), `last_ascent`, `sector` and `note` (see Sölden). Re-check the dates each season. In the evening the resort keeps its daytime status by itself; add `evening: live` only if the website stays useful at night (see "Evenings" above).
4. **Save a fixture**: `npx tsx scripts/capture-fixtures.ts <id>` writes `resorts/<id>/fixtures/<key>.<ext>`.
5. **Write the adapter** `resorts/<id>/adapter.ts` (`export default { parse(raw, config) { … } } satisfies StatusAdapter`, see Kitzbühel for JSON or Schmitten/Kopaonik for HTML parsing with cheerio) and an `adapter.test.ts` against the fixture. `parse` and `hours` also get today's date at the resort, for sources that only make sense with it. For an Intermaps feed, give the source the key `intermaps`; the adapter is then just `export default intermapsAdapter();` from [resorts/_shared/intermaps.ts](resorts/_shared/intermaps.ts), with options for feeds that number, name or split their items differently (see Hintertux and Kronplatz). A Vail Resorts site works the same way with the key `official` and `vailResortsAdapter()` from [resorts/_shared/vail-resorts.ts](resorts/_shared/vail-resorts.ts) (see Okemo, and Vail for options), and so does a MtnPowder feed with the key `mtnpowder` and `mtnPowderAdapter()` from [resorts/_shared/mtnpowder.ts](resorts/_shared/mtnpowder.ts) (see Steamboat, and Palisades for a resort with several mountains), a Boyne resort's mountain report with the key `boyne` and `boyneAdapter()` from [resorts/_shared/boyne.ts](resorts/_shared/boyne.ts) (see Big Sky, and Snoqualmie for hours per area), and an Infosnow map with the key `infosnow` and `infosnowAdapter()` from [resorts/_shared/infosnow.ts](resorts/_shared/infosnow.ts) (see Corviglia, and Corvatsch-Diavolezza for a resort with two maps). The Jungfrau region's feed covers several resorts; `jungfrauAdapter()` from [resorts/_shared/jungfrau.ts](resorts/_shared/jungfrau.ts) takes the areas that belong to one (see Schilthorn). A SkiStar destination has one source per area, and `skistarAdapter()` from [resorts/_shared/skistar.ts](resorts/_shared/skistar.ts) takes their names (see Vemdalen). An Aramón snow report uses the key `aramon` and `aramonAdapter()` from [resorts/_shared/aramon.ts](resorts/_shared/aramon.ts) (see Cerler). A Catalan resort on [pirineu365.cat](https://pirineu365.cat) uses the key `pirineu365` and `pirineu365Adapter()` from [resorts/_shared/pirineu365.ts](resorts/_shared/pirineu365.ts) (see Espot, and Alp 2500 for a report combined with another source). The Grandvalira Resorts sites in Andorra use the key `official` and `grandvaliraResortsAdapter()` from [resorts/_shared/grandvalira-resorts.ts](resorts/_shared/grandvalira-resorts.ts) (see Grandvalira). For a Ski amadé area, `parseSkiAmade()` from [resorts/_shared/skiamade.ts](resorts/_shared/skiamade.ts) reads its lift and slope lists (see Schladming-Dachstein). A Sun Valley Company site uses the key `official` and `sunValleyCompanyAdapter()` from [resorts/_shared/sun-valley-company.ts](resorts/_shared/sun-valley-company.ts) (see Snowbasin), and a Powdr site the key `official` and `powdrAdapter()` from [resorts/_shared/powdr.ts](resorts/_shared/powdr.ts) (see Copper Mountain). A Resorts of the Canadian Rockies site uses the keys `official`, `hours` and, where the site keeps its run list up to date, `runs`, and `rcrAdapter()` from [resorts/_shared/rcr.ts](resorts/_shared/rcr.ts) (see Kimberley, and Fernie for a resort without a run list). Montgenèvre's snow page covers its whole ski area, and `montgenevreAdapter()` from [resorts/_shared/montgenevre.ts](resorts/_shared/montgenevre.ts) takes the sectors that belong to the resort (see Via Lattea). A French resort's Lumiplan bulletin (`https://bulletinv3.lumiplan.pro/bulletin.php?station=<slug>&lang=fr&isSoir=false`) uses the key `lumiplan` and `lumiplanAdapter()` from [resorts/_shared/lumiplan.ts](resorts/_shared/lumiplan.ts) (see Isola 2000, and Chamonix for a bulletin that covers more than the resort). A Lumiplay interactive map (`https://lumiplay.link/interactive-map/<slug>/fr`) uses the keys `lumiplay` and `lumiplay_names` and `lumiplayAdapter()` from [resorts/_shared/lumiplay.ts](resorts/_shared/lumiplay.ts) (see Espace Diamant). The state-run resorts in Georgia use the key `mta` and `mtaAdapter()` from [resorts/_shared/mta.ts](resorts/_shared/mta.ts) (see Gudauri, and Hatsvali for one of two areas that share an entry). A Mowi map (`https://info.mowi.space/realTimeInfo/<id>/en`) uses the key `mowi` and `mowiAdapter()` from [resorts/_shared/mowi.ts](resorts/_shared/mowi.ts) (see Leysin). A Finnish resort whose slope map comes from panoraama.com uses `panoraamaAdapter()` from [resorts/_shared/panoraama.ts](resorts/_shared/panoraama.ts), which takes the names of its files and variables and the rows to leave out (see Himos, and Pyhä-Luosto for a resort with two maps). A Norwegian resort on [fnugg.no](https://fnugg.no) uses the key `fnugg` and `fnuggAdapter(<Fnugg id>)` from [resorts/_shared/fnugg.ts](resorts/_shared/fnugg.ts) (see Kvitfjell, whose `resort.yaml` can be copied): all of them share one request, so `url` must be the same everywhere, and `page_url` links the credit to the resort's page there. Its names don't always match OpenStreetMap's, so check the automatic links against the piste map too. If a resort runs while Fnugg says it's closed, `doubtClosed` shows that as unknown (see Sogndal). If runs or lifts come from a source marked `optional: true`, give them its key as `source_key`, so that they keep their last good status when it fails. Riksgränsen and Björkliden (Lapland Resorts) use the key `laplandresorts` and `laplandResortsAdapter(<first day of the season>)` from [resorts/_shared/laplandresorts.ts](resorts/_shared/laplandresorts.ts); the feed keeps last season's report, so update that day each season. A Japanese resort on Yukiyama (its site loads `web-api.yukiyama.biz`) uses `yukiyamaAdapter()` from [resorts/_shared/yukiyama.ts](resorts/_shared/yukiyama.ts) (see Sahoro, and Hakuba Valley for one with several areas). A Prince Snow Resorts course page (`https://www.princehotels.co.jp/ski/<slug>/winter/coursemap/`) uses the key `official` and `princeAdapter()` from [resorts/_shared/prince.ts](resorts/_shared/prince.ts) (see Shizukuishi, and Naeba & Kagura for a resort with two pages). The condition pages of Takasu Snow Park, Dynaland, Washigatake and White Pia use a key per page and `takasuAdapter()` from [resorts/_shared/takasu.ts](resorts/_shared/takasu.ts), which takes the name of each area and how its page is dated (see Takasu). Infosnow's report, a script with lists of lifts and pistes instead of a map (`https://www.infosnow.ch/~apgmontagne/?type=ajax&tab=web-wi-js&lang=de&id=<station>&saison=1`), uses the same key and `infosnowReportAdapter()` from [resorts/_shared/infosnow-report.ts](resorts/_shared/infosnow-report.ts) (see Elm, and Avers for a station whose list of pistes has other symbols too). Mythenregion's page covers three resorts, and `mythenregionAdapter()` from [resorts/_shared/mythenregion.ts](resorts/_shared/mythenregion.ts) takes the lifts and pistes that belong to one (see Ibergeregg). There is nothing to register: a folder with a `resort.yaml` is a resort, so adding one touches no file outside its folder. Note anything unusual about the source as comments in `resort.yaml`.
6. **Extract and match**: `npm start -- <id>`, then read `app/public/data/<id>/match-report.md`. For anything unmatched, find the OSM feature with `npm run find -- <id> <text> [run|lift]` and add it to `resorts/<id>/matching.yaml` (`match:` to map an item to one or more OSM ids, `ignore:` with a reason for items that aren't on the map). Re-run `npm run status -- <id> --match-report` until the report is clean.
7. **No fetchable source?** Set `status_sources: []` with an adapter that returns nothing (`export default { parse: () => [] } satisfies StatusAdapter`): the resort is on the map with grey runs and lifts, says it has no live status, and isn't reported as a problem (see Shymbulak). Or transcribe the official list by hand into `resorts/<id>/schedule.yaml` (no resort needs this at the moment; `scripts/lib/schedule.ts` has the format): each item gets its number, name, kind and `season: YYYY-MM-DD..YYYY-MM-DD`. To record what was actually open on a day, add a `captures` entry with that `date` and the `open`/`closed` numbers. On that day (in the schedule's `timezone`) the capture wins; on other days an item is open inside its season and closed outside it. Live items from the adapter always win over scheduled ones with the same name, and the popup says which basis each status came from. A resort with no live source at all sets `status_sources: []` with an adapter that returns nothing, and lists its lifts in the schedule too (`kind: lift`, captured as `L<no>`). Where the official list repeats a number or has none, give the row a `ref` and capture it by that; `match_by_number: true` matches numbered items to the map's piste refs before their names. Before transcribing a Dolomiti Superski valley, use Open Data Hub, which has all of them live (see Cortina and `resorts/_shared/opendatahub-dss.ts`).
8. After merging, run the **Weekly extract** workflow once by hand so the new resort's map is published.

## Working with agents

Most changes are built by AI agents, each in its own chat and git worktree, and land on `main` one PR at a time. To run that from a new machine or chat, tell the agent: "You're the orchestrator, read `factory/ORCHESTRATOR.md`". Developer agents follow [factory/DEVELOPER.md](factory/DEVELOPER.md).

## Deploying

Every pull request is type-checked, unit-tested and built by [.github/workflows/test.yml](.github/workflows/test.yml). The browser tests need map data, so they only run locally.

Everything is hosted together on GitHub Pages with `actions/deploy-pages` (artifact deploy, nothing generated is committed):

- [.github/workflows/status.yml](.github/workflows/status.yml) — every half hour at :17 and :47, all day (the resorts span time zones from Europe to western Canada), on every push to `main`, and on demand. The half-hourly runs are dispatched by a Cloudflare Worker cron ([ops/dispatch-worker](ops/dispatch-worker/README.md)), because GitHub's own `schedule` trigger runs hours late and drops most runs. Restores the latest extracts from the Actions cache (it never downloads the worldwide dump), fetches status, builds and deploys. Raw responses, normalized status and match reports of every run are kept as a `status-run-*` artifact for 14 days, and a status table is in the job summary, with a list of the resorts that need attention: last good status over 3 hours old, or a source that hasn't updated in 2 days. The app's debug view shows the same list.
- [.github/workflows/weekly-extract.yml](.github/workflows/weekly-extract.yml) — Mondays 02:00 UTC and on demand. Downloads OpenSkiData, extracts runs and lifts, regenerates the automatic matching and compares it with what's deployed, saves the extracts to the Actions cache for the status job, and deploys. Extracts and match reports are kept as a `weekly-extract-*` artifact for 90 days.

Both share one concurrency group, so deploys never overlap. Actions are pinned to commit SHAs.

**One-time setup**

1. Make the repository public (Pages on a private repository needs a paid plan).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. **Actions → Weekly extract → Run workflow** once. The status workflow fails with a clear message until this first extract exists.

The site is then at https://nikolabebic95.github.io/skiable/. GitHub Pages serves HTTP range requests, which the map tiles use. The soft limit of 10 Pages builds per hour doesn't apply to custom Actions workflows.

## Verification

Automated (`npm run e2e`, Playwright on Pixel 7 / Chromium and iPhone 14 / WebKit): the map, a simulated GPS position, closed runs and lifts and the freshness label render; tapping a lift shows its status; follow mode centres on you; refresh re-fetches and nothing polls in the background; stale and unavailable states are flagged, and an old or failed status keeps the last known one on the map; text and buttons are large enough; the manifest, icons and service worker are installable (plus Chrome's own installability check); and the map zooms out and pans anywhere in the world with a base map there, loading only the resorts in view, with a tappable dot per resort when zoomed out. Links to a place are also checked on a desktop screen: they open there directly, with another resort saved, with location allowed and offline, and a broken one says so; the address follows the map, survives a reload and many quick moves, and Back leaves the app.

Only verifiable on a real phone:

- **Installing** from Chrome's prompt and Safari's Add to Home Screen, and the app opening full-screen from the icon.
- **Compass heading**: the heading cone needs a real magnetometer; on iPhone it also needs a tap to grant motion access.
- **GPS accuracy** and behaviour on the mountain (the tests use a simulated position).
- **Readability in sun and with gloves**, and battery use over a ski day.
- Real Safari: Playwright's WebKit is close to Safari but isn't Safari.

## Why this base map

OpenSkiMap.org draws its ski data from OpenSkiData over its own map style and tile server, which aren't offered for third-party apps (the style isn't published). OpenSkiData itself is openly licensed and may be downloaded automatically (at most daily), so Skiable uses the data, and for the base map the same two public services OpenSkiMap's terrain style is built on:

- **[OpenFreeMap](https://openfreemap.org)** with its Liberty style: OpenStreetMap vector tiles for the whole world in full detail (forest, rock, glaciers, water, roads, buildings and place names). Free, no API key, no request limits.
- **[Mapterhorn](https://mapterhorn.com) terrain** (up to z12) for hillshade and contour lines (drawn in the browser with `maplibre-contour`), from its public tile endpoint.

Both load live, straight from those services, so the map looks the same everywhere you pan and there's nothing to host or rebuild. The flip side is that the map needs a connection, and depends on those two services being up.

## Credits and licences

- Ski runs, lifts and ski areas: **[OpenSkiData / OpenSkiMap.org](https://openskimap.org)**, © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), Skimap.org, Who's On First.
- Base map: **[OpenFreeMap](https://openfreemap.org)** (Liberty style), © [OpenMapTiles](https://openmaptiles.org), © OpenStreetMap contributors (ODbL).
- Terrain: **© [Mapterhorn](https://mapterhorn.com)** and its upstream elevation sources.
- Live status belongs to each resort and its data provider (see the table above); Skiable fetches each source once per run with a descriptive User-Agent and links back to it. Most Norwegian resorts' status is from **[fnugg.no](https://fnugg.no)**.
- Map rendering: [MapLibre GL JS](https://maplibre.org) (BSD-3-Clause).

The attribution is always shown in the map's ⓘ control. Skiable's own code is under the [MIT licence](LICENSE).

Status data is best-effort: always check the resort's own signs and information.
