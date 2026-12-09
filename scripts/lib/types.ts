// Shared contracts between resort plugins, the data scripts and the app.

export type ItemKind = 'run' | 'lift';
export type ItemStatus = 'open' | 'closed' | 'unknown';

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
}

/** Raw responses keyed by StatusSourceConfig.key. */
export type RawResponses = Record<string, string>;

export interface StatusAdapter {
  /** Pure function: raw responses -> normalized items. Must not do I/O. */
  parse(raw: RawResponses, config: ResortConfig): SourceItem[];
}

export interface ResortConfig {
  id: string;
  name: string;
  country: string;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  /** Initial map view when the resort is selected. */
  center: [number, number];
  zoom: number;
  /** OpenStreetMap source ids of the OpenSkiData ski areas, e.g. "way/319914086". */
  ski_areas: string[];
  status_sources: StatusSourceConfig[];
  /** Fetch at most this often (for sources that cost many requests); in between, the last good status is republished. */
  min_interval_minutes?: number;
  /** Run colour convention for the map. */
  run_convention: 'europe' | 'north_america' | 'japan';
  matching_last_verified: string;
  website?: string;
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
  /** Set when the latest fetch failed and this is the last good status, republished; `error` says why. */
  failed_at?: string;
  /** The resort's min_interval_minutes, so the app doesn't call a deliberately slower refresh stale. */
  refresh_minutes?: number;
  counts: {
    runs: { total: number; matched: number; open: number; closed: number };
    lifts: { total: number; matched: number; open: number; closed: number };
  };
  items: StatusEntry[];
  /** OSM id -> index into items, for quick lookup in the app. */
  by_osm: Record<string, number>;
}

export interface ResortIndexEntry {
  id: string;
  name: string;
  country: string;
  bbox: [number, number, number, number];
  center: [number, number];
  zoom: number;
  run_convention: ResortConfig['run_convention'];
  website?: string;
  extracted_at?: string;
}
