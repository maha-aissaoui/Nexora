import { describe, expect, it, vi } from 'vitest';
import { runExclusive } from './async.js';

describe('runExclusive', () => {
  it('ignores a second request while the first is pending', async () => {
    const lock = { current: false };
    let finish;
    const action = vi.fn(() => new Promise((resolve) => { finish = resolve; }));

    const first = runExclusive(lock, action);
    const second = await runExclusive(lock, action);

    expect(second).toBe(false);
    expect(action).toHaveBeenCalledOnce();
    finish();
    await expect(first).resolves.toBe(true);
    expect(lock.current).toBe(false);
  });

  it('releases the lock when a request fails', async () => {
    const lock = { current: false };
    const failure = new Error('backend unavailable');

    await expect(runExclusive(lock, async () => { throw failure; })).rejects.toBe(failure);
    expect(lock.current).toBe(false);
  });
});
