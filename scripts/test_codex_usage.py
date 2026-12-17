import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

from codex_usage import snapshot


def event(stamp, total, last):
    def usage(n):
        return dict(input_tokens=n * 8, cached_input_tokens=n * 5, output_tokens=n * 2,
                    reasoning_output_tokens=n, total_tokens=n * 10)
    return {'timestamp': stamp, 'type': 'event_msg', 'payload': {
        'type': 'token_count', 'info': {'total_token_usage': usage(total), 'last_token_usage': usage(last)},
    }}


class CodexUsage(unittest.TestCase):
    def setUp(self):
        scratch = Path(__file__).resolve().parents[1] / '.amp/in/orb-backup'
        scratch.mkdir(parents=True, exist_ok=True)
        directory = tempfile.TemporaryDirectory(dir=scratch)
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        (self.root / 'sessions').mkdir()
        (self.root / 'archived_sessions').mkdir()

    def session(self, path, session_id, *records, **meta):
        header = {'type': 'session_meta', 'payload': {'id': session_id, **meta}}
        (self.root / path).write_text(''.join(json.dumps(row) + '\n' for row in (header, *records)))

    def test_shanghai_boundaries_and_cumulative_usage(self):
        first = event('2026-12-31T15:59:59Z', 4, 4)
        second = event('2026-12-31T16:00:00Z', 7, 3)
        self.session('sessions/a.jsonl', 'a', first, second, second, event('2027-01-01T16:00:00Z', 15, 8))
        self.session('archived_sessions/copy.jsonl', 'a', first)
        self.assertEqual(snapshot(self.root, date(2027, 1, 1))['monthlyTokens'], 40)
        result = snapshot(self.root, date(2027, 1, 2))
        self.assertEqual(result['monthlyTokens'], 30)
        self.assertEqual([day['tokens'] for day in result['daily']], [0, 0, 0, 0, 0, 40, 30])
        self.assertEqual(result['daily'][-1]['date'], '2027-01-01')

    def test_fork_baseline_replayed_child_and_unrelated_identical_counts(self):
        self.session('archived_sessions/a.jsonl', 'a', event('2026-12-09T03:00:00Z', 10, 10))
        self.session('sessions/b.jsonl', 'b', event('2026-12-12T03:00:00Z', 14, 4),
                     forked_from_id='a', parent_thread_id='p')
        self.session('sessions/c.jsonl', 'c', event('2026-12-13T03:00:00Z', 14, 4),
                     event('2026-12-13T03:01:00Z', 15, 1), parent_thread_id='p')
        self.session('sessions/d.jsonl', 'd', event('2026-12-14T03:00:00Z', 10, 10))
        result = snapshot(self.root, date(2026, 12, 17))
        self.assertEqual(result['monthlyTokens'], 250)
        self.assertEqual([day['tokens'] for day in result['daily']], [0, 0, 40, 10, 100, 0, 0])

    def test_empty_or_discontinuous_records_are_not_zero_usage(self):
        with self.assertRaises(ValueError):
            snapshot(self.root, date(2026, 12, 17))
        self.session('sessions/a.jsonl', 'a', event('2026-12-13T03:00:00Z', 4, 4),
                     event('2026-12-13T03:01:00Z', 8, 1))
        with self.assertRaises(ValueError):
            snapshot(self.root, date(2026, 12, 17))


if __name__ == '__main__':
    unittest.main()
