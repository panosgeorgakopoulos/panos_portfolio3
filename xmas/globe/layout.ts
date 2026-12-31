// Where the globe stands and where the wish lies, for any screen. The globe (glass and base) reaches from
// one radius above its centre to about 1.47 below it; everything else is snow and night. One place for the
// globe per screen: nothing here depends on what has happened on the card so far.
import type { Layout } from './globe';
import { platePlace, type Plate } from './plate';
import { setWish, type Setting, type Wish } from './words';

export type Arrangement = Layout & { setting: Setting; links: { x: number; y: number; w: number }; plate: Plate | null; wide: boolean };
type Insets = { top: number; bottom: number; left: number; right: number };
const NONE: Insets = { top: 0, bottom: 0, left: 0, right: 0 };
const BASE = 1.47;

export function arrange(width: number, height: number, dpr: number, wish: Wish, linksH = 64, safe = NONE, least = 13): Arrangement {
  const W = width - safe.left - safe.right, H = height - safe.top - safe.bottom;
  const wide = height < 560 && width > height * 1.2; // only a phone on its side puts the wish beside the globe
  let r = 0, cx = 0, cy = 0, text!: Layout['text'], setting!: Setting, plate: Plate | null = null, spare = 0;
  if (wide) {
    r = Math.min((H - 18) / (1 + BASE), W * .232);
    const gap = Math.max(14, r * .2);
    const tw = Math.min(W - 2 * r - gap - 32, Math.max(300, r * 1.65));
    const left = safe.left + Math.max(8, (W - (2 * r + gap + tw)) / 2);
    cx = left + r;
    cy = safe.top + (H - r * (1 + BASE)) / 2 + r;
    plate = platePlace(cx, cy, r, wish.hello);
    const room = H - linksH - 8;
    setting = setWish(plate ? { ...wish, hello: '' } : wish, tw, room - 4, 17, Math.max(18, Math.min(25, height * .062)));
    const y = Math.max(safe.top + 4, safe.top + (room - (setting.bottom - setting.top)) / 2);
    text = { x: cx + r + gap, y: y - setting.top, w: tw, h: setting.h };
  } else {
    const roomy = width >= 900;
    const tw = Math.min(W - 28, roomy ? 820 : 620), em = roomy ? 36 : 19;
    const max = Math.max(20, Math.min(30, width * .067, height * .031));
    const air = Math.max(4, Math.min(16, H * .012));
    const widest = Math.min(W * (width < 600 ? .455 : .36), H * .31);
    // the greeting goes on the plinth where it can be read there, else into the snow with the wish
    for (const engraved of [true, false]) {
      const words = engraved ? { ...wish, hello: '' } : wish;
      const wanted = setWish(words, tw, 1e5, 17, max, em);
      const need = wanted.bottom - wanted.top;
      r = Math.min(widest, (H - need - linksH - air * 2) / (1 + BASE));
      r = Math.max(r, Math.min(W * .34, H * .22));
      cx = safe.left + W / 2;
      plate = engraved ? platePlace(cx, 0, r, wish.hello, least) : null;
      if (engraved && !plate) continue;
      spare = Math.max(0, H - r * (1 + BASE) - need - linksH - air * 2);
      // most of what is left becomes sky, so the globe stands on the snow and the wish follows close below
      cy = safe.top + air + r + spare * .74;
      if (plate) plate = platePlace(cx, cy, r, wish.hello, least);
      const y = cy + r * BASE + air;
      const th = Math.max(120, height - safe.bottom - linksH - y);
      setting = setWish(words, tw, th, 16, max, em);
      text = { x: cx - tw / 2, y: y - setting.top, w: tw, h: setting.h };
      break;
    }
  }
  const bottom = text.y + setting.bottom;
  const links = { x: text.x, w: text.w, y: Math.min(height - safe.bottom - linksH, bottom + (wide ? 8 : 4 + spare * .1)) };
  // the warm light on the snow is as large as this box, so it takes in the links as well
  text.h = setting.h = Math.max(bottom + 4, links.y + linksH - 4) - text.y;
  return { width, height, dpr, globe: { cx, cy, r }, text, setting, links, plate, wide };
}
