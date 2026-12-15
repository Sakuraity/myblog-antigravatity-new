import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const timezone = 'Asia/Shanghai';
const formatDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const outputPath = fileURLToPath(new URL('../src/data/amp-usage.json', import.meta.url));

async function readUsage({ start, end }) {
  try {
    const { stdout } = await run('amp', ['usage', '--details', '--start', start, '--end', end], {
      timeout: 60_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    return stdout;
  } catch {
    // CLI errors can include the full private report. Never log stdout/stderr.
    throw new Error('Amp usage 查询失败，请检查登录凭据、网络或查询限额。');
  }
}

function tokenCount(value) {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) {
    throw new Error('Amp tokens 格式异常，已取消更新。');
  }
  const count = Number(value.replaceAll(',', ''));
  if (!Number.isSafeInteger(count)) throw new Error('Amp tokens 超出安全整数范围。');
  return count;
}

function parseReport(report) {
  const totalLine = report.match(/^Total tokens:\s*([\d,]+)\s*$/m);
  if (!totalLine) throw new Error('Amp 报告缺少 tokens 总量，不能将查询异常当成零用量。');
  const tokens = tokenCount(totalLine[1]);
  const section = report.split(/^## Models\s*$/m)[1]?.split(/^## /m)[0];
  if (!section) {
    if (tokens === 0) return { tokens, models: [] };
    throw new Error('Amp 报告缺少模型明细，已取消更新。');
  }

  const rows = section.split('\n').filter(line => line.startsWith('|'))
    .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));
  const header = rows.shift() ?? [];
  const modelColumn = header.indexOf('Model');
  const tokenColumn = header.indexOf('Tokens');
  if (modelColumn < 0 || tokenColumn < 0 || !rows.length) {
    throw new Error('Amp 模型表格式已变化，已取消更新。');
  }
  const models = rows.filter(row => !row.every(cell => /^:?-+:?$/.test(cell))).map(row => {
    if (row.length !== header.length || !row[modelColumn]) {
      throw new Error('Amp 模型明细不完整，已取消更新。');
    }
    // Allowlist only these two fields. Costs and thread details never leave memory.
    return { name: row[modelColumn], tokens: tokenCount(row[tokenColumn]) };
  });
  if (models.reduce((sum, model) => sum + model.tokens, 0) !== tokens) {
    throw new Error('Amp 模型合计与查询区间总量不一致，保留上一次快照。');
  }
  return { tokens, models };
}

export async function syncAmpUsage({ now = new Date(), readReport = readUsage, destination = outputPath } = {}) {
  const cutoff = now.toISOString();
  const today = new Date(`${formatDate.format(now)}T00:00:00+08:00`).getTime();
  const daily = [];
  const models = new Map();

  // Seven complete Shanghai days ending yesterday; today's partial usage waits for the next run.
  for (let index = 0; index < 7; index++) {
    const start = new Date(today - (7 - index) * 86_400_000);
    const end = new Date(start.getTime() + 86_400_000);
    const report = parseReport(await readReport({ start: start.toISOString(), end: end.toISOString() }));
    daily.push({ date: formatDate.format(start), tokens: report.tokens });
    for (const model of report.models) {
      if (model.tokens > 0) models.set(model.name, (models.get(model.name) ?? 0) + model.tokens);
    }
  }

  // On the first of a month, yesterday still belongs to the completed month.
  const monthStart = `${daily.at(-1).date.slice(0, 7)}-01`;
  let monthlyTokens = daily.reduce((sum, day) => sum + (day.date >= monthStart ? day.tokens : 0), 0);
  if (monthStart < daily[0].date) {
    const earlier = await readReport({
      start: new Date(`${monthStart}T00:00:00+08:00`).toISOString(),
      end: new Date(`${daily[0].date}T00:00:00+08:00`).toISOString(),
    });
    monthlyTokens += parseReport(earlier).tokens;
  }

  const snapshot = {
    source: 'Amp usage',
    updatedAt: cutoff,
    timezone,
    monthlyTokens,
    daily,
    models: [...models].map(([name, tokens]) => ({ name, tokens }))
      .sort((a, b) => b.tokens - a.tokens || a.name.localeCompare(b.name)),
  };
  await mkdir(dirname(destination), { recursive: true });
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, { flag: 'wx' });
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
  return snapshot;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const snapshot = await syncAmpUsage();
    console.log(`截至 ${snapshot.daily.at(-1).date}，当月累计 ${snapshot.monthlyTokens.toLocaleString('en-US')} tokens。`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
