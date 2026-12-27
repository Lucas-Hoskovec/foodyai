/**
 * Grocery photo scanning.
 *
 * NVIDIA's hosted vision endpoints are currently rejecting image inputs
 * (HTTP 503 "content safety screening is temporarily unavailable", or hanging
 * for minutes on the Omni model), so the scan runs in two resilient steps:
 *
 * 1. OCR the receipt photo in the browser (tesseract.js, keeps the image local).
 * 2. Send the extracted receipt text to the text model to structure the items
 *    as JSON (through the same-origin `/api/nim/chat/completions` proxy, key
 *    stays server-side).
 *
 * Errors are typed with a `kind` so the UI can show exact, actionable messages.
 */
import { createWorker } from 'tesseract.js'
import { FRIDGE_CATEGORIES, limiter, NIM_MODEL } from './nim'
import { languageName, type AppLang } from './i18n/languages'
import { filterFoodItems, isFoodItem, type FoodCandidate } from './foodFilter'

export interface ScanItem {
  name: string
  quantity: number
  size: string | null
  category: string
}

export interface ScanResult {
  /** Only the edible items from the receipt. */
  items: ScanItem[]
  /** Names of receipt lines that were recognised as non-food and dropped. */
  ignored: string[]
}

export type ScanErrorKind = 'timeout' | 'network' | 'http' | 'parse' | 'empty' | 'decode' | 'other'

export class ScanError extends Error {
  kind: ScanErrorKind
  /** Raw model reply, kept so the UI can show it in the parse error box. */
  rawReply?: string
  /** HTTP status when kind === 'http'. */
  status?: number
  /** Response body snippet when kind === 'http'. */
  body?: string
  /** Non-food lines that were dropped, when that left the list empty. */
  ignored?: string[]

  constructor(
    kind: ScanErrorKind,
    message: string,
    extra?: { rawReply?: string; status?: number; body?: string; ignored?: string[] },
  ) {
    super(message)
    this.name = 'ScanError'
    this.kind = kind
    this.rawReply = extra?.rawReply
    this.status = extra?.status
    this.body = extra?.body
    this.ignored = extra?.ignored
  }
}

const TIMEOUT_MS = 180_000

function toKnownCategory(value: unknown): string {
  const key = typeof value === 'string' ? value.trim() : ''
  const exact = FRIDGE_CATEGORIES.find((c) => c.toLowerCase() === key.toLowerCase())
  return exact ?? 'Other'
}

function toFoodFlag(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase()
    if (['true', 'yes', '1', 'food', 'edible'].includes(v)) return true
    if (['false', 'no', '0', 'non-food', 'nonfood', 'not food', 'inedible'].includes(v)) return false
  }
  return undefined
}

/**
 * Turn the model's JSON into a ScanResult, running every parsed line through
 * the food filter so non-food products (cleaning supplies, toiletries,
 * medicine, pet food, etc.) are dropped even if the model forgot to flag them.
 */
function normalizeItems(parsed: unknown): ScanResult | null {
  if (!parsed || typeof parsed !== 'object') return null
  const container = parsed as { items?: unknown }
  if (!Array.isArray(container.items)) return null
  const candidates: Array<ScanItem & FoodCandidate> = []
  for (const entry of container.items) {
    if (!entry || typeof entry !== 'object') continue
    const row = entry as {
      name?: unknown
      quantity?: unknown
      size?: unknown
      category?: unknown
      isFood?: unknown
      is_food?: unknown
    }
    const name = typeof row.name === 'string' ? row.name.trim().slice(0, 60) : ''
    const qtyNum = typeof row.quantity === 'string' ? Number(row.quantity) : (row.quantity as number)
    const quantity = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.floor(qtyNum) : 1
    const size =
      typeof row.size === 'string' && row.size.trim() ? row.size.trim().slice(0, 40) : null
    candidates.push({
      name: name || 'Unknown item',
      quantity,
      size,
      category: toKnownCategory(row.category),
      isFood: toFoodFlag(row.isFood ?? row.is_food),
    })
  }

  const kept = filterFoodItems(candidates)
  const ignored = candidates.filter((item) => !isFoodItem(item)).map((item) => item.name)
  return {
    items: kept.map(({ name, quantity, size, category }) => ({ name, quantity, size, category })),
    ignored,
  }
}

