#!/usr/bin/env python3
"""Fetch or copy the frozen NYC sources, verify their hashes, then restore locally.

The default source is the external GitHub Release in data/nyc-raw-snapshot.json.
For a private repository, set GITHUB_TOKEN in the environment. --url supports a
shared-cloud copy with identical bytes; --archive uses an already downloaded ZIP.
Nothing is committed and the web app does not need this analysis-only download.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
import zipfile

from restore_nyc_raw import (CHUNK, DEFAULT_MANIFEST, ROOT, SnapshotError,
                             _manifest, _matches, restore_snapshot)


class _SafeRedirect(HTTPRedirectHandler):
    """Do not forward a GitHub credential to an asset CDN or a different host."""
    def redirect_request(self, request, fp, code, message, headers, newurl):
        redirected = super().redirect_request(request, fp, code, message, headers, newurl)
        if redirected is not None and urlsplit(request.full_url).netloc != urlsplit(newurl).netloc:
            redirected.remove_header('Authorization')
        return redirected


def _open(url, token=None, accept='application/octet-stream'):
    parsed = urlsplit(url)
    if parsed.username or parsed.password:
        raise SnapshotError('Use an environment token, not credentials embedded in a URL')
    if parsed.scheme != 'https' and not (parsed.scheme == 'http' and parsed.hostname in ('localhost', '127.0.0.1', '::1')):
        raise SnapshotError('Source URL must use HTTPS')
    headers = {'Accept': accept, 'User-Agent': 'Foodprint-NYC-source-fetch/1'}
    if token:
        if parsed.hostname != 'api.github.com':
            raise SnapshotError('GitHub token may only be sent to api.github.com')
        headers['Authorization'] = 'Bearer ' + token
    try:
        return build_opener(_SafeRedirect()).open(Request(url, headers=headers), timeout=90)
    except HTTPError as error:
        raise SnapshotError(f'Source download returned HTTP {error.code}; check release access, GITHUB_TOKEN, or use --archive/--url') from None
    except (URLError, TimeoutError, OSError):
        # Do not echo an expiring cloud URL, query string, or credentials.
        raise SnapshotError('Source download failed; check network/access or use --archive') from None


def _release_url(document, token=None):
    release = document.get('release', {})
    parsed = urlsplit(release.get('htmlUrl', ''))
    parts = parsed.path.strip('/').split('/')
    if parsed.hostname != 'github.com' or len(parts) != 5 or parts[2:4] != ['releases', 'tag']:
        raise SnapshotError('Manifest does not identify a GitHub release')
    owner, repository = parts[:2]
    tag, asset = release.get('tag'), release.get('assetName')
    if not isinstance(tag, str) or not tag or not isinstance(asset, str) or not asset:
        raise SnapshotError('Manifest release tag or asset name is missing')
    if not token:
        return f'https://github.com/{owner}/{repository}/releases/download/{quote(tag, safe="")}/{quote(asset, safe="")}', None
    api = f'https://api.github.com/repos/{owner}/{repository}/releases/tags/{quote(tag, safe="")}'
    with _open(api, token, 'application/vnd.github+json') as response:
        metadata = json.load(response)
    matches = [row for row in metadata.get('assets', []) if row.get('name') == asset]
    if len(matches) != 1 or not isinstance(matches[0].get('id'), int):
        raise SnapshotError('Frozen archive was not found in the release assets')
    return f'https://api.github.com/repos/{owner}/{repository}/releases/assets/{matches[0]["id"]}', token


def fetch_archive(url, destination, binding, token=None):
    """Stream into an ignored cache; publish only a complete checksum match."""
    destination = Path(destination)
    if destination.is_symlink():
        raise SnapshotError('Archive cache must not be a symlink')
    if destination.exists():
        if _matches(destination, binding):
            return destination, True
        raise SnapshotError('Existing cached archive differs; remove it or choose another --cache-dir')
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with _open(url, token) as response:
            with tempfile.NamedTemporaryFile(dir=destination.parent, prefix=destination.name+'.', suffix='.part', delete=False) as output:
                temporary = Path(output.name)
                digest, size = hashlib.sha256(), 0
                for chunk in iter(lambda: response.read(CHUNK), b''):
                    size += len(chunk)
                    if size > binding[0]:
                        raise SnapshotError('Downloaded archive exceeds the manifest size')
                    output.write(chunk)
                    digest.update(chunk)
                output.flush()
                os.fsync(output.fileno())
        if (size, digest.hexdigest()) != binding:
            raise SnapshotError('Downloaded archive size or SHA-256 differs from the manifest')
        try:
            os.link(temporary, destination)
        except FileExistsError:
            if not _matches(destination, binding):
                raise SnapshotError('Archive cache changed during download; refusing to overwrite')
        return destination, False
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def fetch_snapshot(manifest_path=DEFAULT_MANIFEST, root=ROOT, archive=None,
                   url=None, cache_dir=None, verify_only=False, token=None):
    binding, _ = _manifest(manifest_path)
    document = json.loads(Path(manifest_path).read_text(encoding='utf-8'))
    reused = False
    if archive is None:
        cache = Path(cache_dir) if cache_dir else Path(root) / 'data-cache/nyc/raw-snapshot'
        name = document.get('archive', {}).get('fileName')
        if not isinstance(name, str) or Path(name).name != name or name in ('.', '..'):
            raise SnapshotError('Manifest archive filename is invalid')
        archive = cache / name
        # A verified cache can be used offline, without resolving private release metadata.
        if archive.exists() and not archive.is_symlink() and _matches(archive, binding):
            reused = True
        else:
            download_token = None
            if url is None:
                url, download_token = _release_url(document, token)
            archive, reused = fetch_archive(url, archive, binding, download_token)
    report = restore_snapshot(archive, manifest_path, root, verify_only)
    return {**report, 'cachedArchive': reused, 'archive': str(Path(archive).resolve())}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--archive', type=Path, help='Use a local frozen ZIP instead of downloading')
    source.add_argument('--url', help='Accessible shared-cloud copy of the same frozen ZIP')
    parser.add_argument('--manifest', type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--cache-dir', type=Path, help='Local archive cache; default: data-cache/nyc/raw-snapshot')
    parser.add_argument('--verify-only', action='store_true', help='Verify the archive without extracting raw files')
    args = parser.parse_args(argv)
    try:
        report = fetch_snapshot(args.manifest, args.root, args.archive, args.url,
                                args.cache_dir, args.verify_only, os.environ.get('GITHUB_TOKEN'))
    except (OSError, ValueError, RuntimeError, zipfile.BadZipFile) as error:
        parser.exit(1, f'error: {error}\n')
    print(json.dumps(report, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
