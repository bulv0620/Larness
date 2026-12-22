# Stage 4 (157) curated baselines

These 22 PNGs are curated production-build references for the resource
workspace visual acceptance (`node scripts/visual-stage4.mjs`). They are a
selected subset of the local full visual matrix (`.artifacts/visual/157/screens`,
ignored by Git); the full matrix and prototype side-by-sides remain local
evidence. `manifest.json` records the exact SHA-256 hashes and sizes for every
committed file.

## Provenance

- Source archive: `.artifacts/visual/157/screens` captured by
  `node scripts/visual-stage4.mjs` against the production `apps/web/dist`
  bundle and the isolated real-server E2E fixture (temporary data dir, git
  repository, real PTY/process/preview fixtures, ports 3741/3740).
- Source commit: `1109ba203b79fedc7caa85f0dc13811d7da63ddf` plus the RES-7/RES-8
  acceptance working tree (uncommitted at capture), captured
  `2026-12-22T09:56:18.353Z`.
- Environment: macOS arm64, Node v24.22.2, pnpm 10.34.9, Playwright 1.65.0
  bundled Chromium, zh-CN / Asia/Shanghai, DPR 1, reduced motion, fixed client
  time `2026-12-22T10:00:00.000Z`. Mobile states use touch emulation with a
  fixed Android Chrome UA (so desktop/iPad-only editor affordances do not leak
  into Chromium mobile captures).
- Fixture sanitization: visible host/device names, local user absolute paths,
  terminal prompt user/host, and server-generated start/timeline timestamps are
  normalized in the captured DOM before screenshots; preview random origins are
  masked in the displayed address label. Live process ports/PIDs and shell
  output remain real fixture values.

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
9 frozen prototype side-by-sides and the integrity of both this manifest and
the historical stage 2 (155) regression baselines. These curated PNGs are
integrity-pinned references, not an automatic pixel-diff target for future
runs.

## Reproduce / update policy

1. Check out the recorded commit (or an equivalent clean review branch), install
   dependencies and build (`pnpm install --frozen-lockfile && pnpm build`).
2. Run `node scripts/visual-stage4.mjs` with isolated ports
   (`LARNESS_STAGE4_PORT=3741`, `LARNESS_STAGE4_PREVIEW_PORT=3740`); it writes
   `.artifacts/visual/157/` and refuses to report a full pass if the baseline
   manifest/files are missing or altered.
3. To refresh baselines after an approved intentional visual change, record the
   new commit/worktree/environment, copy the selected states and regenerate
   `manifest.json` hashes. Never silently overwrite committed baseline PNGs or
   historical stage 1–3 baselines.
