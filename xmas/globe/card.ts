// The card: hands, words, sound and the picture to keep. Everything drawn inside the scene belongs to the engine.
import './style.css';
import { createGlobe, type Globe } from './globe';
import { figureAt } from './figure';
import { LINES, MARKS } from './icons';
import { arrange, type Arrangement } from './layout';
import { plainGlobe } from './plain';
import { paintPlate, platePlace } from './plate';
import { createSound } from './sound';
import { ZERO } from './count';
import { WRITE } from './show';
import { letters, loadFonts, paintLit, paintMask, penPath } from './words';

export type Words = { name: string; hello: string; message: string; sign: string; greek: boolean; forwarded?: boolean }; // forwarded: signed by someone other than Panos
/** rise: brings the opening rocket to a place on the screen (css px); null: there is none to come */
export type Options = { rise?: (at: { x: number; y: number } | null) => Promise<void>; onLeave?: () => void; onRest?: () => void; base?: string; link?: (to: string, from: string) => string | null; words?: (name: string, from: string) => Words }; // onRest: the wish is out and the picture is ready

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const e = document.createElement(tag); e.className = cls; if (text !== undefined) e.textContent = text; return e;
};
const svg = (tag: string, attrs: Record<string, string>) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
};
const hasWebGL2 = () => {
  try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; }
};

