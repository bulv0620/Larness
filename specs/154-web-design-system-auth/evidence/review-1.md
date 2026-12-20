# Review 1 · DS-2 self-check record

- Date: 2026-12-20
- Branch: `refactor/web-ui`
- Executor: implementation agent (execution self-check; not an independent human sign-off)
- Scope: V3.2.1 design tokens, prototype mapping, old/new isolation, light/dark/system themes, Portal/Toast theme inheritance, contrast/Q14 accessibility, typography/spacing/radius/shadow/motion/layer/safe-area tokens, old-page zero-pixel baseline.

## Checks and evidence

| Check | Result | Evidence |
|---|---|---|
| Token completeness and exact values | Pass. `apps/web/src/styles/design-tokens.css` defines light/dark palettes, Q14 text/border corrections, typography sizes/leading/weights/tracking, 4px spacing scale, radius ladder, shadows, motion, z-index bands, safe-area and Auth shell geometry. | `apps/web/src/app/designTokens.test.ts` (5 tests) |
| Old/new isolation | Pass. `tokens.css` values unchanged; old `@theme inline` mappings, old `body 13.5px`, old `:focus-visible` rule and legacy utilities unchanged; only append-only `ds` mappings/utilities; no `!important` in new additions. | `designTokens.test.ts`; `git diff 16a1bda -- apps/web/src/styles/tokens.css` (no change) |
| Light/dark/system + Portal/Toast inheritance | Pass in Chromium for `light`, `dark`, `system-light`, `system-dark`: computed `--ds-*` values match token-mapping, `html[data-theme]`/`color-scheme` correct, Radix Dialog portal and body-level Toast/portal inherit theme, Toast stays in body layer. | `evidence/review-1/browser-token-report.md`; `evidence/review-1/tokens-*-1440x900.png` |
| Safe-area formula | Pass. With `--ds-safe-top: 47px`, Auth padding `calc(var(--ds-safe-top) + 28px)` computes to `75px` in browser; no global `viewport-fit=cover` change. | `browser-token-report.md`; `designTokens.test.ts` |
| Contrast and Q14 usage classes | Pass. Ordinary text (including tertiary) ≥4.5 on content/page/secondary/selected in light/dark without rounding; brand text ≥4.5; identifying interactive border and focus ring ≥3 on content/page/secondary; selected interactive border uses accent ≥3; action/accent/danger/warning text ≥4.5; divider remains decorative. | `designTokens.test.ts` contrast cases |
| Old pages/components zero-pixel regression | Pass. Rebuilt production targets and recaptured all 58 old-page/legacy-component states: 58/58 `changed_pixels=0`, `max_channel_diff=0`. | `evidence/baseline/last-compare.md` |
| Existing old page/tests | Pass. `pnpm check` (biome, typecheck, web/agent/server tests) green after DS-2. | command log / STATUS |

## Deviations and notes

- No visual deviation from the frozen prototype beyond Q14-confirmed values. Two explicit derived variables were added to make the confirmed semantics unambiguous: `--ds-border-interactive-selected` (theme accent, as recorded in token-mapping §2.4) and `--ds-danger-ink` (prototype `--danger-solid-ink`, for danger buttons in dark mode).
- Prototype files remain unmodified; old tokens remain untouched.

## Conclusion

Self-check passed; proceed to DS-3a.
