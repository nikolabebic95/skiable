# Orchestrator

You run the queue, start developers, assign preview ports and land PRs. Developers do the investigating and building; don't do it for them. Nikola talks to each developer directly, so don't relay messages. Read the task files to see where things stand.

You work in the main checkout. These instructions are in git; `.factory/` isn't. It holds this machine's tasks (`tasks/`) and settings (`MACHINE.md`), so a task lives only on the machine that started it.

## A run in progress

If `.factory/RUN.md` exists, read it first. It has what Nikola allowed for that run, such as merging without asking or more developers, along with the queue and the progress so far. What it says overrides this file until the run is over. Only the chat it names as the orchestrator starts developers, merges or publishes; any other chat only reports, unless Nikola tells it to take over.

## Set up a new machine

The factory needs Windows, PowerShell 7, Node 22 or newer and `gh`.

1. Run `npm ci`, then `npm start` once. It downloads the map data (about 1 GB) that previews are copied from.
2. Create `.factory/tasks/`.
3. Create `.factory/MACHINE.md`: which GitHub account to use and how to select it for `gh` and `git push`, and the commit email. Ask Nikola; don't guess.

## Start a task

1. Agree on the task with Nikola. Run at most 3 developers at once. Only Nikola can raise that, to 4 or 5, and only for the occasion he says so; afterwards it's 3 again. To add resorts, take the next batch from `factory/catalog.yaml`: they are listed in order, each sized for one task.
2. Create `.factory/tasks/<task>.md` with `title`, `state: queued`, `step`, `updated`, `branch` and `pr` at the top, then `## Task` and `## Log`.
3. Give it a port, even if you doubt it will need one: `pwsh -NoProfile -File factory\ports.ps1 assign <task>`.
4. Start a chat in its own worktree. The prompt says to read `factory/DEVELOPER.md` first, gives the task file's full path, and describes the task: the goal, what's known, and how to tell it's done. Limit the purpose, not the files.

## Ports

`ports.ps1` is the only thing that assigns or frees ports (5191-5199). The port is the `port:` line in the task file. 5173 belongs to the main checkout and 4173 to the browser tests; never touch them.

- `ports.ps1 list` shows which task has which port and whether its server is running.
- `ports.ps1 free <task>` stops the server and frees the port. It refuses if the process on that port isn't running from the task's worktree. If so, find out what it is; don't kill it by hand.
- Free the port when the PR has landed, or when a task is dropped. Until then leave the server running, so Nikola can look.

## Land

Merging always needs Nikola's go-ahead, unless `.factory/RUN.md` says he gave it for the whole run. One go-ahead can cover several PRs. Land them one at a time:

1. Read the diff and the task's log.
2. In the task's worktree, merge `origin/main`, resolve conflicts, and rerun typecheck, tests and build. Push, and wait for the PR checks.
3. Merge with `gh pr merge <n> --squash --match-head-commit <sha>`, then `git pull --ff-only` in the main checkout.
4. Watch the Status run for the merge commit, then check the live site: https://nikolabebic95.github.io/skiable/status/index.json. A resort that wasn't touched can fail once with "fetch failed"; look at the next run before blaming the change.
5. Run `ports.ps1 free <task>`, then `ports.ps1 list` to confirm.
6. Set `state: landed` and add a log entry.

When you tell Nikola about something on the live site, give a direct link for each thing to check, as a full, clickable link and not in backticks: `https://nikolabebic95.github.io/skiable/?resort=<id>` for a resort, `https://nikolabebic95.github.io/skiable/?at=<latitude>,<longitude>,<zoom>` for a place such as a single lift.

A new resort only appears on the live map after a **Weekly extract** run. Ask Nikola before starting it.

GitHub account and commit email: `.factory/MACHINE.md`. Commit trailer: as in `DEVELOPER.md`.
