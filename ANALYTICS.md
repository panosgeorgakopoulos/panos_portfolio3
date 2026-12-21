# Analytics, consent and privacy

How panosgeorgakopoulos.gr measures visits, what it asks permission for, and what is left to do in the GA4 and Clarity admin screens.

## At a glance

| Piece | Where |
| --- | --- |
| All switches (GA4 ID, Clarity ID, consent mode, storage keys) | [`lib/analytics/config.ts`](lib/analytics/config.ts) |
| `track()` and the typed event map; the only import components need | [`lib/analytics/index.ts`](lib/analytics/index.ts) |
| Boot order, Consent Mode v2, gtag and Clarity loaders, owner switches, attribution | [`lib/analytics/runtime.ts`](lib/analytics/runtime.ts) |
| Banner config and copy (CookieConsent v3) | [`lib/analytics/consent.ts`](lib/analytics/consent.ts), styled by [`consent.css`](lib/analytics/consent.css) |
| Everything stored on a device: one list, used by the banner, `/privacy/` and cookie clean-up | [`lib/analytics/cookies.ts`](lib/analytics/cookies.ts) |
| Link clicks, demos, section visibility and dwell time, scroll depth | [`lib/analytics/autotrack.ts`](lib/analytics/autotrack.ts) |
| Core Web Vitals | [`lib/analytics/vitals.ts`](lib/analytics/vitals.ts) |
| Privacy policy / 404 page | [`privacy/index.html`](privacy/index.html), [`404.html`](404.html), entry [`pages/subpage.ts`](pages/subpage.ts) |
| Content-Security-Policy (build-time `<meta>`) | `contentSecurityPolicy()` in [`vite.config.ts`](vite.config.ts) |
| Tagged links for applications | [`scripts/utm.mjs`](scripts/utm.mjs), `npm run utm` |

The heavy part (CookieConsent, gtag, Clarity, web-vitals) is a separate chunk loaded after the window `load` event and an idle callback, so it never competes with the hero for bandwidth. Events tracked before it arrives are queued.

## How consent works

1. Owner switches are read and stripped from the URL (see below).
2. Consent Mode v2 defaults: `analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization` all `denied`, `wait_for_update: 500`, `ads_data_redaction: true`.
3. `CONSENT_MODE = 'advanced'` (default): gtag.js is requested.
4. CookieConsent starts. If a choice is stored, `gtag('consent', 'update', …)` runs now, before the config.
5. `gtag('config', 'G-N97G96T3CN')` sends the page_view.

| Category | Google Consent Mode | Clarity |
| --- | --- | --- |
| `necessary` (always on) | — | — |
| `analytics` | `analytics_storage` | loaded only when granted; `consentv2.analytics_Storage` |
| `marketing` | `ad_storage`, `ad_user_data`, `ad_personalization` (enables Google signals) | `consentv2.ad_Storage` |

- **No choice / Reject all**: no `_ga*` or Clarity cookies. In advanced mode Google receives cookieless, identifier-free pings (`gcs=G100`), which feed GA4's modelling.
- **Accept**: consent update → `_ga`, `_ga_N97G96T3CN` set (`gcs=G111`), Clarity loads, first-touch attribution is saved to sessionStorage.
- **Withdrawn later** (footer → Cookie settings): consent updated to denied, `_ga*` / `_clck` / `_clsk` / `_gcl_*` deleted. If Clarity was running it gets `consent(false)` and the page reloads without it.

**Advanced vs basic.** Advanced mode is what you asked for and gives GA4 modelled data for people who decline. Some EU regulators argue the cookieless pings themselves need consent. If you'd rather not carry that risk, set `CONSENT_MODE = 'basic'`. gtag.js is then not loaded at all until someone accepts, and events from that page view are sent on acceptance. The privacy policy section "What happens if you decline" describes advanced mode; edit it if you switch.

Bump `CONSENT_REVISION` whenever processors or categories change: everyone is asked again.

## Event taxonomy

Every event carries, via the `gtag('config')` call: `page_type` (`home` | `privacy` | `not_found`), the first-touch attribution params `ft_source`, `ft_medium`, `ft_campaign`, `ft_content`, `ft_term`, `ft_referrer` (where present), and `traffic_type=internal` on your own devices.

`section_id` means the same thing everywhere: the page region an element sits in. `hero`, a project slug (`laygrounded`, `sophie`, `medbot`, `nexus`, `metascribe`, `panhellenic`), `more`, `record`, `contact`, `nav`, or a `/privacy/` section id.

