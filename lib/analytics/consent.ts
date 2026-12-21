// CookieConsent v3 (orestbida/cookieconsent) configuration: categories and copy. The full cookie list lives on /privacy/.
import * as CookieConsent from 'vanilla-cookieconsent';
import 'vanilla-cookieconsent/dist/cookieconsent.css';
import './consent.css';
import { CONSENT_REVISION, PRIVACY_PATH } from './config';
import { clearPatterns } from './cookies';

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

const policy = `<a href="${PRIVACY_PATH}">privacy policy</a>`;

export function startConsent(h: ConsentHandlers): Promise<void> {
  let prev: ConsentState = { analytics: false, marketing: false };
  let first = false;

  return CookieConsent.run({
    revision: CONSENT_REVISION,
    cookie: { name: 'cc_cookie', expiresAfterDays: 182, sameSite: 'Lax' },
    guiOptions: {
      consentModal: { layout: 'box inline', position: 'bottom left', equalWeightButtons: true, flipButtons: false },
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
            label: 'Cookie choice',
            title: 'Help me improve this site',
            description: `Anonymous stats show me which projects people look at. No ads, nothing personal. Read the ${policy}.`,
            acceptAllBtn: 'Accept',
            acceptNecessaryBtn: 'Reject',
            showPreferencesBtn: 'Settings',
          },
          preferencesModal: {
            title: 'Cookie settings',
            acceptAllBtn: 'Accept all',
            acceptNecessaryBtn: 'Reject all',
            savePreferencesBtn: 'Save',
            closeIconLabel: 'Close',
            sections: [
              {
                description: `Change this any time from “Cookie settings” in the footer. Every cookie is listed in the ${policy}.`,
              },
              {
                title: 'Necessary',
                description: 'Remembers this choice. Always on.',
                linkedCategory: 'necessary',
              },
              {
                title: 'Analytics',
                description: 'Google Analytics and Microsoft Clarity: which pages and projects are viewed and how fast they load. Typed text is masked.',
                linkedCategory: 'analytics',
              },
              {
                title: 'Marketing',
                description: 'Aggregated audience reports from Google signals. No ads, no retargeting.',
                linkedCategory: 'marketing',
              },
            ],
          },
        },
      },
    },
  });
}

export const showPreferences = () => CookieConsent.showPreferences();
