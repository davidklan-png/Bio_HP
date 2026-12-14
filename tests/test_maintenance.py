import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from tdd_guard import find_violations
import health_check


class Maintenance(unittest.TestCase):
    def test_worker_guard(self):
        files = ['worker/chat-api/worker.js']
        self.assertTrue(find_violations(files))
        self.assertFalse(find_violations(files + ['worker/chat-api/worker.test.js']))

    def test_report_has_only_observed_results(self):
        report = health_check.report([('/chat/', 'missing'), ('/ja/chat/', None)])
        self.assertIn('FAIL', report)
        self.assertIn('/ja/chat/', report)
        self.assertNotIn('worker-ts', report)
        self.assertNotIn('PASS', health_check.report([]))

if __name__ == '__main__':
    unittest.main()
