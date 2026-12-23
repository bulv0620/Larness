# Stage 4 (157) curated baselines · v2

These 22 PNGs are the current curated production-build references for the
resource workspace visual acceptance (`node scripts/visual-stage4.mjs`). They
replace the read-only historical `../stage4/` (v1) directory, which is kept
untouched per the committed-baseline rule. `manifest.json` records the exact
SHA-256 hashes and sizes for every committed file plus reproducible provenance.

## Provenance (stage4-v2)

- **Source commit**: `7f074824f74cb87f08613b5787ce43c70f4c659b` (clean working
  tree; `git status --porcelain=v1 --untracked-files=all` SHA-256 =
  `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`, i.e.
  empty).
- **Branch**: `task/157-web-resources`.
- **Captured at**: `2026-12-23T00:56:00.745Z` by a full rerun of
  `node scripts/visual-stage4.mjs` from that clean commit against the
  production `apps/web/dist` bundle and isolated real-server E2E fixture
  (temporary data dir, git repository, real PTY/process/preview fixtures,
  ports 3741/3740).
- **Source archive**: `.artifacts/visual/157/screens` and
  `.artifacts/visual/157/manifest.json` (local, Git-ignored; 77/77 states
  double-hash stable, 0 geometry/touch/contrast failures, 9/9
  frozen-prototype side-by-sides, 8 historical stage 2 baseline samples
  verified, 0 secret-scan hits). Every committed PNG in this directory is
  byte-identical to the corresponding file in that fresh clean rerun archive
  and to the earlier pre-rerun capture; service states were re-run twice and
  matched across runs after fixture normalization.
- **Evidence correction**: the earlier capture at `e8fa474de30bcf2c452bf055c3795c146978348b`
  was recorded in `.artifacts/reports/157/pre-rerun-visual-manifest.json` with
  `worktree.clean=false` and `statusSha256=8722c1b70084af84de38c8c69b6b258db434964b61f39d5d7f1b1b653dca1d9a`
  because baseline files had been written into the working tree during
  capture. That dirty evidence is superseded by the clean rerun above for the
  same 22 screens; the historical `../stage4/` (v1) directory remains
  untouched.
- **Environment**: macOS arm64 (darwin), Node v24.22.2, pnpm 10.34.9,
  Playwright 1.65.0 bundled Chromium, zh-CN / Asia/Shanghai, DPR 1, reduced
  motion, fixed client time `2026-12-22T10:00:00.000Z`. Mobile states use touch
  emulation with a fixed Android Chrome UA.
- **Fixture sanitization**: visible host/device names, local user absolute
  paths, temporary fixture paths, terminal prompt user/host, service fixture
  ports/PIDs, and server-generated start/timeline timestamps are normalized in
  the captured DOM before screenshots; preview random origins are masked in the
  displayed address label. Shell output remains real fixture output.
- **Legacy field cleanup**: v1's `sourceManifestSha256` referenced a local
  uncommitted manifest that no longer exists and is not carried forward. The
  manifest no longer contains `sourceManifestCommit`/`sourceManifestSha256`;
  the gate validates the `provenance` object instead.

## Selected states

The subset covers desktop split/narrow/compact/full-width light and dark,
files/editor/conflict, Git diff/history, dark terminal, service list, isolated
preview live/error, mobile files/git/terminal/services/open-views/safe-area,
and representative stage 1–3 regressions:

- `layout-1440x900-{light,dark}` · `layout-1024x768-light` ·
  `layout-768x1024-light` · `layout-fullwidth-1440x900-dark`
- `files-editor-1440x900-light` · `conflict-1440x900-light`
- `git-diff-1440x900-light` · `git-history-1440x900-dark`
- `terminal-running-1440x900-dark`
- `services-list-1440x900-light`
- `preview-live-1440x900-light` · `preview-error-1440x900-light`
- `layout-390x844-{light,dark}` · `mobile-git-changes-390x844-light` ·
  `mobile-terminal-390x844-dark` · `mobile-services-390x844-dark` ·
  `mobile-open-views-390x844-light` · `mobile-safe-area-390x844-light`
- `reg-new-chat-1440x900-light` · `reg-mobile-settings-390x844-light`

The complete expected state set is `../stage4-expected-states.json` (77 ids).
The gate verifies the exact state set, double-capture SHA-256 stability, DOM
geometry, 44px mobile touch targets, contrast, preview isolation, secret scan,
9 frozen prototype side-by-sides, this manifest's exact 22 curated baseline ID
set and file hashes/provenance (including `clean=true` requiring
`statusSha256 = sha256("")`, sourceCommit existence and ancestor
relationship, and cross-checking `.artifacts/visual/157/manifest.json`
commit/worktree when present) and the integrity of the historical stage 2
(155) regression baselines. These curated PNGs are integrity-pinned
references, not an automatic pixel-diff target for future runs.

## Reproduce / update policy

1. Check out the recorded `provenance.sourceCommit` (or an equivalent clean
   commit) in a clean worktree, install dependencies and build
   (`pnpm install --frozen-lockfile && pnpm build`).
2. Run `node scripts/visual-stage4.mjs` with isolated ports
   (`LARNESS_STAGE4_PORT=3741`, `LARNESS_STAGE4_PREVIEW_PORT=3740`); it writes
   `.artifacts/visual/157/` and verifies the baseline manifest/provenance.
3. To refresh baselines after an approved intentional visual change, create a
   **new versioned directory** (for example `../stage4-v3/`), record the new
   clean commit/worktree/environment, copy the selected states, regenerate the
   manifest hashes, update the gate constant/docs in the same change, and
   never overwrite `../stage4/` or this directory in place.