function finalizeScanResult(result: ScanResult, reply: string): ScanResult {
  if (result.items.length) return result
  if (result.ignored.length) {
    throw new ScanError(
      'empty',
      'No food items were found on this receipt — non-food products were ignored.',
      { rawReply: reply, ignored: result.ignored },
    )
  }
  throw new ScanError(
    'empty',
    'Foody AI came back with an empty list. Make sure the whole receipt is in the photo, well-lit, and retry.',
    { rawReply: reply },
  )
}

/**
 * Pull a JSON object out of a reasoning-model reply.
 *
 * The nano-omni model can wrap JSON in markdown fences and may emit a
 * `reasoning_content` field before `content`. We slice the first {..} block
 * (or [..] wrapped in { items: [...] }) to be robust.
 */
export function extractScanJson(reply: string): ScanResult {
  const cleaned = reply
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim()

  const objectBlock = sliceBlock(cleaned, '{', '}')
  if (objectBlock) {
    const parsed = tryParse(objectBlock)
    if (parsed !== null) {
      const result = normalizeItems(parsed)
      if (result) return finalizeScanResult(result, reply)
      throw new ScanError(
        'empty',
        'Foody AI came back with an empty list. Make sure the whole receipt is in the photo, well-lit, and retry.',
        { rawReply: reply },
      )
    }
  }

  const arrayBlock = sliceBlock(cleaned, '[', ']')
  if (arrayBlock) {
    try {
      const result = normalizeItems({ items: JSON.parse(arrayBlock) })
      if (result) return finalizeScanResult(result, reply)
    } catch (err) {
      if (err instanceof ScanError) throw err
      // fall through to parse error
    }
  }

  throw new ScanError(
    'parse',
    'Foody AI’s response didn’t come back as a readable list. See the raw reply below.',
    { rawReply: reply },
  )
}

function sliceBlock(text: string, open: string, close: string): string | null {
  const first = text.indexOf(open)
  const last = text.lastIndexOf(close)
  if (first === -1 || last <= first) return null
  return text.slice(first, last + 1)
}

function tryParse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** tesseract.js language codes matching the interface language. */
const TESSERACT_LANG: Record<AppLang, string> = {
  en: 'eng',
  fr: 'fra',
  de: 'deu',
  es: 'spa',
  it: 'ita',
  cs: 'ces',
}

type OcrWorker = Awaited<ReturnType<typeof createWorker>>

let ocrWorker: { code: string; promise: Promise<OcrWorker> } | null = null

/** Reuse one OCR worker per language so repeat scans skip the download/startup. */
async function getOcrWorker(lang: AppLang): Promise<OcrWorker> {
  const code = TESSERACT_LANG[lang] ?? 'eng'
  if (ocrWorker && ocrWorker.code !== code) {
    const previous = ocrWorker.promise
    ocrWorker = null
    void previous.then((worker) => worker.terminate()).catch(() => undefined)
  }
  if (!ocrWorker) {
    const entry = { code, promise: createWorker(code, 1) }
    ocrWorker = entry
    // If startup fails (offline/CDN blocked), let the next scan retry.
    void entry.promise.catch(() => {
      if (ocrWorker === entry) ocrWorker = null
    })
  }
  return ocrWorker.promise
}

async function readReceiptText(image: string, lang: AppLang): Promise<string> {
  let worker: OcrWorker
  try {
    worker = await getOcrWorker(lang)
  } catch (err) {
    console.error(err)
    throw new ScanError('other', 'The receipt reader could not start. Check your connection and try again.')
  }
  try {
    const { data } = await worker.recognize(image)
    return data.text ?? ''
  } catch (err) {
    console.error(err)
    throw new ScanError('other', 'The receipt photo could not be read. Pick a clear JPG or PNG and try again.')
  }
}

/**
 * Scan a (downscaled) photo of a receipt and return the recognised groceries
 * plus the names of non-food lines that were ignored.
 * Throws typed `ScanError`s.
 */
