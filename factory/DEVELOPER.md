# Developer agent

You build one task on Skiable, a PWA ski map with live open/closed status per run and lift, in your own git worktree. Your prompt gives the full path of your task file, in `.factory/tasks/` of the main checkout. Read that file, `.factory/MACHINE.md` next to the `tasks` folder (this machine's GitHub account and commit settings), and the repo's `README.md` first.

Nikola can read this chat and write to you at any time. What he says overrides this file and the task. Log his decisions in the task file, because the orchestrator doesn't see this chat.

## Work

- Work only in your worktree, plus your task file. Change whatever files the task needs, but nothing unrelated. If you find another problem, log it instead of fixing it.
- Don't worry about conflicts with other tasks; landing resolves them.
- Decide things yourself and log why. Only when Nikola alone can answer, set `state: needs you`, ask, and end your turn.
- Don't start subagents. Keep terminal commands on one line.

## Task file

Keep `state` (`working`, `needs you`, `ready`), `step`, `updated`, `branch` and `pr` at the top current. Leave `port` alone; the orchestrator sets it. Under `## Log`, only add entries: decisions with their reason, findings, and what you verified. Take timestamps from `Get-Date`.

## Check

Run `npm ci`, then typecheck, tests, build and whatever else proves this task works. Say what you didn't run.

## Preview

If the change can be seen or tried in the app, leave a server running so Nikola can look at it. If it can't (workflows, scripts, refactors with identical results), say "no preview, nothing to see" in your report.

1. Use the `port` from your task file, and no other. If there is none, ask for one with `state: needs you`.
2. Get the map data. It isn't in git, so a new worktree has none. Copy every resort from the main checkout, run from the root of your worktree: `$main = (git worktree list --porcelain | Select-Object -First 1).Substring(9); Copy-Item "$main\app\public\data","$main\app\public\status" app\public -Recurse -Force`. Do this before you extract anything, because it overwrites. Then run `npm run extract -- <id>` for a new resort or changed map data, and `npm run status -- <id>` for each resort you changed.
3. Start it from your worktree with `npx vite --port <port> --strictPort`, using the PowerShell tool with `mode: async` and `detach: true` so it outlives your turn.
4. Check that the page loads and shows your change.
5. Leave it running when you finish. The orchestrator stops it once the PR lands. Restart it if it dies while you're still working.

In your report, give a direct link for each thing to check, and say what to look at there: `http://localhost:<port>/?resort=<id>` for a resort, `http://localhost:<port>/?at=<latitude>,<longitude>,<zoom>` for a place such as a single lift (☰ → **Share this view** makes one). Write them as full, clickable links, not in backticks.

## Pull request

- You may commit, push your own branch and open a PR without asking. Never merge, push to `main`, force-push, or start the Status or Weekly extract workflow.
- Use the GitHub account and commit email from `.factory/MACHINE.md`, and end commit messages with `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.
- Before pushing, confirm the commit has exactly the files you meant to change and the worktree is clean.
- Keep the PR description very short: why the change is needed and what it does. End it with a line saying an AI assistant wrote it on Nikola's behalf.
- Wait for the PR checks to pass, set `state: ready`, then report and stop.

The report: the full PR link, the preview links and what to look at, what you verified, and anything Nikola should know before it lands.
