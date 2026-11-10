"""Real temporary repositories exercise index and all-ref history policy."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from check_repository_data import audit_repository


class RepositoryDataGuardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.git('init', '-q')
        self.git('config', 'user.name', 'Fixture')
        self.git('config', 'user.email', 'fixture@example.invalid')

    def git(self, *arguments):
        return subprocess.run(['git', '-C', str(self.root), *arguments], check=True,
                              text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE).stdout

    def add(self, name, content='fixture\n'):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)
        self.git('add', name)

    def test_processed_assets_and_ignored_untracked_raw_are_allowed(self):
        self.add('public/data/nyc/atlas.json', '{"derived":true}\n')
        self.add('.gitignore', 'data/raw/\ndata-cache/\n')
        local = self.root / 'data/raw/nyc/source.json'
        local.parent.mkdir(parents=True)
        local.write_text('{"downloaded":true}\n')
        report = audit_repository(self.root)
        self.assertTrue(report['ok'])
        self.assertEqual(report['trackedFiles'], 2)

    def test_index_rejects_raw_cache_and_known_source_suffixes_anywhere(self):
        names = ['data/raw/nyc/source.json', 'data-cache/nyc/full-export/base.json',
                 'downloads/new-york.osm.pbf', 'legacy/walking_network.osm.json.gz']
        for name in names:
            self.add(name)
        report = audit_repository(self.root)
        self.assertFalse(report['ok'])
        self.assertEqual(report['forbiddenTrackedPaths'], sorted(names))
        # Inspecting does not change the index, worktree, refs or history.
        self.assertEqual(self.git('ls-files').splitlines(), sorted(names))

    def test_history_detects_deleted_raw_and_reachable_old_tag(self):
        self.add('data/raw/nyc/source.json')
        self.git('commit', '-qm', 'old raw source')
        self.git('tag', 'old-source-snapshot')
        original = self.git('branch', '--show-current').strip()
        self.git('checkout', '--orphan', 'clean')
        self.git('read-tree', '--empty')
        self.git('branch', '-D', original)
        self.add('public/data/nyc/atlas.json', '{"derived":true}\n')
        self.git('commit', '-qm', 'clean tree')
        self.assertTrue(audit_repository(self.root)['ok'])
        report = audit_repository(self.root, history=True)
        self.assertFalse(report['ok'])
        self.assertIn('data/raw/nyc/source.json', report['forbiddenHistoricalPaths'])
        self.assertEqual(report['reachableCommits'], 2)

    def test_history_catches_raw_alias_even_when_blob_is_reused(self):
        self.add('public/data/nyc/atlas.json', 'identical bytes\n')
        self.git('commit', '-qm', 'derived fixture')
        self.add('data/raw/nyc/old.json', 'identical bytes\n')
        self.git('commit', '-qm', 'same blob under forbidden path')
        self.git('rm', 'data/raw/nyc/old.json')
        self.git('commit', '-qm', 'remove forbidden alias')
        self.assertTrue(audit_repository(self.root)['ok'])
        self.assertEqual(audit_repository(self.root, True)['forbiddenHistoricalPaths'],
                         ['data/raw/nyc/old.json'])

    def test_cli_fails_with_machine_readable_report(self):
        self.add('data/raw/nyc/source.json')
        script = Path(__file__).resolve().parents[1] / 'scripts/check_repository_data.py'
        result = subprocess.run([sys.executable, str(script), '--repo', str(self.root)],
                                text=True, capture_output=True)
        self.assertEqual(result.returncode, 1)
        self.assertFalse(json.loads(result.stdout)['ok'])


if __name__ == '__main__':
    unittest.main()
