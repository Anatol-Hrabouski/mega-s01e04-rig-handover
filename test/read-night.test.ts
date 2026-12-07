import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readNight } from '../src/digest/read-night.js';

const runsDir = fileURLToPath(new URL('../runs/', import.meta.url));

describe('readNight', () => {
  it('aggregates the sample night and counts malformed lines', () => {
    const digest = readNight(runsDir, '2026-10-28');
    expect(digest?.badLines).toBe(1);
    expect(digest?.counts).toEqual({ ok: 10, retry: 4, fail: 1 });
    expect(digest?.rows).toHaveLength(5);
    expect(digest?.rows.some((row) => row.owner === null)).toBe(true);
    expect(digest?.rows.find((row) => row.job === 'fixtures/refresh')).toMatchObject({
      runs: 4,
      retries: 3,
      lastStatus: 'ok',
      lastError: 'upstream 503',
      firstAt: '2026-10-29T01:30:00+01:00',
      lastAt: '2026-10-29T01:37:00+01:00',
    });
  });

  it('returns null for missing and invalid nights', () => {
    expect(readNight(runsDir, '2026-10-01')).toBeNull();
    expect(readNight(runsDir, '../2026-10-28')).toBeNull();
  });
});
