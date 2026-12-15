import { describe, expect, it, vi } from 'vitest';
import { dispatch, type Env } from './index.ts';

const env: Env = { GITHUB_REPO: 'o/r', GITHUB_WORKFLOW: 'status.yml', GITHUB_REF: 'main', GITHUB_TOKEN: 't' };
const noSleep = async () => {};

describe('dispatch', () => {
  it('posts the ref to the workflow dispatch endpoint', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
    await dispatch(env, fetchImpl, noSleep);
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.github.com/repos/o/r/actions/workflows/status.yml/dispatches');
    expect(init.body).toBe('{"ref":"main"}');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer t');
  });

  it('retries server errors and network failures, then succeeds', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('boom', { status: 502 }))
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await dispatch(env, fetchImpl, noSleep);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('gives up after three failed attempts', async () => {
    const fetchImpl = vi.fn(async () => new Response('down', { status: 503 }));
    await expect(dispatch(env, fetchImpl, noSleep)).rejects.toThrow('after 3 attempts, last: HTTP 503: down');
  });

  it('does not retry auth errors', async () => {
    const fetchImpl = vi.fn(async () => new Response('Bad credentials', { status: 401 }));
    await expect(dispatch(env, fetchImpl, noSleep)).rejects.toThrow('Dispatch rejected, HTTP 401: Bad credentials');
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
