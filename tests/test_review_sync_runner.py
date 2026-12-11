import contextlib
import importlib.util
import io
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('review_sync_runner', ROOT / 'scripts/run_review_sync.py')
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class ReviewPublishTests(unittest.TestCase):
    def source(self, root):
        for name in ['assets/review-template-model.js', 'assets/review-template-engine.js', 'data/review-imports-v2.json', 'data/review-sync/report.json', 'data/review-sync/calculation-report.json', 'data/review-market/example.json.gz']:
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('fixture')

    def test_publish_stages_only_generated_artifacts_and_never_forces(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.source(root)
            commands = []

            def fake(command, cwd=None, env=None):
                commands.append(command)
                if command[:2] == ['git', 'clone']:
                    checkout = Path(command[-1])
                    self.source(checkout)
                    (checkout / 'unrelated-user-change.txt').write_text('leave alone')
                if command[:4] == ['git', 'diff', '--cached', '--name-only']:
                    return 'data/review-imports-v2.json'
                return 'commit-fixture'

            with patch.object(runner, 'ROOT', root), patch.object(runner, 'run', fake):
                result = runner.publish()
            self.assertTrue(result['changed'])
            add = next(c for c in commands if c[:2] == ['git', 'add'])
            self.assertEqual(add, ['git', 'add', '--', *runner.ARTIFACTS])
            self.assertFalse(any('--force' in c or '-A' in c for c in commands))
            self.assertTrue(any(c[:2] == ['git', 'push'] and c[-1] == 'HEAD:main' for c in commands))

    def test_engine_mismatch_aborts_before_push(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.source(root)
            commands = []

            def fake(command, cwd=None, env=None):
                commands.append(command)
                if command[:2] == ['git', 'clone']:
                    checkout = Path(command[-1])
                    self.source(checkout)
                    (checkout / 'assets/review-template-engine.js').write_text('different-version')
                return ''

            with patch.object(runner, 'ROOT', root), patch.object(runner, 'run', fake):
                with self.assertRaisesRegex(RuntimeError, 'differs'):
                    runner.publish()
            self.assertFalse(any(c[:2] == ['git', 'push'] for c in commands))

    def test_live_lock_skips_without_rebuilding(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            lock = root / 'data/review-sync/.sync.lock'
            lock.parent.mkdir(parents=True)
            lock.write_text(str(os.getpid()))
            with patch.object(runner, 'ROOT', root), patch.object(runner.sys, 'argv', ['runner', '--offline']), patch.object(runner, 'run') as command, contextlib.redirect_stdout(io.StringIO()):
                runner.main()
            command.assert_not_called()
            self.assertTrue(lock.exists())


if __name__ == '__main__':
    unittest.main()