| Event | Fires when | Parameters | GA4 status |
| --- | --- | --- | --- |
| `page_view` | each page load | (automatic) + common params | automatic |
| `select_content` | a project's repo/live link, or a More-work item | `content_type` (`project_link` \| `more_work`), `content_id` (project slug), `link_type` (`repo` \| `live` \| `other`), `section_id` | recommended |
| `contact_intent` | email link, Copy button, hand-copying the address, LinkedIn/GitHub/X profile link (outside project sections) | `method` (`email` \| `linkedin` \| `github` \| `x`), `contact_action` (`open` \| `copy` \| `copy_selection`), `section_id` | custom, **key event** |
| `outbound_click` | any link off the site | `link_url` (no query string), `link_domain`, `link_type` (`project` \| `social` \| `other`), `section_id` | custom |
| `nav_click` | in-site links (navbar anchors, Privacy, back to portfolio) | `link_target` (`#work`, `/privacy/`, …), `section_id` | custom |
| `section_view` | a section is ≥ 50 % on screen (or fills half the viewport) for 1 s; once per section per page | `section_id`, `section_type` (`hero` \| `project` \| `block` \| `footer`) | custom |
| `section_engagement` | tab hidden / page left; one per section seen ≥ 1 s since the last report | `section_id`, `section_type`, `engaged_seconds` | custom |
| `scroll_depth` | 25, 50, 75, 90, 100 % | `percent_scrolled` | custom |
| `demo_interact` | first pointer/key/input in a project's live demo per page view | `content_id` (project slug), `interaction` (`pointer` \| `keyboard` \| `input`) | custom |
| `hero_interact` | first interaction with the 3D network | `interaction` | custom |
| `ask_question` | a question in the Sophie demo (the text is never sent) | `answer_kind` (`answer` \| `abstain` \| `clarify`), `fact_id`, `input_source` (`typed` \| `suggestion`) | custom |
| `web_vitals` | LCP, INP, CLS, FCP, TTFB, once each when final | `metric_name`, `metric_value`, `metric_delta`, `metric_rating`, `metric_id`, `debug_target` (CSS selector of the culprit element), `value` (ms; CLS × 1000) | custom |
| `page_not_found` | the GitHub Pages 404 page | `missing_path` (path only), `referrer_host` | custom |
| `consent_update` | first choice and every later change | `consent_analytics`, `consent_marketing` (`granted` \| `denied`), `consent_trigger` (`first` \| `change`) | custom |

Adding an event: add its params to `EventMap` in `lib/analytics/index.ts`, add a row above, then `track('my_event', {...})`. TypeScript rejects unknown events or wrong params. Never put emails, names or typed text in a parameter.

## GA4: custom definitions to register

Admin → Data display → Custom definitions. All **event-scoped**. `link_url`, `link_domain`, `percent_scrolled`, `content_type` are GA4 built-ins and need no registration.

| Dimension name | Event parameter |
| --- | --- |
| Section | `section_id` |
| Section type | `section_type` |
| Page type | `page_type` |
| Content ID | `content_id` (skip if your property already shows a built-in "Content ID") |
| Link type | `link_type` |
| Link target | `link_target` |
| Contact method | `method` |
| Contact action | `contact_action` |
| Interaction | `interaction` |
| Answer kind | `answer_kind` |
| Fact ID | `fact_id` |
| Input source | `input_source` |
| Metric name | `metric_name` |
| Metric rating | `metric_rating` |
| Debug target | `debug_target` |
| Missing path | `missing_path` |
| Referrer host | `referrer_host` |
| Consent analytics | `consent_analytics` |
| Consent marketing | `consent_marketing` |
| Consent trigger | `consent_trigger` |
| First touch source | `ft_source` |
| First touch medium | `ft_medium` |
| First touch campaign | `ft_campaign` |
| First touch content | `ft_content` |
| First touch term | `ft_term` |
| First touch referrer | `ft_referrer` |

That is 26 of the 50 event-scoped slots.

| Metric name | Event parameter | Unit |
| --- | --- | --- |
| Section engaged time | `engaged_seconds` | Time → Seconds |
| Web vital value | `metric_value` | Standard |

Definitions only collect from the moment they are registered. Register them before you share links.

## Key events to mark

Admin → Data display → Events (they appear after their first hit; or create them in Key events):

