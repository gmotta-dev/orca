import type React from 'react'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { BotAvatar } from '@/components/bots/avatars/BotAvatar'
import type { BotSidebarSelectionEntry as Entry } from '@/components/bots/use-bot-sidebar-selection'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { botRefKey } from '@/lib/bot-hosts'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../shared/bot-types'
import { botGroupMemberBots } from '../../shared/bots/bot-group-roster'
import type { BotMark } from './bot-marks'

type Spot = { left: number; top: number; size: number }

// Drawn for a 32px disc. The triangle points right, which keeps the badge's corner clear.
const SPOTS: Record<number, readonly Spot[]> = {
  1: [{ left: 6, top: 6, size: 20 }],
  2: [
    { left: 3.2, top: 13.8, size: 14 },
    { left: 14.8, top: 4.2, size: 14 }
  ],
  3: [
    { left: 4.3, top: 2.4, size: 13.5 },
    { left: 16.5, top: 9.25, size: 13.5 },
    { left: 4.3, top: 16.1, size: 13.5 }
  ]
}

export function botMarkLabel(mark: BotMark | null | undefined, t: Translate): string | null {
  if (!mark) {
    return null
  }
  return mark === 'attention'
    ? t('sidebar.cardSlot.needsYou', 'Needs you')
    : mark === 'working'
      ? t('sidebar.cardSlot.working', 'Working')
      : t('bots.chats.unread', 'Unread')
}

export function BotMarkGlyph({ mark }: { mark: BotMark }): React.JSX.Element {
  return mark === 'working' ? (
    <AgentWorkingSpinner size={10} />
  ) : (
    <span
      aria-hidden
      className={cn(
        'block shrink-0 rounded-full',
        mark === 'attention' ? 'size-2 bg-agent-question' : 'size-1.5 bg-unread'
      )}
    />
  )
}

/** A picture with its mark on the bottom-right corner, in a gap cut from the picture. */
export function BotMarkedPicture({
  mark,
  className,
  children
}: {
  mark: BotMark | null | undefined
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  const radius = mark === 'working' ? 7 : 6
  return (
    <span className={cn('relative block shrink-0', className)}>
      <span
        className="block size-full"
        style={
          mark
            ? {
                maskImage: `radial-gradient(circle at calc(100% - 4px) calc(100% - 4px), transparent ${radius}px, #000 ${radius + 0.5}px)`
              }
            : undefined
        }
      >
        {children}
      </span>
      {mark && (
        <span className="absolute right-1 bottom-1 flex size-0 items-center justify-center">
          <BotMarkGlyph mark={mark} />
        </span>
      )}
    </span>
  )
}

/** The bots behind some entries, a group chat standing for its members, each once. */
export function clusterBots(entries: readonly Entry[], bots: readonly Bot[]): Bot[] {
  const found = entries.flatMap((entry) =>
    entry.kind === 'bot' ? [entry.bot] : botGroupMemberBots(entry.group, bots)
  )
  return [...new Map(found.map((bot) => [botRefKey(bot), bot])).values()]
}

/** Up to three of a group's bots inside one circle. */
export function BotCluster({
  bots,
  mark = null,
  className = 'size-8',
  fallback = null
}: {
  bots: readonly Bot[]
  mark?: BotMark | null
  /** Sizes the circle; its faces scale with it. */
  className?: string
  /** Shown when there is no bot to draw. */
  fallback?: React.ReactNode
}): React.JSX.Element {
  const shown = bots.slice(0, 3)
  const spots = SPOTS[shown.length] ?? []
  return (
    <BotMarkedPicture mark={mark} className={className}>
      <span
        data-bot-cluster-disc=""
        className="relative flex size-full items-center justify-center rounded-full bg-foreground/10 ring-1 ring-foreground/10 ring-inset"
      >
        {shown.map((bot, index) => {
          const { left, top, size } = spots[index]!
          return (
            <BotAvatar
              key={botRefKey(bot)}
              bot={bot}
              className="absolute rounded-full"
              style={{
                left: `${(left / 32) * 100}%`,
                top: `${(top / 32) * 100}%`,
                width: `${(size / 32) * 100}%`,
                height: `${(size / 32) * 100}%`,
                fontSize: size * 0.58
              }}
            />
          )
        })}
        {shown.length === 0 && fallback}
      </span>
    </BotMarkedPicture>
  )
}

export function useBotMarkedName(): (name: string, mark: BotMark | null | undefined) => string {
  const t = useTranslate()
  return (name, mark) => [name, botMarkLabel(mark, t)].filter(Boolean).join(' · ')
}
