/// <reference types="vite/client" />
// The page a card link opens: only the card, nothing of the website. While it loads, a rocket climbs (open.css);
// when the scene is ready the rocket flies to its place in the sky and the engine takes over with the burst.
import { cardLink, greeting, IN_SEASON, readLink, still } from './names';
import { mount, type Words } from './globe/card';

/** What a card says: in the language of the name it is for, signed by whoever sends it. */
const wordsFor = (name: string, from: string): Words => {
  const greek = /\p{Script=Greek}/u.test(name);
  return {
    name, greek, hello: greeting(greek), forwarded: !!from,
    message: greek ? 'Σου εύχομαι υγεία, αγαπημένους ανθρώπους γύρω σου και πολλές αφορμές για γιορτή. Να έχεις ένα υπέροχο 2027!' : 'I hope 2027 brings you good health, good people and plenty of reasons to celebrate. Have a brilliant year!',
    sign: from || (greek ? 'Πάνος' : 'Panos'),
  };
};

const root = document.getElementById('card')!, night = document.querySelector<HTMLElement>('.open')!, rocket = night.querySelector<HTMLElement>('.open-rocket')!;

/** The rocket's last stretch, to `at` (css px). Settles when it is there; without a place to go, the night just gives way. */
async function rise(at: { x: number; y: number } | null) {
  if (!at) { night.classList.add('is-near', 'is-done'); window.setTimeout(() => night.remove(), 700); return; }
  night.classList.add('is-near');
  const from = new DOMMatrixReadOnly(getComputedStyle(rocket).transform), box = rocket.getBoundingClientRect();
  const dx = at.x - box.left, dy = at.y - box.top, ms = Math.max(420, Math.min(900, Math.hypot(dx, dy) * 1.5));
  const fly = rocket.animate([{ transform: `translate(${from.m41}px, ${from.m42}px)` }, { transform: `translate(${from.m41 + dx}px, ${from.m42 + dy}px)` }], { duration: ms, easing: 'cubic-bezier(.25, .1, .3, 1)', fill: 'forwards' });
  await Promise.race([fly.finished.catch(() => {}), new Promise((ok) => setTimeout(ok, ms + 400))]);
  night.classList.add('is-burst'); window.setTimeout(() => night.remove(), 200);
}

if (!IN_SEASON) location.replace('/');
else {
  const { name, from } = readLink(location.hash);
  document.documentElement.lang = /\p{Script=Greek}/u.test(name) ? 'el' : 'en';
  mount(root, wordsFor(name, from), {
    base: '/xmas/globe/', link: cardLink, words: wordsFor, rise,
    onLeave: () => { root.classList.add('is-leaving'); window.setTimeout(() => location.assign('/'), still() ? 0 : 480); },
  });
  // back from the site, or another name in the same tab
  window.addEventListener('pageshow', () => root.classList.remove('is-leaving'));
  window.addEventListener('hashchange', () => location.reload());
}
