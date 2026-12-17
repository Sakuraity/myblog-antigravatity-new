"""Local, offline Codex counters. Only the monthly total and seven daily totals leave the Mac."""

import json
import os
import re
import sys
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

SHANGHAI = timezone(timedelta(hours=8))
FIELDS = ('input_tokens', 'cached_input_tokens', 'output_tokens', 'reasoning_output_tokens', 'total_tokens')
META = re.compile(rb'"(id|parent_thread_id|forked_from_id)"\s*:\s*"([\w-]+)"')
EVENT = re.compile(rb'"type"\s*:\s*"event_msg"\s*,\s*"payload"\s*:\s*\{\s*"type"\s*:\s*"(task_started|token_count)"')


def counters(usage):
    values = tuple(usage[key] for key in FIELDS)
    if any(type(n) is not int or n < 0 for n in values):
        raise ValueError('Invalid counter')
    return values


def events(path, today):
    # Filter on the record header; never deserialize a conversation or tool result.
    previous = None
    started = False
    meta = {}
    with path.open('rb') as stream:
        for line in stream:
            header = line[:256]
            if b'"session_meta"' in header:
                for key, value in META.findall(line):
                    meta.setdefault(key, value)
                continue
            match = EVENT.search(header)
            if not match:
                if b'"token_count"' in header:
                    raise ValueError('Unrecognized counter record')
                continue
            if match[1] == b'task_started':
                started = True
                continue
            record = json.loads(line)
            stamp = datetime.fromisoformat(record['timestamp']).astimezone(SHANGHAI)
            info = record['payload']['info']
            if stamp.date() >= today or info is None:
                continue
            total = counters(info['total_token_usage'])
            if total == previous:
                continue
            last = counters(info['last_token_usage'])
            # A fork can inherit a nonzero baseline. Its first count includes only the last call.
            baseline = tuple(a - b for a, b in zip(total, last))
            if min(baseline) < 0 or (previous is not None and baseline != previous):
                raise ValueError('Discontinuous counters')
            if last[0] + last[2] != last[4] or last[1] > last[0] or last[3] > last[2]:
                raise ValueError('Inconsistent counters')
            yield stamp, meta, total, last, previous is None and not started
            previous = total


def snapshot(root, today):
    yesterday = today - timedelta(days=1)
    month = yesterday.replace(day=1)
    week = today - timedelta(days=7)
    if not (root / 'sessions').is_dir():
        raise ValueError('Missing sessions')
    records = []
    for folder in (root / 'sessions', root / 'archived_sessions'):
        if not folder.exists():
            continue
        if folder.is_symlink():
            raise ValueError('Unexpected session directory')
        for directory, _, files in folder.walk(on_error=raise_io_error):
            for name in files:
                path = directory / name
                if path.suffix == '.jsonl' and not path.is_symlink():
                    records.extend(events(path, today))
    if not records:
        raise ValueError('No usable counters')

    daily = Counter()
    seen = set()
    children = set()
    for stamp, meta, total, last, before_task in sorted(records, key=lambda r: r[0]):
        session = meta[b'id']
        parent = meta.get(b'parent_thread_id')
        # Archived copies and the initial replay in a resumed child are not new usage.
        if (session, total) in seen:
            continue
        seen.add((session, total))
        if before_task and ((meta.get(b'forked_from_id'), total) in seen or (parent, total, last) in children):
            continue
        if parent:
            children.add((parent, total, last))
        daily[stamp.date()] += last[4]

    return {
        'monthlyTokens': sum(n for day, n in daily.items() if day >= month),
        'daily': [{'date': day.isoformat(), 'tokens': daily[day]}
                  for day in (week + timedelta(days=i) for i in range(7))],
    }


def raise_io_error(error):
    raise error


if __name__ == '__main__':
    try:
        root = Path(os.environ.get('CODEX_HOME') or Path.home() / '.codex')
        result = snapshot(root, datetime.now(SHANGHAI).date())
    except (OSError, ValueError, KeyError, TypeError, OverflowError):
        sys.exit('Codex 本机计数缺失或校验失败，未生成汇总。')
    print(json.dumps(result, indent=2))
