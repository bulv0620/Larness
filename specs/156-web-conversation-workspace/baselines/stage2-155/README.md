# Stage 2 (155) curated regression baselines

These eight PNGs are the previous-stage pixel regression references used by
`node scripts/visual-stage3.mjs`. They are copied unchanged from the 155
NAV-10 review-d visual archive; only the eight regression states listed in
`manifest.json` are kept in Git (the rest of the batch evidence stays in
`.artifacts/` and is ignored).

## Provenance

- Source archive: `.artifacts/visual/155/archive-89782af0/review-d/screens`
- Source manifest: `.artifacts/visual/155/archive-89782af0/review-d/manifest.json`
- Manifest commit / worktree: `ddd1801a2437f677e7e11a3e02f931ddf3dddeaf` + NAV-10 acceptance working tree (uncommitted at capture), captured 2026-12-21T05:39:15.829Z
- Environment: macOS arm64, Node v24.22.2, pnpm 10.34.9, Playwright 1.65.0, Chromium 158.0.8127.18, zh-CN / Asia/Shanghai, DPR 1, reduced-motion, fixed time 2026-12-20T10:00:00.000Z
- Exact file hashes and sizes: `manifest.json` (all eight must match before the gate accepts the baseline)

## Reproducible / migratable preparation

The baselines must never be produced from the current stage-3 output. To
re-create them on another machine from traceable repository history:

1. Create an isolated worktree of the last clean stage-2 implementation
   (`git worktree add --detach <tmp-dir> 7aa15527`; `7aa15527` is the stage-3
   launch baseline and contains the complete 155 implementation and
   `scripts/visual-stage2.mjs`).
2. In that worktree install dependencies from the lockfile and build the web
   app (`pnpm install --frozen-lockfile && pnpm --filter @larness/web build`).
3. Run the stage-2 harness once per selected id with the same fixed environment,
   for example:
   `node scripts/visual-stage2.mjs --skip-build --only mx-settings-home-1440x900-light`
   (the script writes `.artifacts/visual/155/review-d/screens/<id>.png` and a
   manifest; use a separate local evidence directory or copy only the eight
   ids).
4. Copy the eight selected PNGs and regenerate `manifest.json` with their
   SHA-256 hashes, source commit/worktree and environment. Keep the files
   unchanged in Git and remove the temporary worktree afterwards.

The full gate verifies the exact expected state-id set, all six original
prototype comparisons plus the 64px-rail same-state comparison, all eight
baseline files and hashes, and refuses to report a complete pass when any
baseline is missing. Local `--only` runs are explicitly marked as partial.
