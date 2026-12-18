// Page-wide tracking by observation, so components stay free of analytics code:
// link clicks, first demo/hero interactions, email copies, section visibility and dwell time, scroll depth.
import { track, type ContactMethod, type Interaction, type PageType, type SectionType } from './index';

const SOCIAL: Record<string, ContactMethod> = {
  'linkedin.com': 'linkedin',
  'github.com': 'github',
  'x.com': 'x',
  'twitter.com': 'x',
};
const DOC_EXT = /\.(pdf|docx?|odt|rtf|pptx?|key|zip)$/i;
const CV_NAME = /(^|[^a-z])(cv|resume|résumé|curriculum)([^a-z]|$)/i;

const bareHost = (h: string) => h.replace(/^www\./, '');
const socialOf = (host: string): ContactMethod | undefined => SOCIAL[bareHost(host)];

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/** The page region an element belongs to, named the same way in every event. */
export function sectionOf(el: Element): { id: string; type: SectionType } {
  if (el.closest('nav')) return { id: 'nav', type: 'nav' };
  const s = el.closest('section[id], header[id], footer[id], [data-section]');
  if (!s) return { id: 'page', type: 'page' };
  return { id: sectionId(s), type: sectionType(s) };
}
const sectionId = (s: Element) => (s as HTMLElement).dataset.section || (s.id === 'top' ? 'hero' : s.id);
const sectionType = (s: Element): SectionType =>
  s.id === 'top' ? 'hero' : s.tagName === 'FOOTER' ? 'footer' : s.classList.contains('project') ? 'project' : 'block';

// ---------- clicks ----------

function onClick(e: MouseEvent) {
  if (e.type === 'auxclick' && e.button !== 1) return;
  const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!a) return;
  const section = sectionOf(a).id;
  const href = a.getAttribute('href') || '';

  if (href.startsWith('mailto:')) {
    track('contact_intent', { method: 'email', contact_action: 'open', section_id: section });
    return;
  }

  let url: URL;
  try { url = new URL(a.href, location.href); } catch { return; }
  if (!/^https?:$/.test(url.protocol)) return;

  const path = url.pathname;
  const ext = DOC_EXT.exec(path)?.[1]?.toLowerCase();
  const fileName = decodeURIComponent(path.split('/').pop() || '');
  if (ext) {
    track('file_download', {
      file_name: fileName,
      file_extension: ext,
      file_category: CV_NAME.test(fileName) || a.hasAttribute('data-cv') ? 'cv' : 'other',
      link_url: url.origin + url.pathname,
      section_id: section,
    });
  }

  if (url.host === location.host) {
    if (!ext) track('nav_click', { link_target: url.hash || url.pathname, section_id: section });
    return;
  }

  const project = a.closest('section.project');
  const more = a.closest('#more');
  const social = socialOf(url.hostname);
  const linkType = project || more ? 'project' : social ? 'social' : 'other';

  track('outbound_click', { link_url: url.origin + url.pathname, link_domain: bareHost(url.hostname), link_type: linkType, section_id: section });

  if (project || more) {
    const title = a.querySelector('.more-title, h3')?.textContent || a.closest('article')?.querySelector('h3')?.textContent || '';
    track('select_content', {
      content_type: project ? 'project_link' : 'more_work',
      content_id: project ? project.id : slug(title) || bareHost(url.hostname),
      link_type: bareHost(url.hostname) === 'github.com' ? 'repo' : 'live',
      section_id: section,
    });
  } else if (social) {
    track('contact_intent', { method: social, contact_action: 'open', section_id: section });
  }
}

// ---------- first interaction with demos and the hero network ----------

function interactionTracker() {
  const seen = new Set<string>();
  return (e: Event) => {
    const t = e.target as Element | null;
    if (!t?.closest) return;
    const kind: Interaction = e.type === 'keydown' ? 'keyboard' : e.type === 'input' ? 'input' : 'pointer';
    if (e.type === 'keydown' && ['Tab', 'Shift', 'Escape'].includes((e as KeyboardEvent).key)) return;

    const demo = t.closest('.proj-demo');
    if (demo) {
      const id = demo.closest('section.project')?.id;
      if (id && !seen.has(id)) { seen.add(id); track('demo_interact', { content_id: id, interaction: kind }); }
      return;
    }
    if (t.closest('.hero-net') && !seen.has('hero')) {
      seen.add('hero');
      track('hero_interact', { interaction: kind });
    }
  };
}

