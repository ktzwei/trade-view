#!/usr/bin/env python3
"""Use existing Git credentials without placing them in commands, URLs or logs."""
import os
import subprocess
import sys
from urllib.parse import unquote, urlsplit

if 'username' in ' '.join(sys.argv[1:]).lower():
    print('x-access-token')
else:
    token = os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN') or ''
    if not token:
        result = subprocess.run(['git', '-C', os.environ['REVIEW_GIT_SOURCE'], 'config', '--get', 'remote.origin.url'], capture_output=True, text=True)
        source = urlsplit(result.stdout.strip())
        if source.hostname == 'github.com':
            token = unquote(source.password or '')
    print(token)
