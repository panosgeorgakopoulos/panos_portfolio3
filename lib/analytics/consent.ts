// CookieConsent v3 (orestbida/cookieconsent) configuration: categories, copy, and the cookie tables.
import * as CookieConsent from 'vanilla-cookieconsent';
import 'vanilla-cookieconsent/dist/cookieconsent.css';
import './consent.css';
import { CONSENT_REVISION, CONTACT_EMAIL, PRIVACY_PATH } from './config';
import { clearPatterns, itemsFor, type Category } from './cookies';

export interface ConsentState { analytics: boolean; marketing: boolean }

export interface ConsentHandlers {
  /** First choice, and on every page load once a choice exists. */
  onConsent: (s: ConsentState, first: boolean) => void;
  /** A later change made from the preferences modal. */
  onChange: (s: ConsentState, prev: ConsentState) => void;
}

const read = (): ConsentState => ({
  analytics: CookieConsent.acceptedCategory('analytics'),
  marketing: CookieConsent.acceptedCategory('marketing'),
});

const table = (c: Category) => {
  const rows = itemsFor(c);
  return rows.length === 0 ? undefined : {
    caption: 'Cookies and storage in this category',
    headers: { name: 'Name', provider: 'Set by', expiry: 'Expires', purpose: 'Purpose' },
    body: rows.map(({ name, provider, expiry, purpose }) => ({ name, provider, expiry, purpose })),
  };
};

const policy = `<a href="${PRIVACY_PATH}">Privacy policy</a>`;

export function startConsent(h: ConsentHandlers): Promise<void> {
  let prev: ConsentState = { analytics: false, marketing: false };
  let first = false;

  return CookieConsent.run({
    revision: CONSENT_REVISION,
    cookie: { name: 'cc_cookie', expiresAfterDays: 182, sameSite: 'Lax' },
    guiOptions: {
      consentModal: { layout: 'box wide', position: 'bottom left', equalWeightButtons: true, flipButtons: false },
      preferencesModal: { layout: 'box', equalWeightButtons: true, flipButtons: false },
    },
    disablePageInteraction: false,

    categories: {
      necessary: { enabled: true, readOnly: true },
      analytics: { autoClear: { cookies: clearPatterns('analytics').map(name => ({ name })) } },
      marketing: { autoClear: { cookies: clearPatterns('marketing').map(name => ({ name })) } },
    },

    // On the very first choice CookieConsent calls onFirstConsent, then onConsent.
    onFirstConsent: () => { first = true; },
    onConsent: () => {
      const s = read();
      prev = s;
      h.onConsent(s, first);
      first = false;
    },
    onChange: () => {
      const s = read();
      const before = prev;
      prev = s;
      h.onChange(s, before);
    },

    language: {
      default: 'en',
      translations: {
        en: {
          consentModal: {
            label: 'Privacy choices',
            title: 'Can I measure your visit?',
            description:
              'With your permission, Google Analytics and Microsoft Clarity record which projects you look at, what you click and how fast pages load, so I can see what is worth improving. ' +
              'Nothing is stored for analytics unless you accept, and you can change your mind at any time from “Cookie settings” in the footer.',
            acceptAllBtn: 'Accept all',
            acceptNecessaryBtn: 'Reject all',
            showPreferencesBtn: 'Choose',
            footer: policy,
          },
          preferencesModal: {
            title: 'Privacy preferences',
            acceptAllBtn: 'Accept all',
            acceptNecessaryBtn: 'Reject all',
            savePreferencesBtn: 'Save choices',
            closeIconLabel: 'Close',
            serviceCounterLabel: 'Service|Services',
            sections: [
              {
                description: 'Choose what this site may measure. Your choice is stored for six months; “Cookie settings” at the bottom of every page brings this panel back.',
              },
              {
                title: 'Strictly necessary <span class="pm__badge">Always on</span>',
                description: 'Remembers the choice you make here. Nothing in this category identifies you or is shared with anyone.',
                linkedCategory: 'necessary',
                cookieTable: table('necessary'),
              },
              {
                title: 'Analytics',
                description:
                  'Google Analytics 4 and Microsoft Clarity measure which sections and projects are viewed, which links are clicked, how far pages are scrolled and how quickly they load. ' +
                  'Clarity also records anonymised session replays and heatmaps; anything typed into the page is masked before it leaves your browser. No names, email addresses or typed text are sent.',
                linkedCategory: 'analytics',
                cookieTable: table('analytics'),
              },
              {
                title: 'Marketing',
                description:
                  'Lets Google use the analytics data for Google signals: aggregated, anonymised reports on audience interests and devices for visitors signed in to Google. ' +
                  'This site shows no ads and does not retarget you.',
                linkedCategory: 'marketing',
                cookieTable: table('marketing'),
              },
              {
                title: 'More information',
                description: `Details on what is collected, how long it is kept and your rights are in the ${policy}. Questions: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.`,
              },
            ],
          },
        },
      },
    },
  });
}

export const showPreferences = () => CookieConsent.showPreferences();