- `contact_intent`: the closest thing this site has to a conversion.
- Optional: `select_content` (someone opened a project's code or live app).

## Internal traffic (your own visits)

- Visit any page with `?internal=1` on each of your browsers and devices. A `pg_internal` flag goes into localStorage, and every hit from then on carries `traffic_type=internal` (Clarity gets the same tag). The parameter is removed from the address bar straight away.
- `?internal=0` clears it.
- `?ga_debug=1` sends that browser session's events to GA4 **DebugView** (`?ga_debug=0` stops it). Internal hits are dropped by the active Internal Traffic filter before DebugView, so debug with `?internal=0&ga_debug=1` and switch back with `?internal=1` afterwards.

## Tagged links per application

```sh
npm run utm -- --source revolut --campaign grad-2027
# https://panosgeorgakopoulos.gr/?utm_source=revolut&utm_medium=application&utm_campaign=grad-2027&utm_content=cv

npm run utm -- --source "Bending Spoons" --campaign backend-intern --content cover-letter --medium email
```

Values are lower-cased and hyphenated, so "Revolut" and "revolut" never split into two sources. Defaults: `--medium application`, `--content cv`, `--path /`. Find visits under Reports → Acquisition → Traffic acquisition (Session source / medium, Session campaign), or filter any event by the `ft_*` dimensions. Those survive a move to `/privacy/` within the same session once the visitor has accepted analytics. In Clarity, filter recordings by the `ft_source` / `ft_campaign` custom tags.

## Microsoft Clarity

Project ID: **`zv0d4n2rdq`** ("My personal website", industry Careers & Education), set in `CLARITY_PROJECT_ID` in `lib/analytics/config.ts`. The build adds Clarity's origins to the CSP and lists Clarity's cookies on `/privacy/`. Emptying the ID turns Clarity off completely: it is then never loaded or contacted.

Clarity loads only after a visitor accepts analytics, and is told the consent state through `consentv2`. Rejecting later clears `_clck` / `_clsk`, calls `clarity('consent', false)` and reloads the page clean.

Project settings, checked on 2026-12-21:

- **Masking: Balanced** (Microsoft's default). Everything typed into a field is masked, as is text that looks sensitive (emails, numbers). The Sophie and MedBot demos, where typed text is echoed back, also carry `data-clarity-mask="true"`, so they are masked entirely. Strict would mask every heading too and make replays unreadable.
- **Cookies: On.** Needed to stitch pages into one recording. Safe, because the script itself only loads after consent.
- **Bot detection: On.**
- **Google Analytics integration: connected** (by you, under Settings → Setup).
- **IP blocking: none.** Your own visits are tagged `traffic_type=internal` instead (open the site once with `?internal=1` on each device); filter recordings by that custom tag.

## GA4 admin checklist

Done on 2026-12-21 (property `a376985265p515473769`, stream "Personal Website", G-N97G96T3CN):

- [x] All 26 custom dimensions and 2 custom metrics above registered (event scope). GA4 does not allow hyphens in display names, hence "First touch source" etc.
- [x] `contact_intent` marked as a key event.
- [x] Enhanced measurement: "Scrolls" and "Outbound clicks" switched off (the site sends `scroll_depth` and `outbound_click`). Page views, site search, form interactions, video engagement and file downloads left on.
- [x] Data filters → "Internal Traffic" (`traffic_type` = `internal`, exclude) set to **Active**. Visit the site once with `?internal=1` on every device you use.
- [x] Data retention: already 14 months.
- [x] DebugView spot-check (2026-12-21): events and their parameters arrive. Because the Internal Traffic filter is Active, internal hits do **not** show in DebugView either; to debug, open `/?internal=0&ga_debug=1`, then `/?internal=1` again when done.
- [x] Google signals: on (all regions). Only used for visitors who accept the marketing category.

Still open:

- [ ] Admin → Data streams → Configure tag settings → **List unwanted referrals**: only if job portals show up as referrers.

## Security headers

GitHub Pages cannot send response headers, so `index.html`, `privacy/index.html` and `404.html` carry:

- `<meta name="referrer" content="strict-origin-when-cross-origin">`
- a `<meta http-equiv="Content-Security-Policy">` injected at build time (not in `npm run dev`, whose HMR needs inline scripts). It allows `'self'` plus Google's documented GA4 + Google signals origins (with `google.gr` for Greek visitors' audience pings), and Clarity's only when a Clarity ID is set. No inline scripts, no inline styles, no frames, no plugins. A meta CSP cannot set `frame-ancestors` or reporting. If you link Google Ads later, Google may need `frame-src https://td.doubleclick.net`.
- Fonts are never inlined as `data:` URIs (`assetsInlineLimit` in `vite.config.ts`), so `font-src` stays `'self'`.
