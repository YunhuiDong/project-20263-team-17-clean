#!/usr/bin/env python3
"""Reject raw/downloaded input paths in Git without changing the repository.

By default inspect the index used for the next commit. --history additionally
checks every reachable branch and tag; use it on the cleaned final clone.
Derived application assets in public/data are intentionally allowed.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
RAW_SUFFIXES = ('.osm.pbf', '.osm.json.gz')


def _git(repository, *arguments):
    result = subprocess.run(['git', '-C', str(repository), *arguments],
                            check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return result.stdout.decode('utf-8', errors='surrogateescape')


def _forbidden(path):
    lower = path.lower()
    return lower.startswith(('data/raw/', 'data-cache/')) or lower.endswith(RAW_SUFFIXES)


def audit_repository(repository=ROOT, history=False):
    tracked = set(filter(None, _git(repository, 'ls-files', '-z').split('\0')))
    report = {'ok': True, 'trackedFiles': len(tracked),
              'forbiddenTrackedPaths': sorted(path for path in tracked if _forbidden(path)),
              'historyChecked': history}
    if history:
        # rev-list covers all reachable refs, including tags and remote branches.
        # The path log also catches aliases when one blob was moved between paths;
        # rev-list --objects by itself prints only one name for a shared blob.
        count = _git(repository, 'rev-list', '--count', '--all').strip()
        paths = set(filter(None, _git(repository, 'log', '--all', '--format=',
                                     '--name-only', '--no-renames', '-z').split('\0')))
        report['reachableCommits'] = int(count)
        report['forbiddenHistoricalPaths'] = sorted(path for path in paths if _forbidden(path))
    report['ok'] = not report['forbiddenTrackedPaths'] and not report.get('forbiddenHistoricalPaths')
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=ROOT, help='Repository to inspect')
    parser.add_argument('--history', action='store_true', help='Also inspect all reachable history (branches and tags)')
    args = parser.parse_args(argv)
    try:
        report = audit_repository(args.repo, args.history)
    except (OSError, subprocess.CalledProcessError):
        parser.exit(2, 'error: could not inspect the Git repository\n')
    print(json.dumps(report, indent=2))
    return 0 if report['ok'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
