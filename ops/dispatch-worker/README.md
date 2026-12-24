# Status dispatch Worker

GitHub's `schedule` trigger is best-effort: it runs hours late and drops runs under load, which in December 2026 left the Status workflow with one or two runs a day instead of the 26 scheduled then. This Cloudflare Worker replaces it. Its cron trigger (in [wrangler.jsonc](wrangler.jsonc), UTC) calls the workflow's `workflow_dispatch` endpoint every half hour, day and night, because the resorts span time zones from Europe to western Canada. It has no URL; the cron is the only way it runs. A failed call is retried twice (5 s, then 20 s later) unless GitHub rejected it outright, for example a bad or expired token.

## First deploy

1. Create a fine-grained token at https://github.com/settings/personal-access-tokens/new: resource owner `nikolabebic95`, **Only select repositories** → `skiable`, permission **Actions: Read and write**, and the longest expiration you're comfortable with. Nothing else.
2. From this folder: `npm ci`, then `npx wrangler login` (opens the browser for your Cloudflare account).
3. `npx wrangler secret put GITHUB_TOKEN` and paste the token. If the Worker doesn't exist yet, Wrangler offers to create it.
4. `npm run deploy`.

## Checking on it

- Cloudflare dashboard → Workers & Pages → `skiable-status-dispatch` → Settings → Trigger events shows the cron; the Logs tab shows each invocation and its `Dispatched …` or error line.
- `npm run logs` streams invocations live.
- Dispatched runs appear in [Actions → Status](https://github.com/nikolabebic95/skiable/actions/workflows/status.yml) with the event `workflow_dispatch`.

## When the token expires

Invocations fail with `Dispatch rejected, HTTP 401` and the map stops refreshing. Regenerate the token on GitHub (same settings), then run `npx wrangler secret put GITHUB_TOKEN` again. No redeploy is needed.

## Changing the times

Edit `crons` in [wrangler.jsonc](wrangler.jsonc) and run `npm run deploy`. Cloudflare cron triggers are in UTC.

## Testing locally

`npm run dev` starts the Worker with scheduled testing enabled; `curl "http://localhost:8787/__scheduled?cron=17+4+*+*+*"` runs the cron once. Put `GITHUB_TOKEN=…` in a `.dev.vars` file (gitignored) first. With a real token this dispatches a real run.