export function mount(root: HTMLElement, words: Words, options: Options = {}): () => void {
  const { greek, name } = words;
  const base = options.base ?? './';
  const t = greek
    ? { globe: 'Η χιονόμπαλα. Πάτα Enter για να την κουνήσεις.', hint: 'Κούνησέ την', tap: 'Πάτα στον ουρανό', left: '2027 σε', keep: 'Κράτησέ την', hold: 'Κράτα πατημένη την εικόνα για να την αποθηκεύσεις', back: 'Πίσω', site: words.forwarded ? 'Site του Πάνου' : 'Δες το site μου', share: 'Στείλε την', title: 'Στείλε την ευχή', to: 'Για', from: 'Από', who: 'π.χ. Μαρία, Γιώργο', you: 'Το όνομά σου', asLink: 'Σύνδεσμος', asPicture: 'Εικόνα', link: 'Αντιγραφή', sms: 'Μήνυμα', mail: 'Email', more: 'Άλλα', save: 'Αποθήκευση', copy: 'Αντιγραφή', send: 'Εφαρμογές', copied: 'Ο σύνδεσμος αντιγράφηκε.', paste: 'Ο σύνδεσμος αντιγράφηκε. Κάνε επικόλληση στη συνομιλία.', pictured: 'Η εικόνα αντιγράφηκε.', bad: 'Γράψε πρώτα για ποιον είναι, μόνο με γράμματα.', badFrom: 'Γράψε και το όνομά σου, μόνο με γράμματα.', failed: 'Δεν τα κατάφερα. Δοκίμασε ξανά.', drawing: 'Ζωγραφίζω την εικόνα…', gift: 'Μια πρωτοχρονιάτικη ευχή για σένα', sound: 'Ήχος', shaken: 'Πέντε, τέσσερα, τρία, δύο, ένα… Πυροτεχνήματα!', scene: name ? `Το όνομά σου, ${name}, γραμμένο με χιόνι μέσα σε μια χιονόμπαλα με χωριό και δέντρο. Στον ουρανό πυροτεχνήματα γράφουν 2027.` : 'Μια χιονόμπαλα με χωριό και δέντρο. Στον ουρανό πυροτεχνήματα γράφουν 2027.' }
    : { globe: 'Snow globe. Press Enter to shake it.', hint: 'Shake it', tap: 'Tap the sky', left: '2027 in', keep: 'Save it', hold: 'Hold the picture to save it', back: 'Back', site: words.forwarded ? 'Visit Panos’s site' : 'Visit my site', share: 'Share it', title: 'Share the wish', to: 'For', from: 'From', who: 'Their name', you: 'Your name', asLink: 'Link', asPicture: 'Picture', link: 'Copy link', sms: 'Messages', mail: 'Email', more: 'More', save: 'Save', copy: 'Copy', send: 'Apps', copied: 'Link copied.', paste: 'Link copied. Paste it in your chat.', pictured: 'Picture copied.', bad: 'First write who it is for, letters only.', badFrom: 'Write your name too, letters only.', failed: 'That did not work. Please try again.', drawing: 'Drawing the picture…', gift: 'A New Year wish for you', sound: 'Sound', shaken: 'Five, four, three, two, one… Fireworks!', scene: name ? `Your name, ${name}, written in snow inside a globe with a village and a tree. Fireworks spell 2027 in the sky.` : 'A snow globe with a village and a tree. Fireworks spell 2027 in the sky.' };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const wish = { hello: words.hello, message: words.message, sign: words.sign, greek };

  const card = el('div', 'globe-card');
  card.lang = greek ? 'el' : 'en';
  const canvas = el('canvas', 'gc-canvas'); canvas.setAttribute('aria-hidden', 'true');
  const sr = el('div', 'gc-sr');
  const title = el('h1', '', name ? `${words.hello}, ${name}` : words.hello); title.id = 'xc-title'; // names the dialog; as text, the analytics mask covers it
  sr.append(title, el('p', '', t.scene), el('p', '', words.message), el('p', '', words.sign));
  const live = el('p', 'gc-sr'); live.setAttribute('role', 'status');
  const stage = el('button', 'gc-globe'); stage.type = 'button'; stage.setAttribute('aria-label', t.globe);
  const hint = el('div', 'gc-hint'); hint.setAttribute('aria-hidden', 'true');
  // a fingertip drawn sliding to and fro: the gesture, without a word
  const swipe = svg('svg', { viewBox: '0 0 96 52', width: '96', height: '52', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'gc-swipe' });
  const finger = svg('g', { class: 'gc-finger' });
  finger.append(svg('path', { d: 'M44 46c-2-4-6-9-9-12-2-2 1-5 4-3l5 4V14c0-4 6-4 6 0v12c1-3 6-3 6 1 1-3 6-2 6 2 1-2 5-1 5 2v7c0 4-2 6-3 8', fill: 'rgba(8,16,40,.45)' }));
  swipe.append(svg('path', { d: 'M22 12q-8 3-14 0m4-5-5 5 4 5M72 12q8 3 14 0m-4-5 5 5-4 5' }), finger);
  hint.append(swipe, el('p', '', t.hint));
  const tap = el('p', 'gc-tap', t.tap); tap.setAttribute('aria-hidden', 'true');
  const plateCanvas = el('canvas', 'gc-plate'); plateCanvas.setAttribute('aria-hidden', 'true');
  const lit = el('canvas', 'gc-lit'); lit.setAttribute('aria-hidden', 'true');
  const seal = el('div', 'gc-seal'); seal.setAttribute('aria-hidden', 'true');
  const stamp = el('img', 'gc-seal-img'); stamp.src = '/xmas/seal.webp'; stamp.alt = ''; stamp.draggable = false;
  seal.append(stamp);
  const end = el('div', 'gc-end');
  const links = el('div', 'gc-links');
  const keep = el('button', 'gc-link', t.keep); keep.type = 'button';
  links.append(keep);
  // passing the wish on: a sheet with two names, then the ways to send it
  const share = el('button', 'gc-link', t.share); share.type = 'button'; share.setAttribute('aria-haspopup', 'dialog');
  const scrim = el('div', 'gc-scrim'), sheet = el('div', 'gc-sheet');
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', t.title);
  const glyph = (name: string) => {
    const g = svg('svg', { viewBox: '0 0 24 24', width: '26', height: '26', 'aria-hidden': 'true' });
    g.append(svg('path', MARKS[name] ? { d: MARKS[name], fill: 'currentColor' } : { d: LINES[name], fill: 'none', stroke: 'currentColor', 'stroke-width': name === 'more' ? '3' : '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return g;
  };
  const app = (row: HTMLElement, name: string, label: string, go: () => void) => {
    const b = el('button', 'gc-app'), i = el('span', `gc-icon is-${name}`); b.type = 'button';
    i.append(glyph(name)); b.append(i, el('span', '', label)); b.addEventListener('click', go); row.append(b);
    return b;
  };
  const top = el('div', 'gc-sheet-top'), shut = el('button', 'gc-shut'); shut.type = 'button'; shut.setAttribute('aria-label', t.back);
  const x = svg('svg', { viewBox: '0 0 24 24', width: '22', height: '22', 'aria-hidden': 'true' }); x.append(svg('path', { d: 'M6 6l12 12M18 6L6 18', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round' }));
  shut.append(x); top.append(el('h2', '', t.title), shut); sheet.append(top);
  const field = (label: string, hint: string, value: string) => {
    const row = el('label', 'gc-field'), input = el('input', '');
    input.type = 'text'; input.maxLength = 40; input.placeholder = hint; input.value = value;
    input.autocomplete = 'off'; input.autocapitalize = 'words'; input.spellcheck = false; input.enterKeyHint = 'done';
    row.append(el('span', '', label), input); sheet.append(row);
    return input;
  };
  const to = field(t.to, t.who, ''), from = field(t.from, t.you, name);
  const kinds = el('div', 'gc-kinds'), asLink = el('button', '', t.asLink), asPicture = el('button', '', t.asPicture);
  asLink.type = asPicture.type = 'button'; kinds.append(asLink, asPicture);
  const apps = el('div', 'gc-apps'), pictured = el('div', 'gc-pictured'), frame = el('div', 'gc-frame'), acts = el('div', 'gc-apps');
  pictured.append(frame, acts);
  const note = el('p', 'gc-note'); note.setAttribute('role', 'status');
  sheet.append(kinds, note, apps, pictured);
  if (options.link) links.append(share);
  if (options.onLeave) {
    const site = el('button', 'gc-link', t.site); site.type = 'button';
    site.addEventListener('click', () => options.onLeave!());
    links.append(site);
  }
  // on a slow connection nobody should be stuck on an empty night
  const skip = el('button', 'gc-link gc-skip', t.site); skip.type = 'button';
  if (options.onLeave) { skip.addEventListener('click', () => options.onLeave!()); card.append(skip); }
  end.append(links);

  const mute = el('button', 'gc-mute'); mute.type = 'button'; mute.setAttribute('aria-label', t.sound); mute.setAttribute('aria-pressed', 'true');
  const icon = svg('svg', { viewBox: '0 0 20 20', width: '20', height: '20', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const waves = svg('path', { d: 'M13 7.5c1.4 1.4 1.4 3.6 0 5M15.5 5c2.8 2.8 2.8 7.2 0 10' });
  const cross = svg('path', { d: 'M13 7.5l5 5M18 7.5l-5 5', display: 'none' });
  icon.append(svg('path', { d: 'M3 7.5h3l4-3.5v12l-4-3.5H3z' }), waves, cross);
  mute.append(icon);
  card.append(sr, live, canvas, plateCanvas, lit, stage, hint, tap, seal, end, mute, scrim, sheet);
  root.append(card);

  const sound = createSound(Array.from(name || words.hello).filter((c) => /\p{L}/u.test(c)));
  const abort = new AbortController();
  const on = (target: EventTarget, type: string, fn: (e: any) => void, passive = true) => target.addEventListener(type, fn, { signal: abort.signal, passive });
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const cancel = (id: number) => { clearTimeout(id); timers.delete(id); };

  const mask = document.createElement('canvas');
  let globe: Globe | null = null, at: Arrangement | null = null, dead = false;
  let pressing = false, out = false, touched = false;
  let sharing = false;
  let watch = 0;
  let releaseTimer = 0, settleTimer = 0, autoTimer = 0, autoStrokes: number[] = [];

  // ---------- layout ----------
  const probe = el('div', 'gc-safe'); card.append(probe);
  function measure() {
    if (sharing) return; // the keyboard takes half the screen: the scene keeps its place
    const box = card.getBoundingClientRect();
    if (box.width < 10 || box.height < 10) return;
    const s = getComputedStyle(probe), px = (v: string) => parseFloat(v) || 0;
    const safe = { top: px(s.paddingTop), bottom: px(s.paddingBottom), left: px(s.paddingLeft), right: px(s.paddingRight) };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    at = arrange(box.width, box.height, dpr, wish, box.height < 500 ? 46 : 54, safe);
    card.classList.toggle('is-night', at.wide);
    const { globe: g, text, setting, links: l } = at;
    const place = (e: HTMLElement, x: number, y: number, w: number, h?: number) => {
      e.style.left = `${x}px`; e.style.top = `${y}px`; e.style.width = `${w}px`; if (h !== undefined) e.style.height = `${h}px`;
    };
    place(stage, g.cx - g.r, g.cy - g.r, g.r * 2, g.r * 2);
    place(end, l.x, l.y, l.w);
    place(hint, at.wide ? text.x : 0, at.wide ? g.cy - 20 : g.cy + g.r * 1.47 + Math.max(0, Math.min(44, (at.height - g.cy - g.r * 1.47 - 96) * .4)), at.wide ? text.w : at.width);
    // where the glass reaches the top of the screen, the hint goes into the sky at its shoulder
    const above = g.cy - g.r > 34 + safe.top, beside = g.cx - g.r > 170, w = above ? at.width : beside ? 200 : 86;
    place(tap, above ? 0 : beside ? g.cx - g.r * 1.12 - w / 2 : safe.left + 8, safe.top + (above ? 15 : beside ? 26 : 12), w);
    place(seal, text.x + setting.seal.x - setting.seal.d / 2, text.y + setting.seal.y - setting.seal.d / 2, setting.seal.d, setting.seal.d);
    const p = at.plate;
    plateCanvas.hidden = !p;
    if (p) {
      place(plateCanvas, p.x, p.y, p.w, p.h);
      plateCanvas.width = Math.round(p.w * dpr); plateCanvas.height = Math.round(p.h * dpr);
      engrave();
    }
    repaint();
    globe?.layout(at);
    made = null; file = null;
    if (out && !pressing) later(() => void picture().catch(() => {}), 600);
  }
  // ---------- the plinth: how long the old year still has, then the greeting ----------
  const newYear = +new Date(2027, 0, 1), clock = () => { // by their own clock, and only on its last day
    const s = Math.ceil((newYear - Date.now()) / 1000); if (s <= 0 || s > 86400) return '';
    const two = (n: number) => String(n).padStart(2, '0');
    return `${t.left} ${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  };
  let engraved = '';
  function engrave() {
    const p = at?.plate; if (!p) return;
    const begun = card.classList.contains('is-begun'), left = begun && !(out && newYear - Date.now() < 36e5) ? '' : clock(), text = left || words.hello;
    const { dpr } = at!, g = plateCanvas.getContext('2d')!, { cx, cy, r } = at!.globe;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, plateCanvas.width, plateCanvas.height); g.scale(dpr, dpr);
    // the figures keep their size while they change
    const font = left ? Math.min(p.font, platePlace(cx, cy, r, `${t.left} 00:00:00`)?.font ?? p.font * .8) : p.font;
    paintPlate(g, { ...p, font, x: 0, y: 0 }, text, dpr); engraved = text;
  }
  function begin() {
    if (card.classList.contains('is-begun')) return;
    card.classList.add('is-begun');
    if (still || card.classList.contains('is-plain')) engrave();
    else if (engraved && engraved !== words.hello) { plateCanvas.style.opacity = '0'; later(() => { engrave(); plateCanvas.style.opacity = ''; }, 1700); }
  }
  let pen = 0; // letters written so far
  let path: { x: number; y: number }[] = [];
  function repaint() {
    if (!at) return;
    // beside the globe the wish lies over trees and sky, where nothing can be pressed: it is lettered in light
    if (at.wide) { mask.width = mask.height = 2; mask.getContext('2d')!.fillRect(0, 0, 2, 2); } else paintMask(mask, at.setting, at.dpr);
    path = penPath(at.setting); globe?.setWords(mask); globe?.write(pen);
    lit.hidden = !at.wide || card.classList.contains('is-plain');
    if (lit.hidden) return;
    const { text, dpr } = at;
    lit.width = Math.round(text.w * dpr); lit.height = Math.round(text.h * dpr);
    lit.style.left = `${text.x}px`; lit.style.top = `${text.y}px`; lit.style.width = `${text.w}px`; lit.style.height = `${text.h}px`;
    paintLight();
  }
  function paintLight() {
    if (!at || lit.hidden) return;
    const g = lit.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, lit.width, lit.height);
    g.scale(at.dpr, at.dpr); paintLit(g, at.setting, Math.floor(pen));
  }
  function write(n: number) {
    const was = Math.floor(pen); pen = n; globe?.write(n);
    if (Math.floor(n) === was) return;
    paintLight();
    if (Number.isFinite(n) && Math.floor(n) % 3 === 0) sound.pen(Math.floor(n / 3));
  }

  // ---------- passing it on ----------
  const phone = coarse && !!navigator.share;
  let kind: 'link' | 'picture' = 'link', shot: File | null = null, shotUrl = '', drawing = 0, redraw = 0;
  const lift_ = () => {
    // the sheet stands on the keyboard
    const v = window.visualViewport; if (!v) return;
    sheet.style.bottom = sharing ? `${Math.max(0, card.clientHeight - v.offsetTop - v.height)}px` : '';
    sheet.style.maxHeight = sharing ? `${v.height - 8}px` : '';
  };
  function openShare() {
    if (sharing || !out) return;
    card.style.height = `${card.clientHeight}px`; card.style.bottom = 'auto'; // a keyboard must not squeeze the scene
    sharing = true; note.textContent = '';
    for (const e of [stage, end, mute]) e.inert = true;
    card.classList.add('is-sharing'); lift_(); choose('link');
    (coarse ? shut : to).focus({ preventScroll: true });
  }
  function closeShare() {
    if (!sharing) return;
    sharing = false; drawing++;
    (document.activeElement as HTMLElement | null)?.blur();
    for (const e of [stage, end, mute]) e.inert = false;
    card.classList.remove('is-sharing');
    card.style.height = card.style.bottom = ''; lift_();
    share.focus({ preventScroll: true });
    later(measure, 400); // the phone may have been turned meanwhile
  }
  function choose(k: typeof kind) {
    kind = k; note.textContent = '';
    asLink.setAttribute('aria-pressed', String(k === 'link')); asPicture.setAttribute('aria-pressed', String(k === 'picture'));
    apps.hidden = k !== 'link'; pictured.hidden = k !== 'picture';
    if (k === 'picture') void portray();
  }
  /** the personal link, or a word about what is missing */
  function address(): string | null {
    const url = options.link?.(to.value, from.value) ?? null;
    if (!url) {
      const who = options.link?.(to.value, 'A') ? from : to;
      note.textContent = who === to ? t.bad : t.badFrom; who.focus({ preventScroll: true });
    } else note.textContent = '';
    return url;
  }
  async function copy(url: string, say: string) {
    try { await navigator.clipboard.writeText(url); note.textContent = say; return true; } catch {
      // not allowed here: the link itself, ready to be copied by hand
      const bare = el('input', 'gc-bare'); bare.readOnly = true; bare.value = url; bare.setAttribute('aria-label', t.link);
      note.replaceChildren(bare); bare.focus({ preventScroll: true }); bare.select(); return false;
    }
  }
  const away = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');
  const via = (make: (url: string, both: string) => void) => () => { const url = address(); if (url) make(url, encodeURIComponent(`${t.gift}: ${url}`)); };
  const linkApp = app(apps, 'link', t.link, via((url) => {
    void copy(url, t.copied).then((ok) => {
      if (!ok) return;
      const i = linkApp.querySelector('.gc-icon')!; i.replaceChildren(glyph('done')); later(() => i.replaceChildren(glyph('link')), 1800);
    });
  }));
  app(apps, 'whatsapp', 'WhatsApp', via((_, both) => away(`https://wa.me/?text=${both}`)));
  app(apps, 'viber', 'Viber', via((_, both) => { location.href = `viber://forward?text=${both}`; }));
  // these two take no text from a web page: the link waits on the clipboard while their inbox opens
  app(apps, 'messenger', 'Messenger', via((url) => { void copy(url, t.paste); if (coarse) location.href = 'fb-messenger://threads'; else away('https://www.facebook.com/messages/'); }));
  app(apps, 'instagram', 'Instagram', via((url) => { void copy(url, t.paste); away('https://www.instagram.com/direct/inbox/'); }));
  app(apps, 'telegram', 'Telegram', via((url) => away(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(t.gift)}`)));
  if (coarse) app(apps, 'sms', t.sms, via((_, both) => { location.href = `sms:?&body=${both}`; }));
  app(apps, 'mail', t.mail, via((_, both) => { location.href = `mailto:?subject=${encodeURIComponent(t.gift)}&body=${both}`; }));
  if (navigator.share) app(apps, 'more', t.more, via((url) => { navigator.share({ text: t.gift, url }).catch((e) => { if (e?.name !== 'AbortError') void copy(url, t.copied); }); }));

  /** the picture of the card as the other person would get it; without a name, of this one */
  async function portray() {
    const mine = ++drawing, named = to.value.trim();
    if (named && !options.link?.(to.value, from.value)) { shot = null; frame.classList.remove('is-busy'); frame.replaceChildren(); acts.inert = true; address(); return; }
    note.textContent = t.drawing; frame.classList.add('is-busy'); acts.inert = true;
    try {
      const f = named && options.words ? await foreign(options.words(named.replace(/\s+/g, ' '), from.value.replace(/\s+/g, ' ').trim())) : await picture();
      if (mine !== drawing || dead) return;
      shot = f; if (shotUrl) URL.revokeObjectURL(shotUrl);
      const img = el('img', ''); img.src = shotUrl = URL.createObjectURL(f); img.alt = named ? `${words.hello}, ${named}` : words.hello;
      frame.replaceChildren(img); note.textContent = ''; acts.inert = false;
    } catch (e) { console.warn(e); if (mine === drawing) note.textContent = t.failed; }
    if (mine === drawing) frame.classList.remove('is-busy');
  }
  if (phone) app(acts, 'send', t.send, () => { if (shot) navigator.share({ files: [shot] }).catch((e) => { if (e?.name !== 'AbortError') show(shot!); }); });
  app(acts, 'save', t.save, () => { if (shot) { if (coarse) deliver(shot); else download(shot); } });
  if (!coarse && window.ClipboardItem) app(acts, 'copy', t.copy, () => {
    const f = shot; if (!f) return;
    const png = createImageBitmap(f).then((b) => { const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; c.getContext('2d')!.drawImage(b, 0, 0); return new Promise<Blob>((ok, no) => c.toBlob((o) => (o ? ok(o) : no(new Error('toBlob'))))); });
    navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(() => { note.textContent = t.pictured; }, () => { note.textContent = t.failed; });
  });

  on(share, 'click', openShare); on(shut, 'click', closeShare); on(scrim, 'click', closeShare);
  on(asLink, 'click', () => choose('link')); on(asPicture, 'click', () => choose('picture'));
  for (const f of [to, from]) on(f, 'input', () => { note.textContent = ''; cancel(redraw); if (kind === 'picture') redraw = later(() => void portray(), 900); });
  on(sheet, 'keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.isComposing && e.target instanceof HTMLInputElement && !e.target.readOnly) { e.preventDefault(); if (e.target === to && !from.value) from.focus(); else e.target.blur(); }
  }, false);
  on(document, 'keydown', (e: KeyboardEvent) => { if (e.key === 'Escape' && sharing) closeShare(); });
  if (window.visualViewport) for (const type of ['resize', 'scroll']) on(window.visualViewport, type, lift_);

  // ---------- the wish ----------
  const count = () => { const n = at!.setting.lines.map((l) => letters(l.text)); return { message: n.slice(0, -1).reduce((a, b) => a + b, 0), sign: n[n.length - 1] }; };
  function finish(instant = false) {
    if (out || dead) return;
    pressing = false; out = true; write(Infinity); cancel(watch);
    begin(); card.classList.add('is-out'); globe?.pen?.(null);
    live.textContent = `${words.hello}${name ? `, ${name}` : ''}. ${words.message} ${words.sign}.`;
    if (!still && globe?.launch) { later(() => card.classList.add('is-tap'), 2600); later(() => card.classList.remove('is-tap'), 12000); }
    // the picture takes a moment to draw: not while the last sparks are still falling
    later(() => void picture().catch((e) => console.warn(e)).then(() => { if (!dead) options.onRest?.(); }), instant ? 100 : 2400);
  }
  /** a spark falls out of the 2027 and writes it like a sparkler, letter by letter */
  function reveal(instant = false) {
    if (out || pressing || !at) return;
    pressing = true; begin();
    if (instant) { finish(true); return; }
    const n = count(), all = n.message + n.sign, FALL = .85, EACH = Math.max(.034, Math.min(.05, 5 / n.message)), SIGN = .095, SWING = .45;
    const from = { x: at.globe.cx, y: Math.max(20, at.globe.cy - at.globe.r * 1.2) };
    let was = 0, t_ = 0;
    const tick = (now: number) => {
      if (dead || out || !at) return;
      t_ += was ? Math.min(.1, (now - was) / 1000) : 0; was = now;
      const spot = (k: number) => { const p = path[Math.max(0, Math.min(path.length - 1, k))]; return { x: at!.text.x + p.x, y: at!.text.y + p.y }; };
      if (t_ < FALL) { // out of the sky in an arc, faster and faster
        const f = t_ / FALL, e = f * f, to = spot(0); globe?.pen?.({ x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * e }); requestAnimationFrame(tick); return;
      }
      const s = t_ - FALL, message = n.message * EACH, k = s < message ? s / EACH : s < message + SWING ? n.message : n.message + (s - message - SWING) / SIGN;
      write(Math.min(k, all));
      // the hand glides from letter to letter, and swings over to the next line
      const i = Math.min(all - 1, Math.floor(k)), a = spot(i), b = spot(Math.min(all - 1, i + 1)), f = k >= all ? 1 : k - i, far = Math.abs(b.y - a.y) > 4, g = far ? f * f * (3 - 2 * f) : f;
      const lift = k >= n.message && s < message + SWING ? 0 : Math.sin(s * 23) * at.setting.size * .16;
      globe?.pen?.(k < all ? { x: a.x + (b.x - a.x) * g, y: a.y + (b.y - a.y) * g + lift } : null);
      if (k < all + 2) requestAnimationFrame(tick); else finish();
    };
    requestAnimationFrame(tick); watch = later(() => finish(), 30000);
  }

  // ---------- shaking ----------
  function stopAuto() { cancel(autoTimer); autoStrokes.forEach(cancel); autoStrokes = []; }
  function shake(dx: number, dy: number) {
    if (still || !globe) return;
    cancel(releaseTimer); cancel(settleTimer);
    begin(); card.classList.remove('is-tap');
    globe.shake(dx, dy);
    sound.swirl(Math.min(1, Math.hypot(dx, dy) / 40 + .2));
  }
  function letGo(ms = 450) {
    if (still || !globe) return;
    cancel(releaseTimer);
    releaseTimer = later(() => {
      globe?.release();
      // should the scene stand still and never report that it settled, the wish still comes; one that is only slow is waited for
      let seen = -1;
      const sure = () => {
        const s = globe?.stats?.(), moving = !!s && s.phase === 'sequence' && s.t > seen + .3;
        if (document.hidden || moving) { if (s) seen = s.t; settleTimer = later(sure, 3000); } else reveal();
      };
      cancel(settleTimer); settleTimer = later(sure, (ZERO + WRITE + 8) * 1000);
    }, ms);
  }
  function burst(strokes: number, size: number, dx = 1, dy = .35) {
    for (let k = 0; k < strokes; k++) autoStrokes.push(later(() => {
      const s = k % 2 ? -1 : 1;
      shake(s * size * dx, -s * size * dy * (k % 3 - .5));
      if (k === strokes - 1) letGo(260);
    }, k * 85));
  }

  const hands = new Map<number, { x: number; y: number; far: number }>();
  const onControl = (e: Event) => !!(e.target as Element).closest('.gc-link, .gc-mute, .gc-photo, .gc-sheet, .gc-scrim');
  on(card, 'pointerdown', (e: PointerEvent) => {
    sound.unlock();
    if (e.button > 0 || onControl(e)) return;
    touched = true; stopAuto();
    hands.set(e.pointerId, { x: e.clientX, y: e.clientY, far: 0 });
    try { card.setPointerCapture(e.pointerId); } catch { /* the pointer already left */ }
  });
  on(card, 'pointermove', (e: PointerEvent) => {
    const h = hands.get(e.pointerId); if (!h) return;
    const dx = e.clientX - h.x, dy = e.clientY - h.y;
    h.x = e.clientX; h.y = e.clientY; h.far += Math.hypot(dx, dy);
    if (h.far > 10) shake(dx, dy);
  });
  const lift = (e: PointerEvent) => {
    sound.unlock();
    const h = hands.get(e.pointerId); if (!h) return;
    hands.delete(e.pointerId);
    if (hands.size) return;
    if (h.far > 10) letGo();
    else if (e.type === 'pointerup') {
      // a tap on the globe shakes it; anywhere else, once the show is on, it sends up a rocket
      const box = card.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, g = at?.globe;
      if (g && globe?.launch && !still && card.classList.contains('is-begun') && (!out || Math.hypot(x - g.cx, y - g.cy) > g.r)) { card.classList.remove('is-tap'); globe.launch(x, y); } else burst(4, 16);
    }
    else if (!card.classList.contains('is-begun')) { touched = false; arm(8000); } // the system took the touch away
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(card, type, lift);
  for (const type of ['touchend', 'click', 'keydown']) on(card, type, () => sound.unlock());
  for (const type of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart']) on(card, type, (e: Event) => { if (!(e.target as Element).closest('.gc-photo, .gc-sheet')) e.preventDefault(); }, false);
  on(card, 'touchmove', (e: Event) => { if (!(e.target as Element).closest('.gc-sheet')) e.preventDefault(); }, false); // no scrolling or pull to refresh while shaking
  on(card, 'wheel', (e: WheelEvent) => { if (!(e.target as Element).closest('.gc-sheet')) e.preventDefault(); }, false);

  // a keyboard or a screen reader shakes it too
  on(stage, 'click', (e: MouseEvent) => { if (e.detail === 0 && !still && !card.classList.contains('is-plain')) { touched = true; stopAuto(); live.textContent = t.shaken; burst(10, 34); } });
  on(stage, 'keydown', (e: KeyboardEvent) => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
    if (!d) return;
    e.preventDefault(); touched = true; stopAuto(); shake(d[0] * 34, d[1] * 34); letGo(600);
  }, false);

  // a real shake of the phone, only where the browser offers it without asking
  const Motion = (window as { DeviceMotionEvent?: { requestPermission?: unknown } }).DeviceMotionEvent;
  if (coarse && Motion && typeof Motion.requestPermission !== 'function') {
    on(window, 'devicemotion', (e: DeviceMotionEvent) => {
      const a = e.acceleration;
      if (!a || document.hidden || Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) < 9) return;
      touched = true; stopAuto(); shake((a.x ?? 0) * 3, -(a.y ?? 0) * 3); letGo(600);
    });
  }
  on(window, 'blur', () => { if (hands.size) { hands.clear(); letGo(); } });

  // if nobody touches it, one gentle storm starts by itself
  function arm(ms: number) {
    cancel(autoTimer);
    if (still) return;
    autoTimer = later(() => {
      if (touched || dead) return;
      if (document.hidden) { arm(3000); return; }
      burst(14, 30);
    }, ms);
  }

  on(mute, 'click', () => {
    sound.muted = !sound.muted;
    mute.setAttribute('aria-pressed', String(!sound.muted));
    waves.setAttribute('display', sound.muted ? 'none' : 'inline');
    cross.setAttribute('display', sound.muted ? 'inline' : 'none');
  });

  // ---------- the picture to keep, 1080 x 1350 ----------
  let made: Promise<File> | null = null, file: File | null = null;
  function picture(): Promise<File> {
    return made ??= (async () => {
      await loadFonts(); await stamp.decode().catch(() => {});
      if (!globe || dead) throw new Error('no scene');
      return file = await compose(globe, words);
    })().catch((e) => { made = null; throw e; });
  }
  /** the same picture for another name: a second globe, lit at once, photographed and put away */
  async function foreign(w: Words): Promise<File> {
    await loadFonts(); await stamp.decode().catch(() => {});
    const c = document.createElement('canvas'), blank = document.createElement('canvas'); blank.width = blank.height = 2;
    const o = { name: w.name, greek: w.greek, still: true, words: blank, plates: `${base}plates/`, figure: figureAt(base) };
    const g = card.classList.contains('is-plain') ? plainGlobe(c, o, base, () => poster(w).setting) : await createGlobe(c, o);
    try {
      await Promise.race([g.packed, new Promise((ok) => setTimeout(ok, 4000))]);
      return await compose(g, w);
    } finally { g.destroy(); }
  }
  const poster = (w: Words) => arrange(432, 540, 2.5, { hello: w.hello, message: w.message, sign: w.sign, greek: w.greek }, 6, { top: 50, bottom: 0, left: 0, right: 0 }, 9); // with sky above the glass for the year
  function compose(g3: Globe, w: Words): Promise<File> {
    const p = poster(w);
    const shot = g3.snapshot(1080, 1350, p, paintMask(document.createElement('canvas'), p.setting, 2.5)), sheet_ = document.createElement('canvas'); sheet_.width = 1080; sheet_.height = 1350;
    const g = sheet_.getContext('2d')!;
    g.drawImage(shot, 0, 0, 1080, 1350);
    g.scale(2.5, 2.5);
    if (p.plate) paintPlate(g, p.plate, w.hello, 2.5);
    const { text, setting } = p, { d } = setting.seal;
    const x = text.x + setting.seal.x, y = text.y + setting.seal.y;
    if (stamp.naturalWidth) {
      g.save(); g.shadowColor = 'rgba(14,20,52,.55)'; g.shadowBlur = d * .28; g.shadowOffsetY = d * .2;
      g.drawImage(stamp, x - d / 2, y - d / 2, d, d); g.restore();
    }
    return new Promise<File>((ok, no) => sheet_.toBlob((b) => (b
      ? ok(new File([b], `new-year-${(w.name || 'card').replace(/[^\p{L}\p{N}]+/gu, '-')}.jpg`, { type: 'image/jpeg' })) : no(new Error('toBlob'))), 'image/jpeg', .93));
  }
  function download(f: File) {
    const a = document.createElement('a'), url = URL.createObjectURL(f);
    a.href = url; a.download = f.name; document.body.append(a); a.click(); a.remove();
    later(() => URL.revokeObjectURL(url), 30000);
  }
  function deliver(f: File) {
    // on a phone the share sheet is the way into the photo library; on a computer a plain download is
    if (!coarse) download(f);
    else if (navigator.canShare?.({ files: [f] })) navigator.share({ files: [f] }).catch((e) => { if (e?.name !== 'AbortError') show(f); });
    else show(f);
  }
  // Browsers inside chat apps can neither share nor download: there the picture is shown, to be held and saved.
  function show(f: File) {
    card.querySelector('.gc-photo')?.remove();
    const photo = el('div', 'gc-photo'), img = el('img', ''), shut = el('button', 'gc-link', t.back), url = URL.createObjectURL(f);
    img.src = url; img.alt = words.hello; shut.type = 'button';
    shut.addEventListener('click', () => { photo.remove(); URL.revokeObjectURL(url); keep.focus({ preventScroll: true }); });
    photo.append(el('p', '', t.hold), img, shut); card.append(photo); shut.focus({ preventScroll: true });
  }
  // sharing must start inside the tap, so the picture is normally ready before it
  on(keep, 'click', () => { if (file) deliver(file); else picture().then(deliver).catch((e) => console.warn(e)); });

  // ---------- start ----------
  const observer = new ResizeObserver(measure);
  later(() => card.classList.add('is-late'), 3500);
  void (async () => {
    await Promise.race([loadFonts(), new Promise((ok) => later(() => ok(0), 6000))]);
    if (dead) return;
    measure();
    const opts = { veiled: !!options.rise, name, greek, still, words: mask, plates: `${base}plates/`, figure: figureAt(base) };
    const plain = () => { card.classList.add('is-plain'); return plainGlobe(canvas, opts, base, () => at!.setting); };
    let made_: Globe;
    if (!hasWebGL2()) made_ = plain();
    else try { made_ = await createGlobe(canvas, opts); } catch (e) {
      console.warn(e);
      const fresh = canvas.cloneNode() as HTMLCanvasElement; canvas.replaceWith(fresh); // a canvas keeps its first context type
      card.classList.add('is-plain'); made_ = plainGlobe(fresh, opts, base, () => at!.setting);
    }
    if (dead) { made_.destroy(); return; }
    globe = made_;
    if (import.meta.env.DEV) (window as unknown as { globe: Globe }).globe = globe; // for the test scripts
    globe.on('letter', (i) => sound.letter(i));
    globe.on('window', (i) => sound.window(i));
    globe.on('star', () => sound.star());
    globe.on('count', (i) => sound.count(i));
    globe.on('midnight', () => sound.midnight());
    globe.on('rocket', (v) => sound.rocket(v));
    globe.on('boom', (v) => sound.boom(v));
    globe.on('crackle', (v) => sound.crackle(v));
    globe.on('write', () => reveal());
    globe.tilted = (px) => { for (const e of [plateCanvas, stage]) e.style.translate = px ? `0 ${px}px` : ''; };
    globe.on('settled', () => { cancel(settleTimer); reveal(); });
    observer.observe(card);
    measure();
    const flat = card.classList.contains('is-plain');
    if (flat) await Promise.race([globe.packed, new Promise((ok) => later(() => ok(0), 4000))]); // its picture, before anyone sees it
    if (dead) return;
    skip.remove(); card.classList.add('is-near');
    if (options.rise && globe.opening && !still && !flat) { // the rocket arrives, bursts, and its light shows what stands in the snow
      await options.rise(globe.opening.at());
      if (dead) return;
      globe.opening.burst(); later(() => card.classList.add('is-lit'), 450);
      await new Promise((ok) => later(() => ok(0), 2300));
      if (dead) return;
    } else void options.rise?.(null);
    card.classList.add('is-lit', 'is-ready');
    if (still || flat) reveal(true); else arm(9000);
    // the last seconds of the old year, and the moment itself
    const tick = () => { if (dead) return; const left = newYear - Date.now(); if (left > 864e5) return; engrave(); if (left > 0) later(tick, 1000 - ((Date.now() + 5) % 1000)); };
    tick();
    const wait = newYear - Date.now();
    if (wait > 0 && wait < 864e5 && !still && !flat) later(midnight, wait);
  })();
  /** 00:00 on their own clock: whoever has not shaken it yet gets the whole show, everyone else the finale once more */
  function midnight() {
    if (dead || !globe) return;
    if (!card.classList.contains('is-begun')) { stopAuto(); touched = true; burst(10, 34); return; }
    if (!out || sharing) { later(midnight, 1500); return; }
    live.textContent = words.hello; globe.finale?.();
  }

  return () => {
    dead = true; abort.abort(); observer.disconnect(); timers.forEach(clearTimeout); timers.clear(); if (shotUrl) URL.revokeObjectURL(shotUrl);
    globe?.destroy(); sound.destroy(); card.remove();
  };
}
