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

export default i18n;
export const t = i18n.t.bind(i18n);
