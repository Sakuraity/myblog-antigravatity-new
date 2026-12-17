import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { validateCodex } from './import-codex-usage.mjs';
import { syncAmpUsage } from './sync-amp-usage.mjs';

const empty = 'Total tokens: 0\n\n## Usage by Thread\n';
const first = `Signed in as private@example.test
Individual credits: $987.65
Total tokens: 1,500

## Models
| Model | Uncached input | Cache read | Cache write | Output | Tokens | Recorded cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Model A | 7 | 1,200 | 190 | 3 | 1,400 | $9.99 |
| Model B | 1 | 0 | 0 | 99 | 100 | $1.00 |

## Usage by Thread
| private-thread-title | 1,500 | $10.99 |
`;
const second = `Total tokens: 5,100

## Models
| Model | Tokens | Recorded cost |
| --- | ---: | ---: |
| Model A | 10 | $0.00 |
| Model B | 5,090 | $0.01 |
| Audio | 0 | $0.20 |
`;

async function withDestination(work) {
  const root = new URL('../.amp/in/orb-backup/', import.meta.url);
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(new URL('amp-sync-test-', root));
  try {
    await work(join(directory, 'usage.json'), directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('writes only public fields, aggregates model totals and uses complete Shanghai days ending yesterday', async () => {
  await withDestination(async destination => {
    const reports = new Map([
      ['2026-12-24T16:00:00.000Z', empty],
      ['2026-12-25T16:00:00.000Z', empty],
      ['2026-12-26T16:00:00.000Z', empty],
      ['2026-12-27T16:00:00.000Z', empty],
      ['2026-12-28T16:00:00.000Z', first],
      ['2026-12-29T16:00:00.000Z', second],
      ['2026-12-30T16:00:00.000Z', first],
    ]);
    await syncAmpUsage({
      now: new Date('2027-01-01T03:00:00Z'), destination,
      readReport: async ({ start, end }) => {
        if (start === '2026-11-30T16:00:00.000Z') {
          assert.equal(end, '2026-12-24T16:00:00.000Z');
          return second;
        }
        assert.equal(end, new Date(new Date(start).getTime() + 86_400_000).toISOString());
        assert.ok(reports.has(start), `Unexpected range: ${start}`);
        return reports.get(start);
      },
    });
    assert.deepEqual(JSON.parse(await readFile(destination, 'utf8')), {
      source: 'Amp usage', updatedAt: '2027-01-01T03:00:00.000Z', timezone: 'Asia/Shanghai',
      monthlyTokens: 13200,
      daily: [
        { date: '2026-12-25', tokens: 0 }, { date: '2026-12-26', tokens: 0 },
        { date: '2026-12-27', tokens: 0 }, { date: '2026-12-28', tokens: 0 },
        { date: '2026-12-29', tokens: 1500 }, { date: '2026-12-30', tokens: 5100 },
        { date: '2026-12-31', tokens: 1500 },
      ],
      models: [{ name: 'Model B', tokens: 5290 }, { name: 'Model A', tokens: 2810 }],
    });
  });
});

test('counts only the new month from the second day while retaining seven days of models', async () => {
  await withDestination(async destination => {
    const snapshot = await syncAmpUsage({
      now: new Date('2027-01-02T03:00:00Z'), destination,
      readReport: async () => first,
    });
    assert.equal(snapshot.monthlyTokens, 1500);
    assert.deepEqual(snapshot.models, [{ name: 'Model A', tokens: 9800 }, { name: 'Model B', tokens: 700 }]);
  });
});

test('accepts genuine zero usage and excludes today at Shanghai midnight', async () => {
  await withDestination(async destination => {
    const snapshot = await syncAmpUsage({
      now: new Date('2026-12-31T16:00:00Z'), destination,
      readReport: async ({ start, end }) => {
        assert.ok(new Date(start) < new Date(end));
        return empty;
      },
    });
    assert.equal(snapshot.daily[0].date, '2026-12-25');
    assert.deepEqual(snapshot.daily.at(-1), { date: '2026-12-31', tokens: 0 });
    assert.equal(snapshot.daily.length, 7);
    assert.equal(snapshot.daily.reduce((sum, day) => sum + day.tokens, 0), 0);
    assert.deepEqual(snapshot.models, []);
  });
});

test('imports only public Codex totals covering the same week, including across a month boundary', () => {
  const dates = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  const daily = dates.map((date, i) => ({ date, tokens: i + 1 }));
  const snapshot = { monthlyTokens: 18, daily };
  validateCodex(snapshot, daily);
  for (const invalid of [
    { ...snapshot, monthlyTokens: 28 }, { ...snapshot, monthlyTokens: 17 },
    { ...snapshot, daily: daily.slice(1) }, { ...snapshot, daily: daily.toReversed() },
    { ...snapshot, extra: 'private' },
    ...[{ tokens: -1 }, { tokens: 0.5 }, { detail: 'private' }].map(change => ({
      ...snapshot, daily: [{ ...daily[0], ...change }, ...daily.slice(1)],
    })),
  ]) assert.throws(() => validateCodex(invalid, daily));
});

test('a failed or incomplete query never replaces the last valid snapshot', async t => {
  const failures = [
    ['missing total', 'Usage unavailable'],
    ['missing models', 'Total tokens: 1'],
    ['truncated table', first.replace('| Model B | 1 | 0 | 0 | 99 | 100 | $1.00 |', '')],
    ['wrong total', first.replace('Total tokens: 1,500', 'Total tokens: 1,501')],
    ['malformed number', first.replace('| 1,400 |', '| 1,40 |')],
    ['negative tokens', first.replace('| 1,400 |', '| -1,400 |')],
    ['query failure', null],
  ];
  for (const [name, report] of failures) {
    await t.test(name, async () => withDestination(async (destination, directory) => {
      const previous = '{"previous":"keep this snapshot"}\n';
      await writeFile(destination, previous);
      await assert.rejects(syncAmpUsage({
        now: new Date('2027-01-01T03:00:00Z'), destination,
        readReport: async ({ start }) => {
          if (start !== '2026-11-30T16:00:00.000Z') return empty;
          if (report === null) throw new Error('query failed');
          return report;
        },
      }));
      assert.equal(await readFile(destination, 'utf8'), previous);
      assert.deepEqual(await readdir(directory), ['usage.json']);
    }));
  }
});
