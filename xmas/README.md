# Holiday theme (temporary)

Runs from 1 December 2026 to 6 January 2027 (Athens time), then switches itself off. Dates are in `names.ts`.

- `npm run card -- Maria Γιώργο "Anna Maria"` prints a personal card link per name, e.g. `/2027/#Maria`. Links to `/card/` still open the same card.
- "Share it" on a card passes it on: `/2027/#Nikos~Maria` is a card for Nikos signed by Maria.
- Names stay in the link: they are not stored in the repo, sent to a server, or passed to analytics in the page address.

To remove it: delete `xmas/`, `public/xmas/`, `public/card/` and `2027/`, take the `card()` plugin, the `card` input and the `/2027/` policy out of
`vite.config.ts`, run `npm run typecheck`, and drop the lines it flags in `App.tsx`, `index.tsx`, `Hero`, `LatentField`, `Neural3D`, `NeuralCanvas`, `Navbar`, `BackToTop` and `Contact`, plus the `card` script in
`package.json` and `xmas_off` in `lib/analytics/cookies.ts`.

The card (`globe/`): a snow globe that the recipient shakes. The village was path traced once in Blender, one image per light source
(`public/xmas/globe/plates/`, positions in `plates.json`), because the camera never moves; `globe.ts` and `shaders.ts` add the
images up live, so lights can be switched on one by one, and draw the storm, the glass, the name (`name.ts`) and the wish pressed
into the snow. `crystal/` grows a snowflake from the letters of the name; it becomes the star on the tree. `card.ts` holds input,
words, sound and the picture to keep.

The card has a page of its own, `2027/index.html`, so nothing of the website loads or shows before it (and no analytics run on it). The build copies it
to `/card/`, and `/#for-Maria` on the website leads there; `public/card/link.*` serve browsers that still hold the old page. The wait is part of the card: `open.css`
shows a rocket climbing before any script runs, moving only transforms and opacity so that it stays smooth while the scene is prepared. When the scene
is ready, `page.ts` flies the rocket to its place in the sky and `globe.opening.burst()` takes over; `uDawn` brings the scene out of the dark. The plates are
not preloaded in the page: Chrome dropped files it was still loading when the script asked for them.

Since 31 December
it is a New Year card: the letters in the snow read 2026 until the storm buries them, the flakes gather into 5, 4, 3, 2, 1 (`count.ts`), and
the name appears under fireworks (`show.ts`: the timetable `PROGRAMME`, every spark placed from the time alone; `fire.ts`: their shaders). The
fireworks light the village: `bake/light.py` made the two images that needs, surface directions and a mask of the open sky, from the
existing plates. One firework has the shape of the name's snowflake. The wish is written by a sparkler. On the last day of the year the plinth
counts down, and at the reader's own midnight the finale plays by itself. `flight.ts` lays the presents in the snow and lets them hop when a rocket leaves; the Christmas
flight of Santa in it is no longer called. No second of the show may hold more than three large flashes: check again after changing the timetable.
"Share it" opens a sheet with
the link (copy, or an app) or the picture. Instagram and Messenger take no link from a web page: it is copied and their inbox opens.
`figure.ts` holds the waving arm. Without WebGL2, `plain.ts` shows a still picture.
The font in `globe/fonts` is Commissioner (OFL).

The corner in the footer is `Gift.tsx` (input, timing), `scene.ts` (Panos, the snowdrift, the light) and `giftbox.ts` (the present, one number for the
whole sequence); he is the figure of the snow globe, `public/xmas/globe/figure-*.webp`, and waves with the same `figure.ts`; the globe in it is
`public/xmas/gift.webp`, a picture of the card's own scene without a name.
