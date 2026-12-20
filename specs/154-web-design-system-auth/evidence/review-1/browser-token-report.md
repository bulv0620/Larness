# Review 1 · browser token verification

- script: 1.0.0-ds1
- date: 2026-12-20T14:53:34.533Z
- chromium: 158.0.8127.18
- fixed time: 2026-12-20T10:00:00.000Z
- fixture: test-only production build (`visual.html?suite=tokens`)

| theme token | localStorage | resolved data-theme | mismatches | screenshot |
|---|---|---|---:|---|
| light | light | light | 0 | review-1/tokens-light-1440x900.png |
| dark | dark | dark | 0 | review-1/tokens-dark-1440x900.png |
| system-light | system | light | 0 | review-1/tokens-system-light-1440x900.png |
| system-dark | system | dark | 0 | review-1/tokens-system-dark-1440x900.png |

Checks: computed --ds-* values from token-mapping (Q14 values included), page/content/secondary/selected colors, Radix Dialog portal and body-level Toast/portal inherit root theme, Toast stays in body-level layer, safe-area padding calc(47px + 28px) = 75px, fonts and shadows, no undeclared API/websocket requests.

