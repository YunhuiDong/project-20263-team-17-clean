"""Offline restoration checks for the frozen source-data sharing contract."""
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest
import warnings
import zipfile
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from restore_nyc_raw import SnapshotError, restore_snapshot


class RawSnapshotTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.work = Path(self.temp.name)
        self.root = self.work / 'checkout'
        self.zip = self.work / 'snapshot.zip'
        self.manifest = self.work / 'manifest.json'
        self.payloads = {'data/raw/nyc/city.geojson': b'{"type":"FeatureCollection"}\n',
                         'data/raw/nyc/official-buildings/page-0000000.geojson': b'{"features":[]}\n'}

    def package(self, members=None, manifest_files=None):
        if members is None:
            members = list(self.payloads.items())
        with warnings.catch_warnings():
            warnings.simplefilter('ignore', UserWarning)
            with zipfile.ZipFile(self.zip, 'w', zipfile.ZIP_DEFLATED) as archive:
                for name, data in members:
                    archive.writestr(name, data)
        rows = [{'path': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(), 'kind': 'source'}
                for name, data in self.payloads.items()]
        document = {'schemaVersion': 1, 'release': {},
                    'archive': {'fileName': self.zip.name, 'bytes': self.zip.stat().st_size,
                                'sha256': hashlib.sha256(self.zip.read_bytes()).hexdigest()},
                    'files': rows if manifest_files is None else manifest_files}
        self.manifest.write_text(json.dumps(document))

    def restore(self, **kwargs):
        return restore_snapshot(self.zip, self.manifest, self.root, **kwargs)

    def test_restore_preserves_exact_bytes_and_is_idempotent(self):
        self.package()
        first = self.restore()
        self.assertEqual(first['restored'], 2)
        for name, data in self.payloads.items():
            self.assertEqual((self.root / name).read_bytes(), data)
        second = self.restore()
        self.assertEqual(second['restored'], 0)
        self.assertEqual(second['alreadyPresent'], 2)
        self.assertEqual(list(self.root.rglob('*.part')), [])

    def test_verify_only_checks_archive_without_creating_destination(self):
        self.package()
        self.assertTrue(self.restore(verify_only=True)['verified'])
        self.assertFalse(self.root.exists())

    def test_archive_tampering_is_rejected_before_any_writes(self):
        self.package()
        with self.zip.open('ab') as stream:
            stream.write(b'changed bytes')
        with self.assertRaisesRegex(SnapshotError, 'Archive size or SHA-256'):
            self.restore()
        self.assertFalse(self.root.exists())

    def test_later_bad_member_does_not_restore_an_earlier_valid_file(self):
        members = list(self.payloads.items())
        members[-1] = (members[-1][0], b'x' * len(members[-1][1]))
        self.package(members=members)
        with self.assertRaises(SnapshotError):
            self.restore()
        self.assertFalse(self.root.exists())

    def test_existing_conflict_prevents_all_restoration(self):
        self.package()
        last = self.root / list(self.payloads)[-1]
        last.parent.mkdir(parents=True)
        last.write_bytes(b'local edits to preserve')
        with self.assertRaisesRegex(SnapshotError, 'refusing to overwrite'):
            self.restore()
        self.assertEqual(last.read_bytes(), b'local edits to preserve')
        self.assertFalse((self.root / list(self.payloads)[0]).exists())
        self.assertEqual(list(self.root.rglob('*.part')), [])

    def test_file_created_after_preflight_is_never_overwritten(self):
        self.package()
        real_link = os.link
        created = []

        def concurrent_creation(source, destination):
            destination.write_bytes(b'another process wrote this')
            created.append(destination)
            return real_link(source, destination)

        with patch('restore_nyc_raw.os.link', side_effect=concurrent_creation):
            with self.assertRaisesRegex(SnapshotError, 'appeared during restore'):
                self.restore()
        self.assertEqual(len(created), 1)
        self.assertEqual(created[0].read_bytes(), b'another process wrote this')
        self.assertEqual(list(self.root.rglob('*.part')), [])

    def test_existing_matching_file_is_skipped_while_missing_file_restores(self):
        self.package()
        name = list(self.payloads)[0]
        existing = self.root / name
        existing.parent.mkdir(parents=True)
        existing.write_bytes(self.payloads[name])
        inode = existing.stat().st_ino
        result = self.restore()
        self.assertEqual((result['alreadyPresent'], result['restored']), (1, 1))
        self.assertEqual(existing.stat().st_ino, inode)

    def test_missing_and_unexpected_members_are_rejected(self):
        cases = [list(self.payloads.items())[:1],
                 list(self.payloads.items()) + [('data/raw/nyc/unexpected.txt', b'extra')]]
        for members in cases:
            with self.subTest(members=members):
                self.package(members=members)
                with self.assertRaisesRegex(SnapshotError, 'Archive file set differs'):
                    self.restore()
                self.assertFalse(self.root.exists())

    def test_duplicate_zip_entries_are_rejected(self):
        self.package(members=list(self.payloads.items()) * 2)
        with self.assertRaisesRegex(SnapshotError, 'Duplicate archive member'):
            self.restore()
        self.assertFalse(self.root.exists())

    def test_unsafe_paths_are_rejected_even_if_listed_in_manifest(self):
        names = ['/tmp/escape', '../escape', 'data/raw/nyc/../escape',
                 'data/raw/nyc//escape', 'data/raw/nyc/./escape',
                 'data\\raw\\nyc\\escape', 'C:/escape', 'docs/unexpected.txt']
        for name in names:
            with self.subTest(path=name):
                self.payloads = {name: b'unsafe'}
                self.package()
                with self.assertRaisesRegex(SnapshotError, 'Unsafe snapshot path'):
                    self.restore()
                self.assertFalse(self.root.exists())

    def test_duplicate_manifest_entries_are_rejected(self):
        name, data = next(iter(self.payloads.items()))
        row = {'path': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
        self.package(manifest_files=[row, row])
        with self.assertRaisesRegex(SnapshotError, 'Duplicate manifest path'):
            self.restore()

    def test_zip_symlink_is_rejected_without_following_target(self):
        name = list(self.payloads)[0]
        symlink = zipfile.ZipInfo(name)
        symlink.create_system = 3
        symlink.external_attr = (stat.S_IFLNK | 0o777) << 16
        self.package(members=[(symlink, self.payloads[name]), list(self.payloads.items())[1]])
        with self.assertRaisesRegex(SnapshotError, 'not a regular file'):
            self.restore()
        self.assertFalse(self.root.exists())

    def test_symlink_in_destination_is_rejected_without_outside_writes(self):
        self.package()
        outside = self.work / 'outside'
        outside.mkdir()
        (self.root / 'data/raw').mkdir(parents=True)
        try:
            (self.root / 'data/raw/nyc').symlink_to(outside, target_is_directory=True)
        except OSError as error:
            if getattr(error, 'winerror', None) == 1314:
                self.skipTest('Windows account cannot create symlinks (WinError 1314)')
            raise
        with self.assertRaisesRegex(SnapshotError, 'symlink'):
            self.restore()
        self.assertEqual(list(outside.iterdir()), [])

    def test_cli_verify_only_uses_explicit_manifest_and_returns_success(self):
        self.package()
        script = Path(__file__).resolve().parents[1] / 'scripts/restore_nyc_raw.py'
        result = subprocess.run([sys.executable, str(script), str(self.zip), '--manifest',
                                 str(self.manifest), '--root', str(self.root), '--verify-only'],
                                text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)['files'], 2)
        self.assertFalse(self.root.exists())


if __name__ == '__main__':
    unittest.main()