// Copying the email address by hand counts as contact intent too. The selection itself is never sent.
// The address is read from the page's own mailto link, so this module doesn't pull site content into its chunk.
const pageEmail = () => document.querySelector<HTMLAnchorElement>('a[href^="mailto:"]')?.href.slice(7).split('?')[0] || '';

function onCopy() {
  const sel = window.getSelection();
  const email = pageEmail();
  if (!email || !String(sel ?? '').includes(email)) return;
  const node = sel?.anchorNode;
  const el = node instanceof Element ? node : node?.parentElement;
  track('contact_intent', { method: 'email', contact_action: 'copy_selection', section_id: el ? sectionOf(el).id : 'page' });
}

// ---------- sections: seen, and for how long ----------

interface SectionClock { id: string; type: SectionType; visible: boolean; since: number; accrued: number; sent: number; viewed: boolean; timer: number }

function trackSections(selector: string) {
  const els = Array.from(document.querySelectorAll(selector));
  if (!els.length || !('IntersectionObserver' in window)) return;

  const clocks = new Map<Element, SectionClock>();
  els.forEach(el => clocks.set(el, { id: sectionId(el), type: sectionType(el), visible: false, since: 0, accrued: 0, sent: 0, viewed: false, timer: 0 }));
  const now = () => performance.now();
  const tabVisible = () => document.visibilityState === 'visible';

  const start = (c: SectionClock) => {
    c.since = now();
    if (!c.viewed && !c.timer) {
      c.timer = window.setTimeout(() => {
        c.timer = 0;
        if (c.visible && tabVisible() && !c.viewed) { c.viewed = true; track('section_view', { section_id: c.id, section_type: c.type }); }
      }, 1000);
    }
  };
  const stop = (c: SectionClock) => {
    if (c.since) c.accrued += now() - c.since;
    c.since = 0;
    if (c.timer) { clearTimeout(c.timer); c.timer = 0; }
  };

  // "Seen" means half of the section, or half of the screen for sections taller than the viewport.
  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      const c = clocks.get(e.target)!;
      const on = e.isIntersecting && (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= window.innerHeight * 0.5);
      if (on === c.visible) continue;
      c.visible = on;
      if (on && tabVisible()) start(c); else stop(c);
    }
  }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
  els.forEach(el => io.observe(el));

  const flush = () => {
    clocks.forEach(c => {
      if (c.visible) { stop(c); }
      const delta = c.accrued - c.sent;
      if (delta >= 1000) {
        c.sent = c.accrued;
        track('section_engagement', { section_id: c.id, section_type: c.type, engaged_seconds: Math.round(delta / 1000) });
      }
    });
  };

  document.addEventListener('visibilitychange', () => {
    if (!tabVisible()) flush();
    else clocks.forEach(c => { if (c.visible) start(c); });
  });
  // pagehide covers bfcache navigations, where visibilitychange can be skipped.
  window.addEventListener('pagehide', flush);
}

// ---------- scroll depth ----------

function trackScroll() {
  const marks = [25, 50, 75, 90, 100];
  let next = 0;
  let raf = 0;
  const check = () => {
    raf = 0;
    const doc = document.documentElement;
    const max = doc.scrollHeight;
    if (max <= 0) return;
    const pct = ((window.scrollY + window.innerHeight) / max) * 100;
    while (next < marks.length && pct >= marks[next] - 0.5) {
      track('scroll_depth', { percent_scrolled: marks[next] });
      next++;
    }
    if (next >= marks.length) window.removeEventListener('scroll', queue);
  };
  const queue = () => { if (!raf) raf = requestAnimationFrame(check); };
  // Milestones are only checked once the visitor scrolls: what fits on first paint doesn't count as scrolling.
  window.addEventListener('scroll', queue, { passive: true });
}

// ---------- boot ----------

const SECTIONS: Record<PageType, string> = {
  home: '#top, main section[id], footer#contact',
  privacy: 'main section[id]',
  not_found: '',
};

export function startAutotrack(page: PageType) {
  document.addEventListener('click', onClick, true);
  document.addEventListener('auxclick', onClick, true);
  const interact = interactionTracker();
  for (const type of ['pointerdown', 'keydown', 'input'] as const) document.addEventListener(type, interact, { capture: true, passive: true });
  document.addEventListener('copy', onCopy);
  if (SECTIONS[page]) trackSections(SECTIONS[page]);
  if (page !== 'not_found') trackScroll();
}
