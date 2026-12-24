import { Bookmark, House, Refrigerator, Users, type LucideIcon } from 'lucide-react'
import type { Tab } from '@/lib/types'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

interface TabBarProps {
  active: Tab
  onSelect: (tab: Tab) => void
  hidden?: boolean
}

const TABS: Array<{ key: Tab; labelKey: string; icon: LucideIcon }> = [
  { key: 'home', labelKey: 'tabBar.home', icon: House },
  { key: 'fridge', labelKey: 'tabBar.fridge', icon: Refrigerator },
  { key: 'social', labelKey: 'tabBar.social', icon: Users },
  { key: 'saved', labelKey: 'tabBar.saved', icon: Bookmark },
]

export function TabBar({ active, onSelect, hidden }: TabBarProps) {
  const { t } = useI18n()
  return (
    <nav
      aria-label={t('tabBar.primary')}
      className={cn(
        'pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center pb-[max(env(safe-area-inset-bottom),14px)] transition-opacity duration-300',
        hidden && 'pointer-events-none opacity-0',
      )}
    >
      <div className={cn('glass-strong pointer-events-auto flex max-w-[calc(100vw-32px)] items-center gap-0.5 overflow-x-auto no-scrollbar rounded-full p-1.5 shadow-[var(--shadow-glass)]', hidden && 'pointer-events-none')}>
        {TABS.map((tab) => {
          const Icon = tab.icon
          const isActive = active === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onSelect(tab.key)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'pressable flex min-h-[46px] shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[11px] font-medium whitespace-nowrap',
                isActive
                  ? 'bg-white/90 text-ink shadow-[0_2px_12px_rgba(0,0,0,0.1)]'
                  : 'text-ink-soft',
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.8} />
              {t(tab.labelKey)}
            </button>
          )
        })}
      </div>
    </nav>
  )
}