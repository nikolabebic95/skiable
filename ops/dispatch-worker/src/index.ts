// Cloudflare Worker that triggers the Status workflow on a cron, because GitHub's own `schedule`
// trigger delays and drops runs (see ../README.md). It has no fetch handler and no route: the only
// way in is the cron trigger in wrangler.jsonc.

export interface Env {
  GITHUB_REPO: string;
  GITHUB_WORKFLOW: string;
  GITHUB_REF: string;
  /** Fine-grained PAT for this one repo with "Actions: Read and write". Set with `wrangler secret put`. */
  GITHUB_TOKEN: string;
}

const RETRY_DELAYS_MS = [5_000, 20_000];

export async function dispatch(env: Env, fetchImpl: typeof fetch = fetch, sleep = defaultSleep): Promise<void> {
  const url = `https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/${env.GITHUB_WORKFLOW}/dispatches`;
  const init: RequestInit = {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'skiable-status-dispatch',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: env.GITHUB_REF }),
  };

  for (let attempt = 0; ; attempt++) {
    let failure: string;
    let res: Response | undefined;
    try {
      res = await fetchImpl(url, init);
    } catch (err) {
      failure = String(err);
    }
    if (res) {
      if (res.ok) {
        console.log(`Dispatched ${env.GITHUB_WORKFLOW} on ${env.GITHUB_REF} (HTTP ${res.status})`);
        return;
      }
      failure = `HTTP ${res.status}: ${(await res.text()).slice(0, 500)}`;
      // Auth and request errors won't fix themselves on a retry.
      if (res.status < 500 && res.status !== 429) throw new Error(`Dispatch rejected, ${failure}`);
    }
    if (attempt >= RETRY_DELAYS_MS.length) throw new Error(`Dispatch failed after ${attempt + 1} attempts, last: ${failure!}`);
    console.warn(`Dispatch attempt ${attempt + 1} failed (${failure!}), retrying`);
    await sleep(RETRY_DELAYS_MS[attempt]);
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default {
  async scheduled(_controller: unknown, env: Env): Promise<void> {
    // Throwing marks the invocation as failed in the Worker's cron event log.
    await dispatch(env);
  },
};
