#!/usr/bin/env python3
"""Verify or restore a downloaded frozen NYC raw-data ZIP without network access.

The external manifest binds the archive and every original file. Existing matching
files are left alone; differing files, unsafe paths and incomplete archives abort
before any destination is created. Use scripts/fetch_nyc_raw.py to download the
external snapshot automatically, or pass an already downloaded ZIP to this script.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / 'data/nyc-raw-snapshot.json'
CHUNK = 8 * 1024 * 1024


class SnapshotError(ValueError):
    """The snapshot or destination does not match its declared contract."""


def _hash(stream):
    digest = hashlib.sha256()
    size = 0
    for chunk in iter(lambda: stream.read(CHUNK), b''):
        digest.update(chunk)
        size += len(chunk)
    return size, digest.hexdigest()


def _path(value):
    if not isinstance(value, str) or '\\' in value or '\x00' in value:
        raise SnapshotError(f'Unsafe snapshot path: {value!r}')
    parts = PurePosixPath(value).parts
    if (len(parts) < 4 or parts[:3] != ('data', 'raw', 'nyc')
            or any(p in ('.', '..') or ':' in p for p in parts)
            or '/'.join(parts) != value):
        raise SnapshotError(f'Unsafe snapshot path: {value!r}')
    return value


def _binding(value, name):
    if not isinstance(value, dict):
        raise SnapshotError(f'Missing {name} size and SHA-256')
    size, sha = value.get('bytes'), value.get('sha256')
    if (not isinstance(size, int) or isinstance(size, bool) or size < 0
            or not isinstance(sha, str) or not re.fullmatch('[0-9a-fA-F]{64}', sha)):
        raise SnapshotError(f'Invalid {name} size or SHA-256')
    return size, sha.lower()


def _manifest(path):
    document = json.loads(Path(path).read_text(encoding='utf-8'))
    if (not isinstance(document, dict) or isinstance(document.get('schemaVersion'), bool)
            or document.get('schemaVersion') != 1):
        raise SnapshotError('Unsupported raw snapshot manifest schema')
    archive_binding = _binding(document.get('archive'), 'archive')
    rows = document.get('files')
    if not isinstance(rows, list) or not rows:
        raise SnapshotError('Manifest must list the complete snapshot files')
    files = {}
    for row in rows:
        if not isinstance(row, dict):
            raise SnapshotError('Invalid manifest file record')
        name = _path(row.get('path'))
        if name in files:
            raise SnapshotError(f'Duplicate manifest path: {name}')
        files[name] = _binding(row, name)
    for name in files:
        if any(str(parent) in files for parent in PurePosixPath(name).parents):
            raise SnapshotError(f'Manifest file is also a parent directory: {name}')
    return archive_binding, files


def _verify_members(archive, files):
    members = {}
    for member in archive.infolist():
        _path(member.orig_filename)
        name = _path(member.filename)
        if name in members:
            raise SnapshotError(f'Duplicate archive member: {name}')
        mode = stat.S_IFMT(member.external_attr >> 16)
        if member.is_dir() or mode not in (0, stat.S_IFREG):
            raise SnapshotError(f'Archive member is not a regular file: {name}')
        members[name] = member
    missing, unexpected = set(files) - set(members), set(members) - set(files)
    if missing or unexpected:
        raise SnapshotError(f'Archive file set differs: missing={sorted(missing)}, unexpected={sorted(unexpected)}')
    for name, binding in files.items():
        if members[name].file_size != binding[0]:
            raise SnapshotError(f'Archive member size differs: {name}')
        with archive.open(members[name]) as stream:
            if _hash(stream) != binding:
                raise SnapshotError(f'Archive member checksum differs: {name}')


def _destination(root, name):
    """Refuse symlinks and file ancestors even if a link points inside the root."""
    path = root
    for part in PurePosixPath(name).parts:
        if path.exists() and not path.is_dir():
            raise SnapshotError(f'Destination parent is not a directory: {path}')
        path /= part
        if path.is_symlink():
            raise SnapshotError(f'Destination contains a symlink: {path}')
    if path.exists() and not path.is_file():
        raise SnapshotError(f'Destination is not a regular file: {path}')
    return path


def _matches(path, binding):
    if not path.exists():
        return False
    if path.stat().st_size != binding[0]:
        return False
    with path.open('rb') as stream:
        return _hash(stream) == binding


def restore_snapshot(archive_path, manifest_path=DEFAULT_MANIFEST, root=ROOT, verify_only=False):
    """Validate the whole ZIP, then restore missing files without overwriting any."""
    archive_binding, files = _manifest(manifest_path)
    archive_path = Path(archive_path)
    root = Path(root).resolve()
    restored = skipped = 0
    with archive_path.open('rb') as source:
        if _hash(source) != archive_binding:
            raise SnapshotError('Archive size or SHA-256 differs from the snapshot manifest')
        source.seek(0)
        with zipfile.ZipFile(source) as archive:
            _verify_members(archive, files)
            if not verify_only:
                pending = []
                # Complete preflight before mkdir, .part creation or restoration.
                for name, binding in files.items():
                    path = _destination(root, name)
                    if path.exists():
                        if not _matches(path, binding):
                            raise SnapshotError(f'Existing file differs; refusing to overwrite: {path}')
                        skipped += 1
                    else:
                        pending.append((name, binding))
                for name, binding in pending:
                    path = _destination(root, name)
                    path.parent.mkdir(parents=True, exist_ok=True)
                    _destination(root, name)
                    temporary = None
                    try:
                        with tempfile.NamedTemporaryFile(dir=path.parent, prefix=path.name+'.',
                                                         suffix='.part', delete=False) as output:
                            temporary = Path(output.name)
                            with archive.open(name) as stream:
                                for chunk in iter(lambda: stream.read(CHUNK), b''):
                                    output.write(chunk)
                            output.flush()
                            os.fsync(output.fileno())
                        if not _matches(temporary, binding):
                            raise SnapshotError(f'Archive member changed during restore: {name}')
                        try:
                            # Hard-link publication is atomic and cannot replace a
                            # file created by another process after the preflight.
                            os.link(temporary, path)
                            restored += 1
                        except FileExistsError:
                            _destination(root, name)
                            if not _matches(path, binding):
                                raise SnapshotError(f'File appeared during restore; refusing to overwrite: {path}')
                            skipped += 1
                    finally:
                        if temporary is not None:
                            temporary.unlink(missing_ok=True)
    return {'verified': True, 'files': len(files), 'bytes': sum(n for n, _ in files.values()),
            'restored': restored, 'alreadyPresent': skipped, 'verifyOnly': verify_only}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path, help='Local downloaded snapshot ZIP')
    parser.add_argument('--manifest', type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument('--root', type=Path, default=ROOT, help='Destination repository root')
    parser.add_argument('--verify-only', action='store_true', help='Verify archive without writing any files')
    args = parser.parse_args(argv)
    try:
        report = restore_snapshot(args.archive, args.manifest, args.root, args.verify_only)
    except (OSError, ValueError, RuntimeError, zipfile.BadZipFile) as error:
        parser.exit(1, f'error: {error}\n')
    print(json.dumps(report, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
