import i18n, { type BackendModule, type ResourceKey } from "i18next";
import { initReactI18next } from "react-i18next";

/** Uzbek (Latin) is the default; Russian is scaffolded and hidden until translated. */
export const LANGUAGES = [
  { code: "uz", label: "Oʻzbekcha", locale: "uz-Latn-UZ", enabled: true },
  { code: "en", label: "English", locale: "en-GB", enabled: true },
  { code: "ru", label: "Русский", locale: "ru-RU", enabled: false },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

const STORAGE_KEY = "acl.lang";

/**
 * Each locale is its own chunk, fetched the first time it is needed, so a visitor downloads
 * one language instead of all of them (about 100 kB of strings each).
 */
const LOCALES: Record<LanguageCode, () => Promise<{ default: ResourceKey }>> = {
  uz: () => import("./locales/uz.json"),
  en: () => import("./locales/en.json"),
  ru: () => import("./locales/ru.json"),
};

const localeChunks: BackendModule = {
  type: "backend",
  init: () => undefined,
  read(language, _namespace, callback) {
    const load = LOCALES[language as LanguageCode] as (typeof LOCALES)[LanguageCode] | undefined;
    if (!load) {
      callback(new Error(`Unknown language "${language}"`), false);
      return;
    }
    load().then(
      (module) => callback(null, module.default),
      (error: unknown) => callback(error instanceof Error ? error : String(error), false),
    );
  },
};

function initialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && LANGUAGES.some((l) => l.code === saved && l.enabled)) return saved as LanguageCode;
  } catch {
    // storage unavailable (private mode): fall through to the default
  }
  return "uz";
}

/** Resolves once the first language has loaded; render the app after it. */
export const i18nReady = i18n
  .use(localeChunks)
  .use(initReactI18next)
  .init({
    lng: initialLanguage(),
    supportedLngs: LANGUAGES.map((l) => l.code),
    // Uzbek and English carry every key (locales.test.ts), so only the partial Russian
    // file falls back, and an Uzbek visitor never downloads the English strings.
    fallbackLng: { ru: ["en"], default: [] },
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
document.documentElement.lang = initialLanguage();

/**
 * Switches language once its strings have arrived. If the download fails the page stays
 * in the current language instead of showing raw keys.
 */
export async function setLanguage(code: LanguageCode): Promise<void> {
  await i18n.loadLanguages(code);
  if (i18n.hasResourceBundle(code, "translation")) await i18n.changeLanguage(code);
}

export function localeOf(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.locale ?? "en-GB";
}

export default i18n;
