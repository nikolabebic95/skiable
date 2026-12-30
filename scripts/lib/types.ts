// Shared contracts between resort plugins, the data scripts and the app.

export type ItemKind = 'run' | 'lift';
export type ItemStatus = 'open' | 'closed' | 'unknown';

/** How a region marks run difficulty; OpenSkiData sets one on every run from where it is. */
export const RUN_CONVENTIONS = ['europe', 'north_america', 'japan'] as const;
export type RunConvention = (typeof RUN_CONVENTIONS)[number];

/** One run or lift as reported by a resort's status source, before matching. */
export interface SourceItem {
  kind: ItemKind;
  /** Name exactly as the source shows it (used in the UI and for matching). */
  source_name: string;
  /** Stable id or number from the source if it has one (e.g. piste number "13b"). */
  source_id?: string;
  status: ItemStatus;
  /** Raw status text/code from the source, kept for debugging. */
  raw_status?: string;
  /** Sub-area / sector heading from the source, if any (helps disambiguate names). */
  sector?: string;
  /** Why this status, when it isn't live (e.g. "by season dates, …"); shown in the app. */
  basis?: string;
  /** Today's operating hours of this item, when the source publishes them per item. */
  hours?: Hours;
  /** The optional status source (StatusSourceConfig.key) this item comes from. When that source fails, the item keeps its
   *  last good status; without this it would disappear. */
  source_key?: string;
}

/** Operating hours in the resort's local time, "HH:MM" (24 h). */
export interface Hours {
  opens: string;
  closes: string;
  /** Last ride up, "HH:MM", when published separately from the closing time. */
  last_ascent?: string;
  note?: string;
}

/** Hours that apply on a range of dates (inclusive, YYYY-MM-DD; open-ended when absent), optionally only to a sector
 *  or to one item. */
export interface HoursPeriod extends Hours {
  from?: string;
  to?: string;
  /** Matches SourceItem.sector; absent means the whole resort. */
  sector?: string;
  /** Matches one item's source_name (or source_id): these hours are that item's own, not resort-wide. */
  item?: string;
}

/** Hand-maintained resort-wide hours in resort.yaml, for resorts whose status source doesn't publish them. */
export interface HoursConfig {
  source: { name: string; url: string };
  periods: HoursPeriod[];
}

/** A status source declared in resort.yaml. */
export interface StatusSourceConfig {
  /** Key used by the adapter and for fixture file names. */
  key: string;
  name: string;
  url: string;
  /** Optional request customisation (POST, headers). */
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  /** For "load more" lists: `{page}` in url/body is replaced by from, from+1, ... while each response contains
   *  more_marker, up to max_pages requests. The pages are joined into one raw response. */
  paginate?: { from: number; more_marker: string; max_pages: number };
  /** The host's robots.txt Crawl-delay: requests to this host are spaced at least this far apart, across resorts. */
  crawl_delay_seconds?: number;
  /** Stop downloading at this text, for a large page whose data comes first; the response ends just before it. */
  stop_at?: string;
  /** The data is on a page that `url` links to, for a site that makes a new page every day: the first link there whose
   *  address starts with this is fetched next, and only that page is the response. */
  follow_link?: string;
  /** Supplementary source (e.g. an operating-hours page): when it fails, the adapter doesn't get it, and the
   *  items it supplied last time (SourceItem.source_key) keep that status. */
  optional?: boolean;
  /** For a response shared by several resorts: just this resort's part of it, to save as its fixture. */
  fixture_url?: string;
  /** The page the app links to as the source, when `url` is data that people can't read. */
  page_url?: string;
}

/** Raw responses keyed by StatusSourceConfig.key. */
export type RawResponses = Record<string, string>;

export interface StatusAdapter {
  /** When the source itself last changed, if it says so: ISO 8601, in the resort's local time when it has no offset. Only
   *  used to report a source that seems frozen; it doesn't change the status's age. `lastModified` has the responses'
   *  Last-Modified headers by source key; often that's only when the page was cached, so check before using it. */
  sourceChangedAt?(raw: RawResponses, config: ResortConfig, lastModified?: Record<string, string>): string | undefined;
  /** The part of the resort `sourceChangedAt` says nothing about, e.g. "the Swiss side". */
  undatedPart?: string;
  /** Pure function: raw responses -> normalized items. Must not do I/O. Calls `failed` for an optional source whose
   *  response it can't read, instead of throwing, so that it counts as one that didn't answer. A run always gives
   *  `today`, the date at the resort (YYYY-MM-DD); most adapters don't need it. */
  parse(raw: RawResponses, config: ResortConfig, failed?: (sourceKey: string, why: string) => void, today?: string): SourceItem[];
  /** Resort-wide operating hours the source publishes (pure, like parse); fetch-status picks today's. */
  hours?(raw: RawResponses, config: ResortConfig, today?: string): HoursPeriod[];
  /** When the source says it was last updated (pure, like parse). The status is as old as that, however recently it was
   *  fetched, so a source that is stuck shows its real age in the app. */
  updatedAt?(raw: RawResponses, config: ResortConfig): Date;
}

