# DS-7 · registration, pairing, access notices and auth exception states self-check

- Date: 2026-12-21
- Branch: `refactor/web-ui`
- 2026-12-21 收尾复采：按人类授权的文案精简（登录“欢迎使用 Larness”、注册/等待/配对码/创建文案与“如何注册？”分步帮助）重新执行 `node scripts/visual-auth.mjs --review-registration --skip-build`，覆盖本目录 76 张截图与 manifest（两次 SHA-256 一致、0 几何失败）。下方早期实现说明中的 `LOGIN_HELP_TEXT`/旧标题与旧截图仅作历史背景；当前文案、帮助入口与验收以 [acceptance §13](../acceptance.md#13-2026-12-21-独立审查后收尾调整) 与 [spec §9.1/§11](../spec.md#91-统一文案设计原则2026-12-21-收尾确认阶段-26-同样遵守) 为准。
- Executor: implementation agent (execution self-check; not human sign-off)
- Scope: full V3.2.1 UI mapping for R1–R9, A1–A4, S-18/S-19/S-20/S-24/S-26/S-27/S-28, `CODE_INVALID` inline `FieldError`, `RATE_LIMITED`/operation Toast, P1-04 entry/revocation component coverage, and real-Server `e2e-auth/auth-layout.spec.ts`.

## Implementation summary

- `AuthViews.tsx` now owns the registration-side views: `LoginActions`, `UnsupportedPasskeyDescription`, `WaitingCode`, `PairCodeForm` (Field + Input v321 + FieldError + focus restoration), `RegistrationErrorPanel`, `AuthParagraph`, `LOGIN_HELP_TEXT`, and `REGISTRATION_HELP_TEXT`.
- `AuthScreen.tsx` keeps the existing `Stage`, handlers, API calls/order, storage key `larness.pairing.request`, action lock/options-in-flight guards, polling, refresh behavior and `data-stage`/`data-auth-stage`/`data-request-id`/`#pair-code` hooks. `CODE_INVALID` now sets a local `codeError` rendered as `FieldError` under `#pair-code` (with `aria-invalid`/`aria-describedby`, input preserved/editable and refocused); `RATE_LIMITED` and other operation errors stay on the single v321 Toast. Editing the code clears the field error.
- Enrollment options load on entering/restoring the enrollment stage or via explicit Toast retry only; a successful options load clears the error Toast. `CHALLENGE_EXPIRED`/`PASSKEY_REGISTRATION_FAILED` leave the button in “正在准备…” disabled state until the user presses Toast “重试”; cancellation keeps the loaded registration and allows creating again without a new pairing request.
- R1/R2 use the shared centered shell with single 52px registration primary, help disclosure (`REGISTRATION_HELP_TEXT`), no login main and no automatic requests. R3 keeps 52px loading geometry; R4 renders 32/40 mono short code + expiry; R5 uses 52px/12px-radius mono 20/28 input; R8 uses the shared soft-shadow content panel with danger icon and explicit reapply/return action; S-28 uses the shared shell with no actions.
- A1–A4 retain `accessNoticeFor` classification and copy semantics in the shared shell (A1 inline mono `pnpm run tui`, A2 same-port localhost link).

## Visual evidence and geometry

- `evidence/ds-7/manifest.json`: 76 production-build states, each captured twice with identical SHA-256; 0 failures; no undeclared ded API/WS/external requests.
- R1: 320×568/390×844/1440×900 × light/dark + 390/1440 × system-light/system-dark; R1 help (R9): 320/390/1440 × light/dark; R2/R3/R4/R5/R6/R8: 320/390/1440 × light/dark; R7 preparing: 390/1440 × light/dark; R7 ready/creating: 390 × light/dark; A1–A4: 390/1440 × light/dark.
- Automated geometry asserts for every state: safe page/content colors, centered block width `min(vw−48,360)`, Logo 64/19/shadow, title 28/36/600 mt22, domain 15/22 mt6, actions mt36/gap8, primary button 52/radius15/16px, secondary 46/radius13/15.5px, help toggle 44 + panel 14/16/15 radius16, no horizontal overflow.
- R4: short code `123456` computed `font-family` mono, 32px/40px; no action buttons without credentials.
- R5/R6: code input height 52, radius 12, mono 20/28; label 13/18/500 left-aligned; R6 `aria-invalid="true"`, `aria-describedby` references `#pair-code-error`, error text “配对码不正确，剩余 4 次尝试”, gap 6px, 12.5/18 danger color, no message in Toast layer; R5 empty-submit disabled, no error/Toast.
- R7: preparing/creating buttons 52px, disabled/`aria-busy="true"`, loading spinner; ready button enabled.
- R8: panel content background, radius 16, padding 14/16/15, soft shadow, body 13.5/21, reapply 52px; no Toast.
- Side-by-side prototype comparisons (left frozen prototype, right formal page): `ds-7/side-by-side/r1-vs-proto-login-*.png` and `r9-vs-proto-help-*.png` for 390×844/1440×900 × light/dark.
- Auxiliary browser checks (same as Review 3, rerun on the DS-7 build): focus order login → register → help, 2px brand focus ring at 2px offset, closed help inert, simulated safe-area formula.

## Findings and fixes during DS-7 self-check

- Field/FormSelect v321 labels computed weight 400 because the DS-2 `.ds-type-caption` utility overrode Tailwind `font-medium`; switched both labels to `.ds-type-group-label` (13/18/500) matching the component spec.
- Pair-code input computed 16px instead of 20/28 because `.ds-type-input` overrode the Tailwind font-size utility, and padding/border made it 54px tall. Added `.ds-auth-code-input` (mono 20/28, unlayered over the utility) and explicit `h/min-h 52` with `py-0 px-3.5`; real-Server layout spec now verifies 52/12/20/28/mono.
- Invalid focused input showed the focus border token instead of danger; v321 `Input`/`Textarea` invalid styles now keep `focus-visible:border-ds-danger` while retaining the outer focus ring/halo (`packages/ui/src/form-controls.tsx`).
- Enrollment options effect only runs when entering the enrollment stage; previously `setRegistration(null)` after a challenge error re-triggered options automatically, conflicting with explicit Toast retry. Success clears the notice. Covered by `auth-states.test.tsx`.
- Added data attributes `data-auth-short-code` and `data-auth-error-panel` for deterministic geometry assertions.

## Tests

- `auth-states.test.tsx` (12): R1/R2 defaults + help; R3/R4; R5/R6 FieldError with preserved input/focus/aria/no Toast; RATE_LIMITED Toast; R7 preparing/ready/creating/cancel/retry; enrollment options failure/CHALLENGE_EXPIRED explicit retry; R8 structured panel/clear storage/explicit reapply; ENROLLMENT_EXPIRED→R8; HTTPS_REQUIRED Toast; S-28 fallback; P1-04 latest bootstrap (remaining credential vs last credential vs cross-RP vs candidate, no credential counts/other device/revocation details); pending session state shows no premature entry/error.
- Existing `auth-layout.test.tsx` (9), `auth-continuity.test.tsx` (6), `auth.test.tsx` (14) preserved and passing.
- `e2e-auth/auth-layout.spec.ts` (1, real Server + virtual authenticator): R1/R5/R6/L1 geometry, focus order/rings, explicit dark + system-dark theme, code input geometry, real `CODE_INVALID` inline FieldError, real enrollment/logout, 320/390/1440 no overflow, secret scan (pairing code/poll token absent from DOM/URL/cookies/storage; `larness.pairing.request` cleared, no `larness_session` in localStorage), cleanup via IPC.
- `pnpm check`: Web 113 files / 711 tests; Agent 80 passed + 1 skipped; Server 1383 passed + 15 skipped (one intermediate run hit existing `m2-poc` watcher timeout; full rerun green).
- `pnpm test:e2e:auth`: 28 passed (5.0m), including real `auth.spec.ts`, `startup.spec.ts` and new `auth-layout.spec.ts`.
- `--review-registration`: 76 stable states, 0 geometry failures.
- `--compare-baseline`: 58 old-page/legacy-component states, 0 pixel differences; old-auth historical baseline excluded.
- `pnpm --filter @larness/web build` passes (production targets rebuilt by visual script as well).

## Not verified in this task

- Real dual-source L3+L4 matrix (A/B independent RPs, candidate/disabled sources, same hostname different ports, cross-RP, partial/last credential revocation, source disable/re-enable) remains DS-8 gate work.
- Real iOS/Android devices, real Passkey dialogs, real soft keyboard/notch safe areas, screen readers and non-Chromium browsers remain unverified per Q13.
- Mock/prod E2E suites, full `pnpm build`, rollback drill, final M1–M3/C1 evidence and human Review 4 sign-off remain DS-8 scope.

## Conclusion

DS-7 execution self-check passed; proceed to DS-8 full acceptance. Review 4 remains pending human sign-off.
