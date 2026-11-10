"""Exercise download, cache and restore using a tiny local HTTP snapshot."""
from contextlib import contextmanager
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.request import Request
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from fetch_nyc_raw import SnapshotError, _SafeRedirect, _release_url, fetch_snapshot


class FetchRawSnapshotTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.work = Path(self.temp.name)
        self.root = self.work / 'checkout'
        self.archive = self.work / 'snapshot.zip'
        self.payload = b'{"type":"FeatureCollection","features":[]}\n'
        self.member = 'data/raw/nyc/city.geojson'
        with zipfile.ZipFile(self.archive, 'w', zipfile.ZIP_DEFLATED) as archive:
            archive.writestr(self.member, self.payload)
        self.data = self.archive.read_bytes()
        self.document = {
            'schemaVersion': 1,
            'release': {'htmlUrl': 'https://github.com/example/course/releases/tag/frozen',
                        'tag': 'frozen', 'assetName': 'snapshot.zip'},
            'archive': {'fileName': 'snapshot.zip', 'bytes': len(self.data),
                        'sha256': hashlib.sha256(self.data).hexdigest()},
            'files': [{'path': self.member, 'bytes': len(self.payload),
                       'sha256': hashlib.sha256(self.payload).hexdigest()}]}
        self.manifest = self.work / 'manifest.json'
        self.manifest.write_text(json.dumps(self.document))
        self.requests = []

    @contextmanager
    def server(self, data):
        requests = self.requests

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                requests.append(self.path)
                self.send_response(200)
                self.end_headers()
                self.wfile.write(data)

            def log_message(self, *args):
                pass

        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/snapshot.zip'
        finally:
            server.shutdown()
            thread.join()
            server.server_close()

    def fetch(self, **kwargs):
        return fetch_snapshot(self.manifest, self.root, **kwargs)

    def test_download_restores_exact_inputs_then_reuses_cache_offline(self):
        with self.server(self.data) as url:
            first = self.fetch(url=url)
        self.assertEqual((self.root / self.member).read_bytes(), self.payload)
        self.assertEqual(first['restored'], 1)
        self.assertFalse(first['cachedArchive'])
        # No URL/auth lookup is needed when the pinned ZIP is cached.
        with patch('fetch_nyc_raw._open', side_effect=AssertionError('unexpected network')):
            second = self.fetch()
        self.assertTrue(second['cachedArchive'])
        self.assertEqual(second['alreadyPresent'], 1)
        self.assertEqual(len(self.requests), 1)

    def test_bad_hash_and_oversized_download_leave_no_raw_or_partial_file(self):
        for data in (b'x' * len(self.data), self.data + b'oversized'):
            with self.subTest(bytes=len(data)), self.server(data) as url:
                with self.assertRaises(SnapshotError):
                    self.fetch(url=url)
                self.assertFalse((self.root / 'data/raw').exists())
                self.assertEqual(list(self.root.rglob('*.part')), [])
                self.assertEqual(list(self.root.rglob('*.zip')), [])

    def test_local_copy_and_verify_only_need_no_network(self):
        with patch('fetch_nyc_raw._open', side_effect=AssertionError('unexpected network')):
            report = self.fetch(archive=self.archive, verify_only=True)
        self.assertTrue(report['verified'])
        self.assertFalse(self.root.exists())
        self.assertEqual(self.fetch(archive=self.archive)['restored'], 1)

    def test_private_release_resolves_named_asset_through_api(self):
        metadata = io.BytesIO(json.dumps({'assets': [{'id': 42, 'name': 'snapshot.zip'}]}).encode())
        with patch('fetch_nyc_raw._open', return_value=metadata) as request:
            url, token = _release_url(self.document, 'environment-only-token')
        self.assertEqual(url, 'https://api.github.com/repos/example/course/releases/assets/42')
        self.assertEqual(token, 'environment-only-token')
        self.assertEqual(request.call_args.args[0], 'https://api.github.com/repos/example/course/releases/tags/frozen')

    def test_cross_host_redirect_drops_authorization(self):
        request = Request('https://api.github.com/repos/example/course/releases/assets/42',
                          headers={'Authorization': 'Bearer secret'})
        redirected = _SafeRedirect().redirect_request(request, None, 302, 'Found', {},
                                                       'https://release-assets.githubusercontent.com/snapshot.zip')
        self.assertIsNone(redirected.get_header('Authorization'))


if __name__ == '__main__':
    unittest.main()
