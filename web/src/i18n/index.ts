import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import ru from "./locales/ru.json";
import uz from "./locales/uz.json";

/** Uzbek (Latin) is the default; Russian is scaffolded and hidden until translated. */
export const LANGUAGES = [
  { code: "uz", label: "Oʻzbekcha", locale: "uz-Latn-UZ", enabled: true },
  { code: "en", label: "English", locale: "en-GB", enabled: true },
  { code: "ru", label: "Русский", locale: "ru-RU", enabled: false },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

const STORAGE_KEY = "acl.lang";

function initialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && LANGUAGES.some((l) => l.code === saved && l.enabled)) return saved as LanguageCode;
  } catch {
    // storage unavailable (private mode): fall through to the default
  }
  return "uz";
}

void i18n.use(initReactI18next).init({
  resources: { uz: { translation: uz }, en: { translation: en }, ru: { translation: ru } },
  lng: initialLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  returnNull: false,
});

i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    // ignore
  }
});
document.documentElement.lang = i18n.language;

export function localeOf(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.locale ?? "en-GB";
}

export default i18n;
