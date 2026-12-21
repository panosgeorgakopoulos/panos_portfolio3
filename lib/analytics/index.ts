// The analytics client every component imports. Deliberately tiny: no third-party code here.
// The consent banner, gtag, Clarity and the auto-tracking live in ./runtime, loaded after first render.
//
// Adding an event: add it to EventMap (and to the taxonomy in ANALYTICS.md), then call
//   track('my_event', { section_id: 'contact' });
// Never put personal data or free text in a parameter: no emails, names, typed input.

export type PageType = 'home' | 'privacy' | 'not_found';
export type SectionType = 'hero' | 'project' | 'block' | 'footer' | 'nav' | 'page';
export type ContactMethod = 'email' | 'linkedin' | 'github' | 'x';

export interface EventMap {
  /** A link that belongs to a project: its repo, or a live app. GA4 recommended event. */
  select_content: { content_type: 'project_link' | 'more_work'; content_id: string; link_type: 'repo' | 'live' | 'other'; section_id: string };
  /** First interaction with a project's live demo on this page view. */
  demo_interact: { content_id: string; interaction: Interaction };
  /** First interaction with the hero's neural network on this page view. */
  hero_interact: { interaction: Interaction };
  /** A question put to the Sophie "ask about me" demo. The question text is never sent. */
  ask_question: { answer_kind: 'answer' | 'abstain' | 'clarify'; fact_id?: string; input_source: 'typed' | 'suggestion' };
  /** Someone moved toward getting in touch. Key event. */
  contact_intent: { method: ContactMethod; contact_action: 'open' | 'copy' | 'copy_selection'; section_id: string };
  /** Any link that leaves the site. */
  outbound_click: { link_url: string; link_domain: string; link_type: 'social' | 'project' | 'other'; section_id: string };
  /** An in-site link: navbar anchors, privacy policy, back to home. */
  nav_click: { link_target: string; section_id: string };
  /** A section was at least half on screen for a full second. Once per section per page view. */
  section_view: { section_id: string; section_type: SectionType };
  /** Seconds a section spent on screen while the tab was visible, sent when the tab is hidden or closed. */
  section_engagement: { section_id: string; section_type: SectionType; engaged_seconds: number };
  /** Scroll milestones: 25, 50, 75, 90, 100. */
  scroll_depth: { percent_scrolled: number };
  /** Core Web Vitals and friends, from the web-vitals library. */
  web_vitals: { metric_name: string; metric_value: number; metric_delta: number; metric_rating: string; metric_id: string; debug_target?: string; value: number };
  /** The 404 page was shown. */
  page_not_found: { missing_path: string; referrer_host: string };
  /** The visitor made or changed a consent choice. */
  consent_update: { consent_analytics: Granted; consent_marketing: Granted; consent_trigger: 'first' | 'change' };
}

export type Interaction = 'pointer' | 'keyboard' | 'input';
export type Granted = 'granted' | 'denied';
export type EventName = keyof EventMap;
export type Sink = <K extends EventName>(name: K, params: EventMap[K]) => void;

const MAX_QUEUE = 60;
let sink: Sink | null = null;
const queue: [EventName, unknown][] = [];

/** Record an event. Safe to call before the analytics runtime has loaded, and a no-op without consent in basic mode. */
export function track<K extends EventName>(name: K, params: EventMap[K]): void {
  if (sink) sink(name, params);
  else if (queue.length < MAX_QUEUE) queue.push([name, params]);
}

/** Called once by the runtime: drains anything tracked before it loaded. */
export function setSink(s: Sink): void {
  sink = s;
  for (const [name, params] of queue.splice(0)) s(name, params as EventMap[typeof name]);
}

let runtime: Promise<typeof import('./runtime')> | null = null;
const loadRuntime = () => (runtime ??= import('./runtime'));
let currentPage: PageType | null = null;

/**
 * Boots consent, gtag, Clarity and auto-tracking. Call once per page.
 * Waits for the window load event and then an idle moment, so the runtime never competes with the
 * fonts and hero for bandwidth. Events tracked meanwhile are queued above; web-vitals reads buffered entries.
 */
export function startAnalytics(page: PageType): void {
  currentPage = page;
  const boot = () => { loadRuntime().then(r => r.init(page)).catch(() => { /* blocked by an extension or offline: the site works regardless */ }); };
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(boot, { timeout: 2000 }) : setTimeout(boot, 1));
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

/** Reopens the consent preferences. Wire it to every "Cookie settings" control. */
export function openCookieSettings(): void {
  // Clicked before the delayed boot: start it now, then open the panel once CookieConsent is configured.
  loadRuntime()
    .then(async r => { if (currentPage) await r.init(currentPage); r.showPreferences(); })
    .catch(() => { /* blocked by an extension or offline */ });
}
