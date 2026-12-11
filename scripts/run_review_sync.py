#!/usr/bin/env python3
"""Existing dashboard job hook: cached history -> read-only refresh -> JS engine -> static data publish."""
from __future__ import annotations
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REMOTE = 'https://github.com/ktzwei/trade-view.git'
ARTIFACTS = ['data/review-imports-v2.json', 'data/review-market', 'data/review-sync/report.json', 'data/review-sync/calculation-report.json']

def status(stage, **details):
    target = ROOT / 'data/review-sync/run-status.json'
    previous = json.loads(target.read_text()) if target.exists() else {}
    value = {'stage': stage, 'updatedAtUtc': datetime.now(timezone.utc).isoformat(), 'lastSuccessfulAtUtc': previous.get('lastSuccessfulAtUtc'), **details}
    if stage == 'complete':
        value['lastSuccessfulAtUtc'] = value['updatedAtUtc']
    target.parent.mkdir(parents=True, exist_ok=True)
    temp = target.with_suffix('.tmp')
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    temp.replace(target)

def run(command, cwd=ROOT, env=None):
    result = subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True)
    if result.returncode:
        # Git URLs are clean; never echo credential-helper output or account responses.
        raise RuntimeError(f'{Path(command[0]).name} failed (exit {result.returncode})')
    return result.stdout.strip()

def publish():
    env = dict(os.environ, GIT_TERMINAL_PROMPT='0', GIT_ASKPASS=str(ROOT / 'scripts/review_git_askpass.py'), REVIEW_GIT_SOURCE=str(ROOT))
    with tempfile.TemporaryDirectory(prefix='trade-review-publish-') as temp:
        checkout = Path(temp) / 'site'
        run(['git', 'clone', '--quiet', '--depth=1', '--branch=main', REMOTE, str(checkout)], env=env)
        for name in ['assets/review-template-model.js', 'assets/review-template-engine.js']:
            if not (checkout / name).exists() or (checkout / name).read_bytes() != (ROOT / name).read_bytes():
                raise RuntimeError('Published calculation engine differs from local engine; release code before publishing new research')
        for name in ARTIFACTS:
            source, target = ROOT / name, checkout / name
            if source.is_dir():
                shutil.copytree(source, target, dirs_exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, target)
        run(['git', 'add', '--', *ARTIFACTS], cwd=checkout, env=env)
        if not run(['git', 'diff', '--cached', '--name-only'], cwd=checkout, env=env):
            return {'changed': False}
        run(['git', '-c', 'user.name=trade-review-sync', '-c', 'user.email=trade-review-sync@users.noreply.github.com', 'commit', '--quiet', '-m', 'Refresh execution archive and automatic review research'], cwd=checkout, env=env)
        run(['git', 'push', '--quiet', REMOTE, 'HEAD:main'], cwd=checkout, env=env)
        return {'changed': True, 'commit': run(['git', 'rev-parse', 'HEAD'], cwd=checkout)}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--offline', action='store_true', help='No API calls; reuse local archives and cached candles')
    p.add_argument('--publish', action='store_true', help='Publish only generated review data, never uncommitted code')
    p.add_argument('--asof', help='Fixed ISO UTC timestamp for reproducible offline validation')
    args = p.parse_args()
    lock = ROOT / 'data/review-sync/.sync.lock'
    lock.parent.mkdir(parents=True, exist_ok=True)
    try:
        fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        try:
            pid = int(lock.read_text())
            if pid <= 0:
                raise ValueError('Invalid lock PID')
            os.kill(pid, 0)
        except ProcessLookupError:
            lock.unlink()
            fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except (ValueError, PermissionError):
            print('复盘同步锁待检查，本次跳过。')
            return
        else:
            print('复盘同步已有任务运行，本次跳过。')
            return
    try:
        os.write(fd, str(os.getpid()).encode())
        stage = 'sync'
        status(stage)
        command = [sys.executable, str(ROOT / 'scripts/sync_review_data.py'), '--offline' if args.offline else '--refresh']
        if args.asof:
            command += ['--asof', args.asof]
        run(command)
        stage = 'calculation'
        status(stage)
        result = json.loads(run(['node', str(ROOT / 'scripts/recalculate_reviews.cjs')]))
        report = json.loads((ROOT / 'data/review-sync/report.json').read_text())
        result.update(mode='offline' if args.offline else 'readonly-refresh', networkErrors=len(report.get('networkErrors', [])), marketErrors=len(report.get('marketErrors', [])), published=False)
        if args.publish:
            stage = 'publish'
            status(stage)
            result.update(publish(), published=True)
        status('complete', result=result)
        print('交易复盘同步：' + json.dumps(result, ensure_ascii=False))
    except Exception as exc:
        status('failed', failedStage=stage, reason=str(exc))
        raise
    finally:
        os.close(fd)
        lock.unlink(missing_ok=True)

if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        print('交易复盘同步失败：' + str(exc), file=sys.stderr)
        sys.exit(1)