export interface ResortConfig {
  id: string;
  name: string;
  /** Villages, areas and other names people may search for that aren't in `name`. */
  search_names?: string[];
  country: string;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  /** Initial map view when the resort is selected. */
  center: [number, number];
  zoom: number;
  /** OpenStreetMap source ids of the OpenSkiData ski areas, e.g. "way/319914086", or "skimap.org/510" for one that has none. */
  ski_areas: string[];
  /** [west, south, east, north]: for a ski area that several resorts share, the part that is this resort's. A run or lift
   *  belongs to the resort whose part has its middle, so the parts must not overlap. */
  ski_area_part?: [number, number, number, number];
  /** Empty for a resort without a source we can read; without a schedule.yaml it's then shown without status. */
  status_sources: StatusSourceConfig[];
  /** Fetch at most this often (for sources that cost many requests); in between, the last good status is republished. */
  min_interval_minutes?: number;
  /** 'live' for a website that is still useful once the resort has closed: it keeps the day's status, or shows tomorrow's
   *  plan. Without it, the resort keeps its status from before closing time until it opens the next morning. */
  evening?: 'live';
  /** Overrides the run colour convention OpenSkiData gives each run, for a resort that marks its runs differently from its region. */
  run_convention?: RunConvention;
  matching_last_verified: string;
  website?: string;
  /** IANA timezone the resort's hours are in, e.g. "Europe/Vienna". */
  timezone: string;
  /** Resort-wide hours when the status source doesn't publish them. */
  hours?: HoursConfig;
}

/** Hand overrides in matching.yaml. Keys are "<kind>:<source_id or source_name>". */
export interface MatchingOverrides {
  /** Map a source item to one or more OSM ids ("way/123", "relation/9"). */
  match?: Record<string, string[]>;
  /** Source items that intentionally have no map feature (with a reason). */
  ignore?: Record<string, string>;
}

/** Item in the published status file. */
export interface StatusEntry {
  kind: ItemKind;
  source_name: string;
  source_id?: string;
  status: ItemStatus;
  sector?: string;
  basis?: string;
  hours?: Hours;
  source_key?: string;
  /** OSM ids this item was joined to (empty when unmatched). */
  osm_ids: string[];
  match: 'override' | 'ref' | 'name' | 'fuzzy' | 'ignored' | 'none';
}

export interface ResortStatus {
  resort: string;
  ok: boolean;
  fetched_at: string;
  source: { name: string; url: string }[];
  error?: string;
  /** Set when the latest fetch failed and this is the last good status, republished, or has a part from it (then
   *  `fetched_at` is that part's); `error` says why. */
  failed_at?: string;
  /** When fetching started to fail, for a resort without a good status. */
  failing_since?: string;
  /** Set when this is the status from before the resort closed for the day: since when it's published instead of the
   *  website's, and until when (the next morning's opening). `fetched_at` is still when it was fetched. */
  kept?: { since: string; until: string };
  /** The resort publishes no live status we can read, so it's on the map without one; nothing is wrong. */
  no_source?: true;
  /** When the source itself last changed, as far as it says. */
  source_updated_at?: string;
  /** The resort's min_interval_minutes, so the app doesn't call a deliberately slower refresh stale. */
  refresh_minutes?: number;
  /** The resort's IANA timezone; hours are local times there. */
  timezone?: string;
  /** Resort-wide hours for the day of fetched_at (one per sector when they differ). */
  hours?: (Hours & { sector?: string })[];
  /** Where `hours` came from: the status source, resort.yaml, or derived from the items' own hours (earliest–latest). */
  hours_basis?: 'source' | 'config' | 'derived';
  counts: {
    runs: { total: number; matched: number; open: number; closed: number };
    lifts: { total: number; matched: number; open: number; closed: number };
  };
  items: StatusEntry[];
  /** OSM id -> index into items, for quick lookup in the app. */
  by_osm: Record<string, number>;
}

/** One resort in the published status/index.json: how the latest run went for it. */
export interface StatusSummary {
  resort: string;
  ok: boolean;
  fetched_at: string;
  error?: string;
  /** Why someone should look at this resort, and since when. */
  attention?: string;
  attention_since?: string;
  /** Why a frozen source would go unnoticed here. */
  undated?: string;
  /** The resort is on the map without live status (see ResortStatus.no_source). */
  no_source?: true;
  counts: ResortStatus['counts'];
}

export interface StatusIndex {
  generated_at: string;
  resorts: StatusSummary[];
}

export interface ResortIndexEntry {
  id: string;
  name: string;
  search_names?: string[];
  country: string;
  bbox: [number, number, number, number];
  center: [number, number];
  zoom: number;
  run_convention?: RunConvention;
  website?: string;
  extracted_at?: string;
}

/** A run's elevation profile from OpenSkiData: heights `h` (m) every `r` metres along its line, first to last point. */
export interface RunProfile {
  r: number;
  h: number[];
}

/** data/<id>/profiles.json: run feature id (as in runs.geojson) -> its elevation profile. */
export type ProfilesFile = Record<string, RunProfile>;
