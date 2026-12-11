#!/usr/bin/env python3
"""Hermes adapter: preserve dashboard stdout; launch review sync separately."""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import runpy
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
DASHBOARD = ROOT.parent / 'albrooks/scripts/update_trade_dashboard.py'
REVIEW = ROOT / 'scripts/run_review_sync.py'


def launch_review():
    """Return immediately. Child output never enters the dashboard delivery pipe."""
    directory = ROOT / 'data/review-sync'
    report = directory / 'launcher-status.json'
    value = {'triggeredAtUtc': datetime.now(timezone.utc).isoformat()}
    try:
        directory.mkdir(parents=True, exist_ok=True)
        if not REVIEW.is_file():
            raise FileNotFoundError('Review synchronization entrypoint is missing')
        with (directory / 'background.log').open('ab', buffering=0) as log:
            log.write(('\n--- Review background trigger ' + value['triggeredAtUtc'] + ' ---\n').encode())
            child = subprocess.Popen(
                [sys.executable, str(REVIEW), '--publish'], cwd=ROOT,
                stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
                start_new_session=True, close_fds=True,
            )
        value.update(state='started', pid=child.pid)
    except OSError as exc:
        value.update(state='failed', reason=f'{type(exc).__name__}: {exc}')
    try:
        temporary = report.with_suffix('.tmp')
        temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
        temporary.replace(report)
    except OSError:
        # Never turn an optional review-launch failure into a dashboard failure.
        pass
    return value


def main():
    previous = sys.argv
    try:
        sys.argv = [str(DASHBOARD)]
        runpy.run_path(str(DASHBOARD), run_name='__main__')
    finally:
        sys.argv = previous
    launch_review()


if __name__ == '__main__':
    main()