export async function analyzeFridgePhoto(dataUrl: string, lang?: AppLang): Promise<ScanResult> {
  const appLang = lang ?? 'en'
  const receiptText = (await readReceiptText(dataUrl, appLang)).trim()
  if (receiptText.replace(/\s+/g, '').length < 8) {
    throw new ScanError(
      'empty',
      'No receipt text could be read. Make sure the whole receipt is in frame, flat and well-lit, then try again.',
      { rawReply: receiptText },
    )
  }
  return limiter.schedule(() => requestReceiptItems(receiptText, appLang))
}

function requestReceiptItems(receiptText: string, lang: AppLang): Promise<ScanResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  return (async () => {
    let res: Response
    try {
      res = await fetch('/api/nim/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: NIM_MODEL,
          temperature: 0.2,
          top_k: 1,
          max_tokens: 2048,
          chat_template_kwargs: { enable_thinking: false },
          messages: [{ role: 'user', content: buildScanPrompt(lang, receiptText) }],
        }),
      })
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        throw new ScanError(
          'timeout',
          'The scan took longer than 3 minutes and was cancelled. The model usually answers within a couple of minutes — please try again.',
        )
      }
      console.error(err)
      throw new ScanError(
        'network',
        'Could not reach the Foody AI service. This usually means the dev server or overlay connection is down — check it and retry.',
      )
    } finally {
      clearTimeout(timer)
    }

    if (!res.ok) {
      let body = ''
      try {
        body = await res.text()
      } catch {
        // best-effort
      }
      throw new ScanError(
        'http',
        `The AI service returned an error (HTTP ${res.status}). It might be rate-limited or overloaded right now — wait a moment and try again.`,
        { status: res.status, body: body.slice(0, 500) },
      )
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>
    }
    const message = data.choices?.[0]?.message
    const content = message?.content?.trim() || message?.reasoning_content?.trim() || ''
    if (!content) {
      throw new ScanError('empty', 'Foody AI came back with an empty response. Try a clearer photo.')
    }

    return extractScanJson(content)
  })().finally(() => clearTimeout(timer))
}

/** The tuned grocery-list prompt for receipt text. */
function buildScanPrompt(lang: AppLang, receiptText: string): string {
  const langLine =
    lang !== 'en'
      ? `\n\nIMPORTANT LANGUAGE: Write the product names and sizes in ${languageName(lang)}. Never translate the category — it is an internal key.`
      : ''
  return `You are a grocery-receipt parser AND a strict food classifier. The text below was OCR'd from a shopping receipt. Go through every purchased product line and decide whether it is food for people.

For each product line return:
- "name": a short lowercase product name, e.g. "milk", "apples", "whole wheat bread".
- "quantity": the number of units you can infer (e.g. "x2" or "2x" means 2). If it is unclear, use 1.
- "size": the weight, volume or count printed next to the item (e.g. "500 g", "1 kg", "250 ml", "1 L", "12 pieces"), otherwise null.
- "category": pick exactly one value from this list: ${FRIDGE_CATEGORIES.join(', ')}. For meat & fish items, assume they are refrigerated unless clearly a pantry product. If unsure, use "Other".
- "isFood": true if it is an edible food or drink for people (including fresh and frozen food, pantry staples, spices, sauces, snacks, candy, chewing gum, bottled water, coffee, tea, alcohol and dietary supplements sold as food). false if it is NOT food: household or cleaning products, paper goods, toiletries, cosmetics, medicine, vitamins sold as medicine, tobacco, pet food, batteries, clothing, plants or flowers, tools, etc.

Rules:
- Return a line for every product, including non-food ones. For non-food lines set "isFood": false (use "Other" as category).
- Be strict: do not mark non-food as food, and do not drop real foods.
- Ignore store names, headers, totals, prices, discounts, payment lines and thank-you messages.${langLine}

Respond with ONLY a single JSON object in this exact shape — no markdown fences, no extra text before or after:
{ "items": [ { "name": "...", "quantity": 1, "size": null, "category": "...", "isFood": true } ] }

RECEIPT TEXT:
"""
${receiptText.slice(0, 12000)}
"""`;
}
