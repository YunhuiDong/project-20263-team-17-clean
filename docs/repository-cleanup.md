# Local repository history cleanup

This cleanup was prepared in independent clones. **No push, force-push, remote branch/tag update, release modification or website deployment has been performed.** The everyday checkout and its local raw caches remain unchanged. The Overleaf project also remains unchanged; the updated five-page local paper and importable source bundle are ready for review before any cloud update.

The prepared result is `project-20263-team-17-clean`, alongside the everyday checkout. `project-20263-team-17-cleanup-work` retains the unfiltered working copy and ignored full analysis export for verification. Run normal website commands from the clean copy. Do not merge cleaned history back into an old clone.

## What was removed

`git-filter-repo` 2.47.0 ran on a fresh `git clone --no-local --no-hardlinks`:

```sh
git filter-repo --path data/raw/ --path data-cache/ --path public/data/ --invert-paths
```

All 41 historical raw-file paths were covered, including the deleted walking-network archive, Census/SNAP responses, provider metadata and cached reference responses. All earlier public datasets, including old LA/root data and obsolete NYC formats, were removed from every reachable local branch and the release tag. Only the optimized current derived runtime assets were then restored in a new local commit. Authored source code, paper artifacts, project requirements and other documentation history were retained; commits that changed only filtered data may disappear. Existing commit hashes change, as expected for a history rewrite. The old GitHub `main` was `5267ecf424cda3b68344b5ea32ea1fa04f275d43`; its filtered code-only counterpart is `6355499bbe4016c8f5a2e557e593839ec8c70b15`.

The release tag `nyc-data-2026-11-05` is locally remapped from `fb0a0790b6a43d2f43c6800c07ab393e8376cc2c` to `3f22701d8031cde28c82521dee3bee6123ca92ba`. The original release archive is an external asset, not a Git blob; it was neither deleted nor changed. Manifest provenance retains its original study commit identifier. The old merged `fix/nyc-short-budget-routes` branch had no unique unmerged work; its cleaned local replacement points to the new main so that the old branch cannot keep data reachable. No old remote-tracking ref is retained in the clean copy. Its push remote is intentionally not configured.

## Checks

```sh
python3 scripts/check_repository_data.py
python3 scripts/check_repository_data.py --history
npm ci
npm test
python3 scripts/validate_nyc_exports.py
python3 scripts/audit_route_coverage.py
npm run build
```

The history guard inspects every reachable branch and tag, including paths deleted from the current tree. It is a path policy; source provenance still requires review. Full raw-source integration tests require the externally fetched snapshot and are deliberately opt-in. No raw download is needed to run the app or the normal web validation.

An additional fresh full clone (no shallow/filter flags, dependencies or build files) is used to measure the final footprint. See [validation/repository-cleanup.json](nyc/validation/repository-cleanup.json) for exact verification results and sizes. Remaining Git content includes the optimized runtime dataset and authored historical artifacts; this is not a repository with only source code.

## Before a future remote replacement

Publication is a separate action requiring the user's instruction. First coordinate a team push freeze and confirm no remote commits arrived after the audited hashes. Back up any teammate work outside the repository; do not push from the everyday or unfiltered work clone. A normal push cannot replace the old history. Updating only `main` also leaves old blobs reachable through the fix branch or tag.

When explicitly approved, use the clean clone to replace `main`, remap or retire the merged fix branch, and remap the release tag together, using explicit leases against the audited old hashes. Repository protection may require an owner to allow that operation. Do not copy an unrestricted `git push --force --all` command into an old checkout. Keep the external raw ZIP asset and its checksum unchanged. Then verify a fresh GitHub clone and the GitHub Pages workflow; server-side PR/cached refs may require separate owner/GitHub support handling if they keep old objects accessible.

After publication, each teammate should preserve any uncommitted work, retire the old local copy, and clone again. Do not pull/merge or push old history back in. Existing raw inputs can be copied into the new ignored `data/raw/` directory after cloning, or fetched with `scripts/fetch_nyc_raw.py`.
