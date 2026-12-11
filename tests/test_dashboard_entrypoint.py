import contextlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('dashboard_entrypoint', ROOT / 'scripts/update_trade_dashboard_entrypoint.py')
entry = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(entry)


class DashboardEntrypointTests(unittest.TestCase):
    def test_existing_dashboard_output_and_exit_are_preserved(self):
        for message in ['', '📊 交易面板已更新 · 新增 1 笔成交\n']:
            output = io.StringIO()
            def dashboard(*args, **kwargs):
                print(message, end='')
            with patch.object(entry.runpy, 'run_path', dashboard), patch.object(entry, 'launch_review') as launch, contextlib.redirect_stdout(output):
                entry.main()
            self.assertEqual(output.getvalue(), message)
            launch.assert_called_once_with()
        with patch.object(entry.runpy, 'run_path', side_effect=SystemExit(1)), patch.object(entry, 'launch_review') as launch:
            with self.assertRaises(SystemExit) as error:
                entry.main()
            self.assertEqual(error.exception.code, 1)
            launch.assert_not_called()

    def test_slow_review_runs_in_background_and_never_leaks_into_notification(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            review = root / 'runner.py'
            review.write_text('import time\ntime.sleep(1)\nprint(\'交易复盘同步：{"records":57}\')\n')
            children = []
            original = subprocess.Popen
            def spawn(*args, **kwargs):
                child = original(*args, **kwargs)
                children.append(child)
                self.assertTrue(kwargs['start_new_session'])
                self.assertIsNotNone(kwargs['stdout'])
                self.assertEqual(kwargs['stderr'], subprocess.STDOUT)
                return child
            output = io.StringIO()
            try:
                with patch.object(entry, 'ROOT', root), patch.object(entry, 'REVIEW', review), patch.object(entry.subprocess, 'Popen', spawn), contextlib.redirect_stdout(output):
                    start = time.monotonic()
                    result = entry.launch_review()
                    elapsed = time.monotonic() - start
                self.assertLess(elapsed, .75)
                self.assertEqual(result['state'], 'started')
                self.assertIsNone(children[0].poll(), 'Review work must still be running when the dashboard returns')
                self.assertEqual(output.getvalue(), '')
                children[0].wait(timeout=10)
                self.assertIn('交易复盘同步', (root / 'data/review-sync/background.log').read_text())
            finally:
                for child in children:
                    if child.poll() is None:
                        child.kill()
                        child.wait()

    def test_spawn_failure_is_recorded_without_changing_dashboard_output(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            review = root / 'runner.py'
            review.write_text('')
            output = io.StringIO()
            with patch.object(entry, 'ROOT', root), patch.object(entry, 'REVIEW', review), patch.object(entry.subprocess, 'Popen', side_effect=OSError('spawn unavailable')), contextlib.redirect_stdout(output):
                result = entry.launch_review()
            self.assertEqual(output.getvalue(), '')
            self.assertEqual(result['state'], 'failed')
            saved = json.loads((root / 'data/review-sync/launcher-status.json').read_text())
            self.assertIn('spawn unavailable', saved['reason'])

    def test_nonzero_review_exit_remains_in_its_own_log(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            review = root / 'runner.py'
            review.write_text('import sys\nprint("review failed", file=sys.stderr)\nsys.exit(1)\n')
            children = []
            original = subprocess.Popen
            def spawn(*args, **kwargs):
                child = original(*args, **kwargs)
                children.append(child)
                return child
            output = io.StringIO()
            with patch.object(entry, 'ROOT', root), patch.object(entry, 'REVIEW', review), patch.object(entry.subprocess, 'Popen', spawn), contextlib.redirect_stdout(output):
                entry.launch_review()
            self.assertEqual(children[0].wait(timeout=10), 1)
            self.assertEqual(output.getvalue(), '')
            self.assertIn('review failed', (root / 'data/review-sync/background.log').read_text())


if __name__ == '__main__':
    unittest.main()
