// Writes one overview of all match reports to app/public/data/match-overview.{html,json}. Makes no requests to resorts.
// Usage: npm run match-overview                          from the local extracts, status and match reports
//        npm run match-overview -- --published           from the overview on the deployed site
//        npm run match-overview -- --previous <file>     compare with an older match-overview.json
// With .factory/match-tiers.yaml in the main checkout, the page is ordered by tier too. That file is private: only the
// local page has the tiers, never match-overview.json or anything the workflow publishes.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { isMain } from './lib/cli.ts';
import { politeFetch } from './lib/http.ts';
import type { MatchReport } from './lib/match.ts';
import { checkTiers, overviewHtml, overviewOf, ranked, TIERS, withChanges, type Overview, type OverviewInput, type TiersFile } from './lib/overview.ts';
import { loadOverrides, MAIN_CHECKOUT, PUBLIC_DIR, ROOT } from './lib/resorts.ts';
import type { ResortIndexEntry, ResortStatus } from './lib/types.ts';

const SITE = 'https://nikolabebic95.github.io/skiable/';
const TIERS_FILE = join(MAIN_CHECKOUT ?? ROOT, '.factory', 'match-tiers.yaml');

const readJson = <T>(file: string): T | undefined => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : undefined);

async function fromSite(root: string): Promise<Overview> {
  const res = await politeFetch({ url: `${root}data/match-overview.json` });
  if (res.status >= 400) throw new Error(`${root}data/match-overview.json: HTTP ${res.status}`);
  return JSON.parse(res.body) as Overview;
}

function readInput(resort: ResortIndexEntry): OverviewInput {
  const dir = join(PUBLIC_DIR, 'data', resort.id);
  const features = (['run', 'lift'] as const).flatMap((kind) =>
    (readJson<{ features: { properties: any; geometry: any }[] }>(join(dir, `${kind}s.geojson`))?.features ?? []).map(({ properties: p, geometry }) => ({
      kind, osm: p.osm, name: p.name, ref: p.ref, in_resort: p.in_resort, uses: p.uses, geometry,
    })),
  );
  return {
    resort,
    features,
    overrides: loadOverrides(resort.id),
    status: readJson<ResortStatus>(join(PUBLIC_DIR, 'status', `${resort.id}.json`)),
    report: readJson<MatchReport>(join(dir, 'match-report.json')),
  };
}

async function previousOverview(file: string | undefined): Promise<Overview | undefined> {
  if (file) return JSON.parse(readFileSync(file, 'utf8')) as Overview;
  const deployed = process.env.SKIABLE_PREVIOUS_URL;
  if (!deployed) return undefined;
  try {
    return await fromSite(`${deployed.replace(/\/$/, '')}/`);
  } catch (e) {
    console.warn(`No previous overview to compare with: ${(e as Error).message}`);
    return undefined;
  }
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const published = args.includes('--published');
  const jsonFile = join(PUBLIC_DIR, 'data', 'match-overview.json');
  const htmlFile = join(PUBLIC_DIR, 'data', 'match-overview.html');
  let overview: Overview;
  if (published) {
    overview = await fromSite(SITE);
  } else {
    const index = readJson<{ resorts: ResortIndexEntry[] }>(join(PUBLIC_DIR, 'data', 'resorts.json'));
    if (!index) throw new Error('No map extracts here; use --published, or run "npm run extract" first');
    const previous = await previousOverview(args.includes('--previous') ? args[args.indexOf('--previous') + 1] : undefined);
    const resorts = withChanges(index.resorts.map((r) => overviewOf(readInput(r))), previous);
    // When the matching was done, not when this page was made from it.
    const generated_at = resorts.map((r) => r.reported_at ?? '').sort().at(-1) || new Date().toISOString();
    overview = { generated_at, previous_at: previous?.generated_at, resorts };
    writeFileSync(jsonFile, JSON.stringify(overview));
  }
  const tiers = existsSync(TIERS_FILE) ? checkTiers((parseYaml(readFileSync(TIERS_FILE, 'utf8')) as TiersFile | null) ?? {}) : undefined;
  for (const id of TIERS.flatMap((t) => tiers?.[t] ?? [])) {
    if (!overview.resorts.some((r) => r.id === id)) console.warn(`${TIERS_FILE}: no resort "${id}" in this report`);
  }
  writeFileSync(htmlFile, overviewHtml(overview, published ? SITE : '../', tiers));
  console.log(`First to look at: ${ranked(overview, tiers).slice(0, 5).map(({ r }) => r.name).join(', ')}`);
  console.log(`${tiers ? `With the tiers from ${TIERS_FILE}` : 'Without tiers'}: ${pathToFileURL(htmlFile).href}`);
}
