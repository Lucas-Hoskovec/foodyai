import { useState } from 'react'
import { ChefHat, ChevronDown, Keyboard, Mic as MicIcon, RotateCcw, Send, Sparkles, X } from 'lucide-react'
import { GlassCard } from '@/components/GlassCard'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

interface ProfileViewProps {
  username: string
  avatar: string | null
  likes: string[]
  dislikes: string[]
  lastSpeech: string
  voiceSupported: boolean
  listening: boolean
  transcript: string
  busy: boolean
  error: string | null
  onMicPress: () => void
  onSubmitText: (raw: string) => void
  onRetry: () => void
  onRemove: (list: 'likes' | 'dislikes', item: string) => void
}

const CHEF_LINE_COUNT = 6
const CHEF_EMPTY_LINE_COUNT = 4

function pickChefIndex(lastSpeech: string): { empty: boolean; index: number } {
  const empty = !lastSpeech.trim()
  return { empty, index: Math.floor(Math.random() * (empty ? CHEF_EMPTY_LINE_COUNT : CHEF_LINE_COUNT)) }
}

function capitalizeAll(text: string): string {
  return text.length ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

export function ProfileView({
  username,
  avatar,
  likes,
  dislikes,
  lastSpeech,
  voiceSupported,
  listening,
  transcript,
  busy,
  error,
  onMicPress,
  onSubmitText,
  onRetry,
  onRemove,
}: ProfileViewProps) {
  const { t } = useI18n()
  const chefPick = useState(() => pickChefIndex(lastSpeech))[0]
  const overview = t(
    chefPick.empty ? `profile.chefEmpty.${chefPick.index + 1}` : `profile.chef.${chefPick.index + 1}`,
    { speech: lastSpeech },
  )
  const [showText, setShowText] = useState(!voiceSupported)
  const [typed, setTyped] = useState('')

  const submitTyped = () => {
    if (!typed.trim() || busy) return
    onSubmitText(typed)
    setTyped('')
    setShowText(false)
  }
  return (
    <div className="flex min-h-full flex-col pb-6">
      <header className="flex items-center gap-3 pt-2">
        {avatar ? (
          <img
            src={avatar}
            alt=""
            className="glass-strong h-12 w-12 rounded-2xl object-cover"
            onError={(e) => {
              ;(e.currentTarget as HTMLImageElement).style.display = 'none'
            }}
          />
        ) : (
          <div className="glass-strong flex h-12 w-12 items-center justify-center rounded-2xl">
            <Sparkles className="h-6 w-6 text-ink" />
          </div>
        )}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[22px] font-bold leading-tight">{username}</h1>
            <p className="text-[13px] text-ink-soft">{t('profile.subtitle')}</p>
          </div>
        </div>
      </header>

      <GlassCard className="mt-5 px-4 py-3.5">
        <div className="flex items-start gap-2.5">
          <ChefHat className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft" />
          <p className="text-[14px] leading-snug text-ink">{overview}</p>
        </div>
      </GlassCard>

      <Accordion
        title={t('profile.likesTitle')}
        items={likes}
        emptyText={t('profile.likesEmpty')}
        defaultOpen
        onRemove={(item) => onRemove('likes', item)}
      />

      <Accordion
        title={t('profile.dislikesTitle')}
        items={dislikes}
        emptyText={t('profile.dislikesEmpty')}
        onRemove={(item) => onRemove('dislikes', item)}
      />

      <div className="flex-1" />

      <div className="mt-2 flex flex-col items-center">
        {transcript && listening && (
          <div aria-live="polite" className="mb-2 max-w-[280px] text-center text-[13px] italic text-ink-soft">
            “{transcript}”
          </div>
        )}

        {busy && (
          <div className="mb-2 flex items-center gap-1.5 text-[13px] text-ink-soft">
            <span className="h-3.5 w-3.5 rounded-full border-2 border-ink/20 border-t-ink/60 [animation:spin_0.8s_linear_infinite]" />
            {t('profile.updating')}
          </div>
        )}

        {error && !busy && (
          <div className="mb-2 flex items-center gap-2 px-4 py-2">
            <p className="max-w-[240px] text-[12px] text-ink-soft">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-white"
              aria-label={t('profile.retry')}
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        )}

        {showText ? (
          <GlassCard strong className="mt-4 w-full max-w-[340px] p-1.5">
            <div className="flex items-center gap-1 pl-3 pr-1">
              <input
                type="text"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitTyped()
                }}
                placeholder={t('profile.placeholder')}
                enterKeyHint="send"
                className="h-11 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-faint"
              />
              <button
                type="button"
                aria-label={t('profile.send')}
                onClick={submitTyped}
                className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-white"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </GlassCard>
        ) : voiceSupported ? (
          <button
            type="button"
            aria-label={listening ? t('home.micStop') : t('profile.micSpeak')}
            aria-pressed={listening}
            onClick={onMicPress}
            className={cn(
              'pressable relative flex h-16 w-16 items-center justify-center rounded-full transition-colors',
              listening || busy ? 'bg-ink text-white' : 'glass-strong text-ink',
            )}
          >
            {listening && (
              <span className="pointer-events-none absolute inset-0 rounded-full border-2 border-ink/30 [animation:ripple_1.6s_cubic-bezier(0,0.2,0.8,1)_infinite]" />
            )}
            <MicIcon className="h-6 w-6" strokeWidth={2} />
          </button>
        ) : null}

        {voiceSupported && (
          <button
            type="button"
            aria-label={showText ? t('profile.talkInstead') : t('profile.typeInstead')}
            onClick={() => setShowText((prev) => !prev)}
            className="pressable mt-3 inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-white/60 px-3.5 py-2 text-[12px] font-medium text-ink/70"
          >
            <Keyboard className="h-4 w-4" />
            {showText ? t('profile.talkInstead') : t('profile.typeInstead')}
          </button>
        )}

        <p className="mt-3 max-w-[260px] text-center text-[13px] leading-snug text-ink-faint">
          {listening ? t('profile.hintListening') : t('profile.hintIdle')}
        </p>
      </div>
    </div>
  )
}

function Accordion({
  title,
  items,
  emptyText,
  defaultOpen,
  onRemove,
}: {
  title: string
  items: string[]
  emptyText: string
  defaultOpen?: boolean
  onRemove: (item: string) => void
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen))
  const { t } = useI18n()
  return (
    <GlassCard className="mt-4 overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="pressable flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="text-[15px] font-semibold">
          {title} <span className="ml-1 text-[13px] font-normal text-ink-faint">{items.length}</span>
        </span>
        <ChevronDown className={cn('h-4 w-4 text-ink-soft transition-transform duration-200', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="px-4 pb-4">
          {items.length ? (
            <div className="flex flex-wrap gap-2">
              {items.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink/[0.06] px-3 py-1.5 text-[13px] text-ink"
                >
                  {capitalizeAll(item)}
                  <button
                    type="button"
                    aria-label={t('profile.removeItem', { item })}
                    onClick={() => onRemove(item)}
                    className="pressable flex h-4 w-4 items-center justify-center rounded-full text-ink-faint hover:text-ink"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[13px] leading-snug text-ink-faint">{emptyText}</p>
          )}
        </div>
      )}
    </GlassCard>
  )
}