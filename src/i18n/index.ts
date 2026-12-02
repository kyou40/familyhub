import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';

// Every interface string lives in en.json (localisation readiness, PRD 10).
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React escapes output
  initImmediate: false,
});

/**
 * Strings of a page that loads on demand (NFR-02): the page adds them when its chunk
 * loads, so they are not in Home's first download. Same file format as en.json.
 */
export function addStrings(bundle: Record<string, unknown>): void {
  i18n.addResourceBundle('en', 'translation', bundle, true, false);
}

export default i18n;
export const t = i18n.t.bind(i18n);
