/**
 * Locale + copy helpers (slice S2-shell).
 *
 * `localeFor` is the single language → BCP-47 mapping: it feeds
 * Intl.DateTimeFormat (App date lines) and document.documentElement.lang.
 * `t` is the small inline zh/en selector used by the shell components.
 */

export type Language = "en" | "zh";

export function localeFor(language: Language): string {
  return language === "zh" ? "zh-CN" : "en-US";
}

export function t(language: Language, zh: string, en: string): string {
  return language === "zh" ? zh : en;
}
