# Skiable — instructions for Copilot

Skiable is a PWA ski map with live open/closed status per run and lift. Each resort lives in `resorts/<id>/`; see the README for the architecture.

## Slope capture issues

Issues labelled `slope-capture` carry screenshots of a resort's official slope list (and, for resorts whose lifts are scheduled too, its lift list). The resort's runs come from the hand-transcribed `resorts/<id>/schedule.yaml` (format and rules in `scripts/lib/schedule.ts` and the comment at the top of the file). Update only that file.

**"Today's open/closed slopes"**: add or replace the `captures` entry for that date. Use the date from the issue, or the day the issue was opened in Europe/Rome if none is given. List every item from `items` in either `open` or `closed`: runs by number, lifts as `L<number>`, and items that have a `ref` by that ref. An item is open when the screenshot shows it as open, and closed in every other state. Keep older captures.

**"Season dates"**: update each item's `season: YYYY-MM-DD..YYYY-MM-DD`. Remove `season` for runs that show no dates. Update the "as listed by … on <date>" line in the header comment.

Match screenshot rows to `items` by number, and check the name too. If a number in the screenshot is missing from `items`, or a name disagrees, don't guess: add the item only if it is clearly a new run, and say so in the PR description. If the screenshots look incomplete or unreadable, say which rows you couldn't read instead of inventing states.

Before opening the PR, run `npm ci`, then `npx vitest run scripts/lib/schedule.test.ts` and `npm run status -- <id> --fixtures --match-report`. In the PR description, list the runs that are open, and anything you were unsure about.
