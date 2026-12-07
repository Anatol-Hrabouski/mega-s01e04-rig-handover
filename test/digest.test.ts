import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { NightDigest } from '../src/digest/types.js';

const night = '2026-10-28';
const config = { adapter: 'shim', installed: '2026-10-29T14:06:00+01:00', beatEverySeconds: 60 };
const firstRun = JSON.stringify({ at: '2026-10-28T01:00:00+01:00', job: 'zulu-job', status: 'ok', owner: 'sam' });
const secondRun = JSON.stringify({ at: '2026-10-28T01:01:00+01:00', job: 'alpha-job', status: 'fail', owner: null });

describe('digest routes', () => {
  let runsDir: string;

  beforeEach(async () => {
    runsDir = await mkdtemp(join(tmpdir(), 'rig-digest-'));
  });

  afterEach(async () => {
    await rm(runsDir, { recursive: true, force: true });
  });

  function writeNight(...lines: string[]) {
    return writeFile(join(runsDir, `${night}.jsonl`), lines.join('\n'));
  }

  async function requestDigest() {
    const app = createApp({ ...config, runsDir });
    const [page, api] = await Promise.all([
      app.request(`/digest/${night}`),
      app.request(`/api/digest/${night}`),
    ]);
    return { page, api };
  }

  it('returns 200 with the same jobs in sorted order on the page and in JSON', async () => {
    await writeNight(firstRun, secondRun);
    const { page, api } = await requestDigest();
    expect(page.status).toBe(200);
    expect(api.status).toBe(200);

    const digest: NightDigest = await api.json();
    expect(digest).toMatchObject({ badLines: 0, counts: { ok: 1, retry: 0, fail: 1 } });
    const jobs = digest.rows.map((row) => row.job);
    expect(jobs).toEqual(['alpha-job', 'zulu-job']);
    expect((await page.text()).match(/alpha-job|zulu-job/g)).toEqual(jobs);
  });

  it('returns 404 from both routes for a missing night', async () => {
    const { page, api } = await requestDigest();
    expect(page.status).toBe(404);
    expect(api.status).toBe(404);
  });

  it('says nothing ran on the page and returns empty JSON rows for an empty night', async () => {
    await writeNight();
    const { page, api } = await requestDigest();
    expect(page.status).toBe(200);
    expect(api.status).toBe(200);
    expect(await page.text()).toMatch(/nothing ran/i);
    expect(await api.json()).toEqual({ rows: [], badLines: 0, counts: { ok: 0, retry: 0, fail: 0 } });
  });

  it('keeps valid jobs on both routes and counts a malformed line in JSON', async () => {
    await writeNight(firstRun, '{not json', secondRun);
    const { page, api } = await requestDigest();
    expect(page.status).toBe(200);
    expect(api.status).toBe(200);

    const html = await page.text();
    expect(html).toContain('alpha-job');
    expect(html).toContain('zulu-job');
    expect(await api.json()).toMatchObject({
      rows: [{ job: 'alpha-job' }, { job: 'zulu-job' }],
      badLines: 1,
      counts: { ok: 1, retry: 0, fail: 1 },
    });
  });
});