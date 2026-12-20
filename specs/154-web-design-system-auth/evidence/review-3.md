# Review 3 · login/auth shell and exception states self-check

- Date: 2026-12-21
- Branch: `refactor/web-ui`
- Executor: implementation agent (execution self-check; not an independent human sign-off)
- Scope: DS-6 production auth shell, L1–L4 login states, S1 service error, A1–A4 access-notice shell, help disclosure, focus/keyboard/safe-area checks, and P1-01/Q15 continuity regressions.
- Evidence: [review-3/manifest.json](review-3/manifest.json), 72 stable production-build states with geometry assertions, plus [auxiliary browser checks](#auxiliary-browser-checks) and side-by-side images under `review-3/side-by-side/`.

## Visual matrix

| Group | States captured | Viewports / themes |
|---|---|---|
| L1 login default | `auth-l1-*` | 320×568, 390×844, 768×1024, 1024×768, 1280×800, 1440×900, 1920×1080 × light/dark; 390×844 and 1440×900 × system-light/system-dark |
| R9 help open | `auth-r9-*` | 320×568, 390×844, 1440×900 × light/dark |
| L2 login loading | `auth-l2-*` | 320×568, 390×844, 1440×900 × light/dark |
| L3 login failure Toast | `auth-l3-*` | 320×568, 390×844, 1440×900 × light/dark |
| L4 WebAuthn unsupported | `auth-l4-*` | 320×568, 390×844, 1440×900 × light/dark |
| S1 first-load service error | `auth-s1-*` | 320×568, 390×844, 1440×900 × light/dark |
| A1–A4 access notices | `auth-a1-*` … `auth-a4-*` | 320×568, 390×844, 1440×900 × light/dark |

- Every state was captured twice after a production `@larness/web` build with deterministic route mocks, fixed time, reduced motion, fixed locale/timezone/DPR and a guard that aborts undeclared `/api/*`, `/ws` or external requests; all 72 SHA-256 pairs matched and no undeclared request/WebSocket occurred.
- Reference side-by-side images (left: frozen prototype, right: formal V3.2.1 page):
  - `review-3/side-by-side/login-390x844-light.png`, `login-390x844-dark.png`
  - `review-3/side-by-side/login-1440x900-light.png`, `login-1440x900-dark.png`
  - `review-3/side-by-side/help-390x844-light.png`, `help-1440x900-light.png`

## Geometry checks (all 72 states passed)

- Page background `rgb(245, 246, 248)` light / `rgb(16, 17, 20)` dark; resolved theme matches `light/dark/system-light/system-dark`.
- Content block width `min(viewport − 48px, 360px)`: 272px at 320, 342px at 390, 360px at ≥768; horizontal center error ≤1px; `translateY(-3vh)` composing the centered short-content offset.
- Logo container 64×64, radius 19px, content background and auth-logo shadow; folded-page SVG 34×34.
- Title 28/36/600, margin-top 22px, tracking −0.025em; domain 15/22, margin-top 6px, secondary text; long domain/IPv6 wrapping class verified in component tests.
- Actions group margin-top 36px, row gap 8px; primary button 52px/radius 15px/16px text; secondary 46px/radius 13px/15.5px text.
- Help toggle 44px high, wrapper margin-top 10px; open panel padding `14px 16px 15px`, radius 16px, 13.5/21 body, soft shadow; closed panel `inert` + `aria-hidden="true"`.
- Loading primary keeps 52px height with disabled/`aria-busy` state; L3 Toast stays inside viewport; S1 has exactly one retry action; A1–A4 have no action buttons.
- No state exceeded `scrollWidth <= clientWidth + 1` at 320/390/1440.

## Auxiliary browser checks

- Focus order at 390×844: `使用 Passkey 登录` → `注册 Passkey` → `无法登录？`; each shows a 2px solid focus ring at 2px offset with color `rgb(71, 105, 178)`.
- Closed help panel is `aria-expanded="false"`, has `inert`, `aria-hidden="true"`; no hidden content focus stop.
- Simulated safe areas (`--ds-safe-top:47px`, `--ds-safe-bottom:34px`, `--ds-safe-left:12px`, `--ds-safe-right:14px`) at 390×844:
  - outer horizontal padding 12px/14px;
  - inner vertical padding 100.32px/75.32px (`47+28+3vh`, `34+16+3vh`);
  - block remains inside safe bounds with no horizontal overflow.

## Findings and fixes during self-check

- Browser focus check found `.transition-colors` was animating `outline-color` from `currentColor` when the help disclosure gained focus. Added an explicit `transition-property` list to `.ds-focus-ring:focus-visible` so the ring color never animates; rebuilt and re-ran all 72 states and the old baseline comparison.
- Formal L1 intentionally differs from the prototype in copy: title “使用 Passkey 登录”, subtitle “通过 Face ID、指纹或设备 PIN 验证身份。” per S-04/Q4, and `window.location.host` instead of `larness.local` per Q6. Prototype `.demo-note` is not copied. This makes the L1 block 377px tall instead of 346px; horizontal width, component geometry, spacing tokens and centered/translated center remain aligned with the prototype shell.
- At 320×568 the L3 error Toast floats above content and overlaps the logo area while leaving both primary actions reachable and dismissible; it does not block interaction.
- AccessNotice body copy and `accessNoticeFor` classification logic are unchanged; all four kinds now render in the shared centered shell. A1 uses inline mono `pnpm run tui`; A2 keeps the same-port `http://localhost:…` link with brand color, underline and visible focus ring.

## State/test coverage

- Component tests `auth-layout.test.tsx` (9): shell geometry/Logo/mask id, help disclosure keyboard + inert + no requests, S1 stable copy/retry/loading without raw exception, all four AccessNotice kinds/localhost link, L1–L4 login states with no automatic pairing/options/auto-registration, L2 stable height/disabled secondary+help, L3 v321 Toast retry/close and action recovery.
- Continuity tests `auth-continuity.test.tsx` (6): first bootstrap failure safe error/no session/no workspace/retry into auth; first session failure safe error/no workspace/retry into auth; first session failure retry into workspace; background session/bootstrap failures keep workspace DOM, composer draft, attachment tray, file draft, window state and sockets; two consecutive failures show one deduped Toast and clear on online revalidation with single session/bootstrap refetch; first-session-error online recovery; explicit `UNAUTHENTICATED` unmounts workspace and closes sockets.
- `auth.test.tsx` keeps all security/call-count/no-auto-registration/storage/URL assertions; only the recorded Q12 layout assertions were replaced (details in DS-6 record).
- `pnpm check`: Web 112 files / 699 tests, Agent 80 passed + 1 skipped, Server 1383 passed + 15 skipped (one intermediate run hit an unrelated existing server preview expiry test failure; full rerun green).
- `pnpm test:e2e:auth`: 27 passed (4.8m), including real Server + virtual authenticator `auth.spec.ts` and `startup.spec.ts`.
- `--compare-baseline`: 58 old-page/legacy-component states, 0 pixel differences; old-auth states intentionally changed and remain historical baseline only.

## Not verified in this task

- True iOS/Android devices, real system Passkey dialogs, real soft keyboard, notch/safe-area hardware, screen readers (VoiceOver/TalkBack/NVDA) and non-Chromium browsers remain unverified per Q13; publish-pre-release verification is required.
- DS-7 final registration/pairing/enrollment/error visuals and `CODE_INVALID` inline FieldError are intentionally pending; interim R1–R8/S-28 states currently use the shared shell with basic v321 buttons/input.
- Real dual-source L3+L4 matrix, final e2e-auth layout spec, mock/prod E2E and Review 4 human visual sign-off remain DS-8 scope.

## Conclusion

DS-6 execution self-check passed; proceed to DS-7. Review 4 remains pending human sign-off after DS-8 engineering verification.
