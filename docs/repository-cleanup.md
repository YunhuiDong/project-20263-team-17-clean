# Local repository history cleanup

The cleanup was published to GitHub on 9 November 2026 (Los Angeles; 10 November UTC), after checking that no teammate commits had arrived. An atomic push with explicit expected old SHAs replaced `main`, `fix/nyc-short-budget-routes`, and `nyc-data-2026-11-05` together. Both branches initially moved to `36eefa1`; the tag moved to `3f22701`. Subsequent documentation commits advance the two branches normally. The everyday checkout and its local raw caches remain unchanged and must not be used to push old history back. Overleaf remains unchanged; the revised five-page local PDF and importable source bundle are available for review.

A fresh full GitHub clone at the publication commit measured **309.87 MiB** including `.git` (**97.64 MiB**), before dependencies or builds. All branch/tag history checks passed and all 41 known raw blob IDs were absent from reachable objects. The normal clone contains optimized runtime assets; it does not contain the external raw archive. The older [prepublication receipt](nyc/validation/repository-cleanup.json) is a dated local preparation record, not the current remote status.

**GitHub PR boundary:** the merged [PR #1](https://github.com/DSCI-554/project-20263-team-17/pull/1) still has GitHub-managed `refs/pull/1/head` pointing to the old `1ebeb06` ancestry. This namespace is read-only and is not fetched by a normal clone. Therefore branch/tag cleanup and the smaller normal clone are verified, but this is not a claim that every GitHub internal reference or cached object has been purged. GitHub documents that maintainers cannot write PR refs and that Support does not remove non-sensitive data under its sensitive-data process: [PR refs](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/checking-out-pull-requests-locally), [removal limits](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). Do not recreate or delete the course repository to work around this without the owner's and instructor's agreement.

The maintained local checkout is `project-20263-team-17-clean`, alongside the retired everyday checkout. `project-20263-team-17-cleanup-work` retains the unfiltered working copy and ignored full analysis export for verification. Run normal website commands from the clean copy. Do not merge cleaned history back into an old clone.

## What was removed

`git-filter-repo` 2.47.0 ran on a fresh `git clone --no-local --no-hardlinks`:

```sh
git filter-repo --path data/raw/ --path data-cache/ --path public/data/ --invert-paths
```

All 41 historical raw-file paths were covered, including the deleted walking-network archive, Census/SNAP responses, provider metadata and cached reference responses. All earlier public datasets, including old LA/root data and obsolete NYC formats, were removed from every reachable local branch and the release tag. Only the optimized current derived runtime assets were then restored in a new local commit. Authored source code, paper artifacts, project requirements and other documentation history were retained; commits that changed only filtered data may disappear. Existing commit hashes change, as expected for a history rewrite. The old GitHub `main` was `5267ecf424cda3b68344b5ea32ea1fa04f275d43`; its filtered code-only counterpart is `6355499bbe4016c8f5a2e557e593839ec8c70b15`.

The release tag `nyc-data-2026-11-05` is locally remapped from `fb0a0790b6a43d2f43c6800c07ab393e8376cc2c` to `3f22701d8031cde28c82521dee3bee6123ca92ba`. The original release archive is an external asset, not a Git blob; it was neither deleted nor changed. Manifest provenance retains its original study commit identifier. The old merged `fix/nyc-short-budget-routes` branch had no unique unmerged work; its cleaned local replacement points to the new main so that the old branch cannot keep data reachable. No old remote-tracking ref is retained in the clean copy. Its `origin` now points to the course repository, with the cleaned branch history.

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

## Procedure used for the coordinated replacement

Publication was explicitly authorized by the user; the following remains the procedure for any future rewrite. First coordinate a team push freeze and confirm no remote commits arrived after the audited hashes. Back up any teammate work outside the repository; do not push from the everyday or unfiltered work clone. A normal push cannot replace the old history. Updating only `main` also leaves old blobs reachable through the fix branch or tag.

For an explicitly approved rewrite, use the clean clone to replace `main`, remap or retire the merged fix branch, and remap the release tag together, using explicit leases against the audited old hashes. Repository protection may require an owner to allow that operation. Do not copy an unrestricted `git push --force --all` command into an old checkout. Keep the external raw ZIP asset and its checksum unchanged. Then verify a fresh GitHub clone and the GitHub Pages workflow; GitHub-managed PR refs require separate consideration and are outside ordinary branch/tag pushes; see the confirmed boundary above.

Each teammate should now preserve any uncommitted work, retire the old local copy, and clone again. Do not pull/merge or push old history back in. Existing raw inputs can be copied into the new ignored `data/raw/` directory after cloning, or fetched with `scripts/fetch_nyc_raw.py`.
