# Skiable

A ski map for your phone that shows **which runs and lifts are open right now**. It's an installable web app (PWA) for Android and iPhone: an OpenSkiMap-style piste map with your live GPS position and live open/closed status for each run and lift. It needs a connection: the base map loads live, worldwide.

Resorts in v1:

| Resort | Status source |
|---|---|
| Schmittenhöhe (Zell am See) | [schmitten.at open slopes & facilities](https://www.schmitten.at/en/Winter-on-the-mountain/Skiing/Open-slopes-facilities) |
| Kitzsteinhorn & Maiskogel (Kaprun) | [Intermaps](https://winter.intermaps.com/kitzsteinhorn/data?lang=en) |
| KitzSki (Kitzbühel, incl. Kitzbüheler Horn and Pass Thurn) | The JSON behind kitzski.at's [lift status](https://www.kitzski.at/en/current-info/kitz-lift-status.html) page |
| Hintertux Glacier (glacier only; Rastkogel/Eggalm/Penken are not included) | [Intermaps](https://winter.intermaps.com/hintertuxer_gletscher/data?lang=en) |
| Stubai Glacier | [Intermaps](https://winter.intermaps.com/stubaier_gletscher/data?lang=en) |
| Pitztal Glacier & Rifflsee | pitztaler-gletscher.at [status](https://www.pitztaler-gletscher.at/en/status) |
| Kaunertal Glacier | kaunertaler-gletscher.at [lift status](https://www.kaunertaler-gletscher.at/en/kaunertal-glacier/nowbox.html) |
| Sölden (incl. Rettenbach & Tiefenbach glaciers) | [Intermaps](https://winter.intermaps.com/soelden/data?lang=en) |
| Nassfeld (incl. the Italian Pramollo side) | nassfeld.at [lifts](https://www.nassfeld.at/en/Winter-World/Sun-Ski-World/Skigebiet-Nassfeld/Anlagen) and [slopes](https://www.nassfeld.at/en/Winter-World/Sun-Ski-World/Skigebiet-Nassfeld/Pisten) |
| Bad Kleinkirchheim & St. Oswald | [Intermaps](https://winter.intermaps.com/bad_kleinkirchheim/data?lang=en) |
| Turracher Höhe | [Intermaps](https://winter.intermaps.com/turracher_hoehe/data?lang=en) |
| Gerlitzen Alpe | [Intermaps](https://winter.intermaps.com/gerlitzen/data?lang=en) |
| Mölltaler Gletscher | moelltaler-gletscher.at [open lifts & slopes](https://www.moelltaler-gletscher.at/en/gletscher/open-lifts-slopes) |
| Skicircus Saalbach Hinterglemm Leogang Fieberbrunn | [Intermaps](https://winter.intermaps.com/saalbach_hinterglemm_leogang_fieberbrunn/data?lang=en) |
| Kopaonik | [Skijališta Srbije](https://www.skijalistasrbije.rs/sr/prohodnost-staza-i-rad-zicara-kopaonik) |
| Zlatibor (Tornik) | [Skijališta Srbije](https://www.skijalistasrbije.rs/sr/prohodnost-staza-i-rad-zicara-tornik) |
| Stara Planina | [Skijališta Srbije](https://www.skijalistasrbije.rs/sr/prohodnost-staza-i-rad-zicara-stara-planina) |
| Jahorina | [OC Jahorina ski info](https://www.oc-jahorina.com/ski-info/) |
| Kolašin 1600 + Kolašin 1450 | [Skijališta Crne Gore ski info](https://skijalista.me/ski-info); Kolašin 1450's [lift-status feed](https://admin.kolasin1450.com/wp-json/ski_data/liftovi) (lifts only, so its runs show closed while all its lifts are) |
| Val Gardena & Alpe di Siusi (Dolomiti Superski, Sella Ronda) | valgardena.it [open slopes](https://www.valgardena.it/en/winter-holidays-dolomites/slopes-ski-lifts/open-slopes/) and [open lifts](https://www.valgardena.it/en/winter-holidays-dolomites/slopes-ski-lifts/open-lifts/) |
| Alta Badia (Sella Ronda) | [altabadia.org](https://www.altabadia.org/en/open-lifts-snow-report-dolomites), every "load more" page, so it's checked at most every 30 min instead of 10 |
| Arabba & Marmolada (Sella Ronda) | Lifts only, from the valgardena.it [open lifts](https://www.valgardena.it/en/winter-holidays-dolomites/slopes-ski-lifts/open-lifts/) page, which lists every Sella Ronda valley. Runs come from a hand-transcribed [schedule](resorts/arabba/schedule.yaml) of the Dolomiti Superski slope list (whose site is Cloudflare-blocked): open within each run's season dates, overridden for a single day by a hand capture of the live list |
| Val di Fassa & Carezza (Sella Ronda) | fassa.com area pages: [Belvedere](https://www.fassa.com/en/ski-lifts-slopes/ski-areas/belvedere-col-rodella), [Buffaure](https://www.fassa.com/en/ski-lifts-slopes/ski-areas/buffaure-ciampac), [Catinaccio](https://www.fassa.com/en/ski-lifts-slopes/ski-areas/catinaccio), [Carezza](https://www.fassa.com/en/ski-lifts-slopes/ski-areas/carezza) |
| Livigno (Mottolino, Carosello 3000, Sitas) | Lifts from livigno.eu [Infolive impianti](https://www.livigno.eu/impianti-di-risalita) (the Italian page; the English one lists only a few lifts). No source publishes slope status, so each run takes it from the lifts that serve it, per Skipass Livigno's [lift and slope table](https://www.skipasslivigno.com/en/lifts-and-slopes/): open when any of them is open |
| Kronplatz / Plan de Corones (with Terenten, Riepen, Antermoia, Gsieser Tal) | [Intermaps](https://winter.intermaps.com/kronplatz/data?lang=en) |
| Cortina d'Ampezzo | No fetchable source: Cortina's own pages only embed the Cloudflare-blocked Dolomiti Superski widget. Runs and lifts come from a hand-transcribed [schedule](resorts/cortina/schedule.yaml) of the Dolomiti Superski lists, like Arabba's runs |
| SkiWelt Wilder Kaiser - Brixental | [Intermaps](https://winter.intermaps.com/skiwelt/data?lang=en); it also lists KitzSki without status, which is dropped by checking [KitzSki's feed](https://winter.intermaps.com/kitzski/data?lang=en). Kelchsau isn't on the map |
| Obertauern | [Intermaps](https://winter.intermaps.com/obertauern/data?lang=en) |
| Whistler Blackcomb | whistlerblackcomb.com [terrain and lift status](https://www.whistlerblackcomb.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx). Before opening time, lifts scheduled to run that day count as open |

The Dolomiti Superski site itself is behind bot protection, so the Dolomites resorts read each valley's own page instead.

## What you see

- **All resorts on one map**: zoomed out, every resort is a dot; tap one to go there. Zoomed in (from zoom 9), the runs and lifts of every resort on screen are there, each with its own live status. They load as you get to them and stay loaded until you close the app. The resort button at the top shows the resort in view (or "All resorts" when zoomed out) and its list just takes you there; the status pill and banners describe the resort in view, and when there is none the pill asks you to zoom in or pan to one. On launch the app opens where you left off, or at the resort you're standing in.
- **Runs** coloured by difficulty in the colours of the region (Europe blue/red/black, North America green/blue/black with ◆◆ on double black runs, Japan green/red/black); the legend follows the resorts on screen, **lifts** in dark red, your position as a blue dot with an accuracy circle and (where the phone provides it) a heading cone.
- **Open** runs and lifts are the bold, coloured lines with a white halo. **Closed** ones fade into the background as thin, faint dashed lines, so your eye goes to what you can actually ski. **Unknown** (the resort didn't report it, or status is unavailable) is a thinner plain light-grey line, so nothing is ever shown as open by mistake. The full legend is in the menu.
- **Freshness**, always visible: "Status updated 6 min ago" (green), amber when older than 30 minutes or offline, red after 12 hours. However old it is, the last known status stays on the map — the label tells you its age and you decide. If a resort's website stops answering, the map keeps that resort's last good status and the label keeps ageing; only a resort that has never had a good status shows "Status unavailable" with grey runs and a banner explaining them. Banners are kept for a map that's wrong or missing (status unavailable, map data or resort list failed to load), never for status that's merely old.
- **Tap** a run or lift for its name, resort, status, what the resort calls it, and when the status was updated. Where the resort publishes operating hours it also shows today's hours ("Hours today: 08:30–16:00 · last ascent 15:45", marked *resort-wide* when they aren't that lift's own) and the chip says "Open until 16:00", "Open · closes in 25 min" or "Opens 08:30" (after closing time it stays "Open today · until 16:00", so you can still see what ran today).
- **How steep a run really is**: a run's sheet shows its length, descent, average and maximum slope, and an elevation profile coloured by steepness (OpenSkiMap's grading, in the resort's colours: in Europe blue under 25 %, red under 40 %, black under 100 %, orange beyond). Drag along the profile and a dot follows on the map. Elevations come from OpenSkiData and are loaded only when you tap a run.- **Operating hours**: under the freshness line the status pill shows "Lifts close 16:15 · 1 h 10" for the resort in view ("Lifts open 08:30" before opening, "Lifts 08:30–16:15" after closing). Runs and lifts on the map never change with the time of day: they're drawn as reported, before, during and after operating hours. Hours are only used on the day they were fetched (in the resort's timezone), and resorts without published hours just don't show any of this.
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

`npm start` is the one command that does everything: it downloads [OpenSkiData](https://openskimap.org) once (≈ 1 GB, cached in `.cache/`, re-used while the OpenSkiData build is unchanged), extracts each resort's runs and lifts, fetches live status for all 29 resorts (one request per source, except Alta Badia's paged list) and starts the dev server on http://localhost:5173/ (also on your LAN, so you can open it on your phone; geolocation needs HTTPS on a phone, so for GPS on a real device use the deployed site).

| Command | What it does |
|---|---|
| `npm start -- --refresh` | Re-extract runs and lifts even if extracts exist |
| `npm start -- --fixtures` | Use the saved fixtures in `resorts/<id>/fixtures/` instead of calling the resorts' websites |
| `npm start -- schmitten` | Only one (or a few) resorts |
| `npm run status -- --match-report` | Re-fetch status and rewrite the match reports |
| `npm test` | Unit tests (adapters against fixtures, matching, status freshness) |
| `npm run e2e` | Playwright on a Pixel 7 (Chromium) and an iPhone 14 (WebKit) viewport — needs `npm start` data, internet access (for the base map) and `npx playwright install chromium webkit` once |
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
- **Operating hours** are supplementary and never block the status. An item's own hours come from the adapter (`hours` on an item); resort-wide hours come, in order, from the adapter's optional `hours(raw, config)` (dated periods, optionally per `sector` or per `item`), then the hand-maintained `hours:` block in `resort.yaml`, then are derived from the items' own hours (earliest opening to latest closing). Only the periods covering the day of `fetched_at` in the resort's `timezone` are published, with `hours_basis` saying which of the three it was. A status source marked `optional: true` (e.g. Kitzsteinhorn's and Gerlitzen's opening-hours pages) only logs a warning when it fails.

### Match reports and the debug view

Every run writes a match report per resort: matched / unmatched counts, which method matched each item, source items with no map feature, map features with no status, and — compared to the previous week — **regressions** (items that matched before but don't now) and **stale overrides** (hand matches pointing at OSM features that are gone). The weekly workflow also lists features removed, added or renamed in OpenStreetMap since last week.

- In the app: ☰ → **Debug: matching report**.
- In the repo: `app/public/data/<id>/match-report.md` after `npm start` or `npm run status -- --match-report`.
- In GitHub: the job summary of each **Weekly extract** run, plus its artifact.

## Add a resort

1. **Find its ski area in OpenSkiData**: search for it on [openskimap.org](https://openskimap.org), open the ski area and note its OpenStreetMap id (e.g. `relation/14346576`). OpenSkiData's own ids change daily, so always use the OSM id.
2. **Find a status source**: the resort's "open lifts & slopes" page, or the JSON behind its interactive map (many Alpine resorts use Intermaps: `https://winter.intermaps.com/<resort>/data?lang=en`). Check the site's terms and keep it to one request per run. If the list is paged, set `paginate` on the source and `min_interval_minutes` on the resort so the many requests don't happen on every run (see Alta Badia). If robots.txt sets a `Crawl-delay`, put it on the source as `crawl_delay_seconds`; requests to that host are then spaced out, even across resorts (see the Serbian resorts).
3. **Create `resorts/<id>/resort.yaml`** (copy an existing one): `id`, `name`, `country`, `timezone` (IANA, e.g. `Europe/Vienna`), `bbox` `[west, south, east, north]`, `center`, `zoom`, `ski_areas`, `status_sources` and `matching_last_verified`. Run colours follow the difficulty convention OpenSkiData gives each run; set `run_convention` (`europe` / `north_america` / `japan`) only if that is wrong for the resort. If the status source doesn't publish operating hours but the resort's website does, add an `hours:` block with its `source` (`name`, `url`) and `periods`, each with `opens`, `closes` (`"HH:MM"`), and optionally `from`/`to` (`"YYYY-MM-DD"`, open-ended when absent), `last_ascent`, `sector` and `note` (see Sölden). Re-check the dates each season.
4. **Save a fixture**: `npx tsx scripts/capture-fixtures.ts <id>` writes `resorts/<id>/fixtures/<key>.<ext>`.
5. **Write the adapter** `resorts/<id>/adapter.ts` (`export default { parse(raw, config) { … } } satisfies StatusAdapter`, see the Intermaps ones for JSON or Schmitten/Kopaonik for HTML parsing with cheerio) and an `adapter.test.ts` against the fixture. Register it in [resorts/registry.ts](resorts/registry.ts).
6. **Extract and match**: `npm start -- <id>`, then read `app/public/data/<id>/match-report.md`. For anything unmatched, find the OSM feature with `npm run find -- <id> <text> [run|lift]` and add it to `resorts/<id>/matching.yaml` (`match:` to map an item to one or more OSM ids, `ignore:` with a reason for items that aren't on the map). Re-run `npm run status -- <id> --match-report` until the report is clean.
7. **No fetchable source?** Transcribe the official list by hand into `resorts/<id>/schedule.yaml` (see Arabba): each item gets its number, name, kind and `season: YYYY-MM-DD..YYYY-MM-DD`. To record what was actually open on a day, add a `captures` entry with that `date` and the `open`/`closed` numbers. On that day (in the schedule's `timezone`) the capture wins; on other days an item is open inside its season and closed outside it. Live items from the adapter always win over scheduled ones with the same name, and the popup says which basis each status came from. A resort with no live source at all (see Cortina) sets `status_sources: []` with an adapter that returns nothing, and lists its lifts in the schedule too (`kind: lift`, captured as `L<no>`). Where the official list repeats a number or has none, give the row a `ref` and capture it by that; `match_by_number: true` matches numbered items to the map's piste refs before their names. To update it from a phone, open a **Slope capture** issue with the screenshots and assign it to Copilot. Its coding agent follows [.github/copilot-instructions.md](.github/copilot-instructions.md) and opens a PR; once you merge it, the status job republishes the map.
8. After merging, run the **Weekly extract** workflow once by hand so the new resort's map is published.

## Deploying

Everything is hosted together on GitHub Pages with `actions/deploy-pages` (artifact deploy, nothing generated is committed):

- [.github/workflows/status.yml](.github/workflows/status.yml) — every half hour at :17 and :47, all day (the resorts span time zones from Europe to western Canada), on every push to `main`, and on demand. The half-hourly runs are dispatched by a Cloudflare Worker cron ([ops/dispatch-worker](ops/dispatch-worker/README.md)), because GitHub's own `schedule` trigger runs hours late and drops most runs. Restores the latest extracts from the Actions cache (it never downloads the worldwide dump), fetches status, builds and deploys. Raw responses, normalized status and match reports of every run are kept as a `status-run-*` artifact for 14 days, and a status table is in the job summary. the latest extracts from the Actions cache (it never downloads the worldwide dump), fetches status, builds and deploys. Raw responses, normalized status and match reports of every run are kept as a `status-run-*` artifact for 14 days, and a status table is in the job summary.
- [.github/workflows/weekly-extract.yml](.github/workflows/weekly-extract.yml) — Mondays 02:00 UTC and on demand. Downloads OpenSkiData, extracts runs and lifts, regenerates the automatic matching and compares it with what's deployed, saves the extracts to the Actions cache for the status job, and deploys. Extracts and match reports are kept as a `weekly-extract-*` artifact for 90 days.

Both share one concurrency group, so deploys never overlap. Actions are pinned to commit SHAs.

**One-time setup**

1. Make the repository public (Pages on a private repository needs a paid plan).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. **Actions → Weekly extract → Run workflow** once. The status workflow fails with a clear message until this first extract exists.

The site is then at https://nikolabebic95.github.io/skiable/. GitHub Pages serves HTTP range requests, which the map tiles use. The soft limit of 10 Pages builds per hour doesn't apply to custom Actions workflows.

## Verification

Automated (`npm run e2e`, Playwright on Pixel 7 / Chromium and iPhone 14 / WebKit): the map, a simulated GPS position, closed runs and lifts and the freshness label render; tapping a lift shows its status; follow mode centres on you; refresh re-fetches and nothing polls in the background; stale and unavailable states are flagged, and an old or failed status keeps the last known one on the map; text and buttons are large enough; the manifest, icons and service worker are installable (plus Chrome's own installability check); and the map zooms out and pans anywhere in the world with a base map there, loading only the resorts in view, with a tappable dot per resort when zoomed out.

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
- Live status belongs to each resort and its data provider (see the table above); Skiable fetches each source once per run with a descriptive User-Agent and links back to it.
- Map rendering: [MapLibre GL JS](https://maplibre.org) (BSD-3-Clause).

The attribution is always shown in the map's ⓘ control. Skiable's own code is under the [MIT licence](LICENSE).

Status data is best-effort: always check the resort's own signs and information.
