# Holiday theme (temporary)

Runs from 1 December 2026 to 6 January 2027 (Athens time), then switches itself off. Dates are in `season.ts`.

- `npm run card -- Maria Γιώργο "Anna Maria"` prints a personal card link per name, e.g. `/card/#Maria`.
- "Share it" on a card passes it on: `/card/#Nikos~Maria` is a card for Nikos signed by Maria.
- Names stay in the link: they are not stored in the repo, sent to a server, or passed to analytics in the page address.

To remove it: delete `xmas/`, `public/xmas/` and `public/card/`, run `npm run typecheck`, and drop the lines it flags in
`App.tsx`, `index.tsx`, `Hero`, `LatentField`, `Neural3D`, `NeuralCanvas`, `Navbar`, `BackToTop` and `Contact`, plus the `card` script in
`package.json` and `xmas_off` in `lib/analytics/cookies.ts`.

The card (`globe/`): a snow globe that the recipient shakes. The village was path traced once in Blender, one image per light source
(`public/xmas/globe/plates/`, positions in `plates.json`), because the camera never moves; `globe.ts` and `shaders.ts` add the
images up live, so lights can be switched on one by one, and draw the storm, the glass, the name (`name.ts`) and the wish pressed
into the snow. `crystal/` grows a snowflake from the letters of the name; it becomes the star on the tree. `card.ts` holds input,
words, sound and the picture to keep, and `Card.tsx` puts it on the site. On opening, `flight.ts` flies Santa
round the globe once (`public/xmas/globe/sleigh.bin`: reindeer, sleigh and present, modelled in Blender) and leaves presents in the snow.
After the shake he comes back and lands, and the wish is written letter by letter on his way down. "Share it" opens a sheet with
the link (copy, or an app) or the picture. Instagram and Messenger take no link from a web page: it is copied and their inbox opens.
`figure.ts` holds the waving arm. Without WebGL2, `plain.ts` shows a still picture.
The font in `globe/fonts` is Commissioner (OFL).

The corner in the footer is `Gift.tsx` (input, timing), `scene.ts` (Panos, the snowdrift, the light) and `giftbox.ts` (the present, one number for the
whole sequence); he is the figure of the snow globe, `public/xmas/globe/figure-*.webp`, and waves with the same `figure.ts`; the globe in it is
`public/xmas/gift.webp`, a picture of the card's own scene without a name.
