export type DictValue = string
export type PluralValue = Partial<Record<Intl.LDMLPluralRule, string>>

export type NestedDictValue = DictValue | PluralValue | NestedDict
export type NestedDict = { [key: string]: NestedDictValue }

export type DictEntry = NestedDict
export type FlatDict = Record<string, string>
export type PluralDict = Record<string, PluralValue>

/** Flatten a nested dictionary into dotted string keys, pulling plurals out separately. */
export function flattenDict(entry: DictEntry): { s: FlatDict; p: PluralDict } {
  const s: FlatDict = {}
  const p: PluralDict = {}
  const walk = (node: NestedDict, prefix: string) => {
    for (const [key, value] of Object.entries(node)) {
      const path = prefix ? `${prefix}.${key}` : key
      if (typeof value === 'string') {
        s[path] = value
      } else if (typeof value === 'object' && value !== null && 'one' in value && 'other' in value) {
        p[path] = value as PluralValue
      } else if (typeof value === 'object' && value !== null) {
        walk(value as NestedDict, path)
      }
    }
  }
  walk(entry, '')
  return { s, p }
}