# Holiday theme (temporary)

Runs from 1 December 2026 to 6 January 2027 (Athens time), then switches itself off. Dates are in `season.ts`.

- `npm run card -- Maria Γιώργο "Anna Maria"` prints a personal card link per name, e.g. `/card/#Maria`.
- Names stay in the link: they are not stored in the repo, sent to a server, or passed to analytics in the page address.

To remove it: delete `xmas/`, `public/xmas/` and `public/card/`, run `npm run typecheck`, and drop the lines it flags in
`App.tsx`, `index.tsx`, `Hero`, `LatentField`, `Neural3D`, `Navbar`, `BackToTop` and `Contact`, plus the `card` script in
`package.json` and `xmas_off` in `lib/analytics/cookies.ts`.
