export const LANGUAGES = [
  { code: 'en', name: 'English', locale: 'en-US' },
  { code: 'fr', name: 'Français', locale: 'fr-FR' },
  { code: 'de', name: 'Deutsch', locale: 'de-DE' },
  { code: 'es', name: 'Español', locale: 'es-ES' },
  { code: 'it', name: 'Italiano', locale: 'it-IT' },
  { code: 'cs', name: 'Čeština', locale: 'cs-CZ' },
] as const

export type AppLang = (typeof LANGUAGES)[number]['code']

export function speechLocale(lang: AppLang): string {
  return LANGUAGES.find((l) => l.code === lang)?.locale ?? 'en-US'
}

export function languageName(lang: AppLang): string {
  return LANGUAGES.find((l) => l.code === lang)?.name ?? 'English'
}
