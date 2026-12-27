import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { type AppLang, LANGUAGES, speechLocale } from './languages'
import { flattenDict, type FlatDict, type PluralDict } from './types'
import en, { examples as enExamples } from './dictionaries/en'
import fr, { examples as frExamples } from './dictionaries/fr'
import de, { examples as deExamples } from './dictionaries/de'
import es, { examples as esExamples } from './dictionaries/es'
import it, { examples as itExamples } from './dictionaries/it'
import cs, { examples as csExamples } from './dictionaries/cs'

const STORAGE_KEY = 'foody.lang'

const SECURITY_QUESTION_COUNT = 7

const pluralRulesCache: Record<string, Intl.PluralRules> = {}

function pluralRule(locale: string, count: number): Intl.LDMLPluralRule {
  let rules = pluralRulesCache[locale]
  if (!rules) {
    rules = new Intl.PluralRules(locale)
    pluralRulesCache[locale] = rules
  }
  return rules.select(count)
}

type DictBundle = { s: FlatDict; p: PluralDict }
const BUNDLES: Record<AppLang, DictBundle> = {
  en: flattenDict(en),
  fr: flattenDict(fr),
  de: flattenDict(de),
  es: flattenDict(es),
  it: flattenDict(it),
  cs: flattenDict(cs),
}
const EXAMPLES: Record<AppLang, readonly string[]> = {
  en: enExamples,
  fr: frExamples,
  de: deExamples,
  es: esExamples,
  it: itExamples,
  cs: csExamples,
}

export type TParams = Record<string, string | number>

export function formatT(template: string, params?: TParams): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    params[key] != null ? String(params[key]) : `{${key}}`,
  )
}

export interface I18nValue {
  lang: AppLang
  locale: string
  setLang: (lang: AppLang) => void
  t: (key: string, params?: TParams) => string
  tN: (key: string, count: number, params?: TParams) => string
  examples: readonly string[]
  securityQuestions: readonly string[]
  fridgeCategory: (category: string) => string
}

const I18nContext = createContext<I18nValue | null>(null)

function detectLang(): AppLang {
  const isKnown = (code: string): code is AppLang => code in BUNDLES
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && isKnown(saved)) return saved
  } catch {
    /* storage unavailable */
  }
  try {
    const nav = navigator.language?.slice(0, 2).toLowerCase()
    if (nav && isKnown(nav)) return nav
  } catch {
    /* no navigator */
  }
  return 'en'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => detectLang())

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setLang = useCallback((next: AppLang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* storage unavailable */
    }
  }, [])

  const t = useCallback(
    (key: string, params?: TParams) => {
      const bundle = BUNDLES[lang] ?? BUNDLES.en
      const template = bundle.s[key] ?? BUNDLES.en.s[key] ?? key
      return formatT(template, params)
    },
    [lang],
  )

  const tN = useCallback(
    (key: string, count: number, params?: TParams) => {
      const bundle = BUNDLES[lang] ?? BUNDLES.en
      const rule = pluralRule(speechLocale(lang), count)
      const chosen: string =
        bundle.p[key]?.[rule] ??
        bundle.p[key]?.other ??
        BUNDLES.en.p[key]?.[rule] ??
        BUNDLES.en.p[key]?.other ??
        bundle.s[key] ??
        BUNDLES.en.s[key] ??
        key
      return formatT(chosen, { ...params, count })
    },
    [lang],
  )

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      locale: speechLocale(lang),
      setLang,
      t,
      tN,
      examples: EXAMPLES[lang] ?? EXAMPLES.en,
      securityQuestions: Array.from({ length: SECURITY_QUESTION_COUNT }, (_, i) =>
        t(`auth.securityQuestions.${i}`),
      ),
      fridgeCategory: (category: string) => {
        const label = t(`fridgeCat.${category}`)
        return label.startsWith('fridgeCat.') ? category : label
      },
    }),
    [lang, setLang, t, tN],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used within an I18nProvider')
  return ctx
}

export { LANGUAGES }
export type { AppLang }