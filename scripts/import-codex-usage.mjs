import { readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const data = new URL('../src/data/', import.meta.url);

export function validateCodex(snapshot, ampDays) {
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  const { monthlyTokens, daily } = snapshot;
  if (Object.keys(snapshot).length !== 2 || !valid(monthlyTokens) || !Array.isArray(daily) || daily.length !== 7 ||
      !daily.every((day, i) => Object.keys(day).length === 2 && day.date === ampDays[i].date && valid(day.tokens))) {
    throw new Error('Codex 公开字段或七日日期不匹配。');
  }
  const monthStart = `${daily.at(-1).date.slice(0, 7)}-01`;
  const subtotal = daily.filter(day => day.date >= monthStart).reduce((sum, day) => sum + day.tokens, 0);
  if (monthlyTokens < subtotal || (daily[0].date <= monthStart && monthlyTokens !== subtotal)) {
    throw new Error('Codex 月累计与每日用量不一致。');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const amp = JSON.parse(await readFile(new URL('amp-usage.json', data), 'utf8'));
    const codex = JSON.parse(await readFile(process.argv[2], 'utf8'));
    validateCodex(codex, amp.daily);
    const temp = new URL('codex-usage.json.tmp', data);
    await writeFile(temp, `${JSON.stringify(codex, null, 2)}\n`);
    await rename(temp, new URL('codex-usage.json', data));
    console.log(`截至 ${codex.daily.at(-1).date}，合计 ${amp.monthlyTokens + codex.monthlyTokens} tokens。`);
  } catch {
    // JSON parse errors may include input fragments. Only publish validated aggregates.
    console.error('Codex 汇总读取、校验或写入失败，保留原数据。');
    process.exitCode = 1;
  }
}
