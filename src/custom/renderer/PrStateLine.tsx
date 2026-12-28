import React from 'react'
import { formatUiRelativeTimeFromDate } from '@/i18n/relative-time-format'
import { useIntlLocale } from '@/i18n/use-translate'
import type { PRState } from '../../shared/github/pull-requests/pull-request-types'

const STATE_LABELS: Record<PRState, string> = {
  open: 'Open',
  draft: 'Draft',
  merged: 'Merged',
  closed: 'Closed'
}

export function prStateIconColor(state: PRState): string {
  switch (state) {
    case 'open':
      return 'text-status-success'
    case 'merged':
      return 'text-purple-600 dark:text-purple-500'
    case 'closed':
      return 'text-destructive'
    case 'draft':
      return 'text-muted-foreground'
  }
}

/** `Open · updated 5 minutes ago`, with the exact time on hover. */
export function PrStateLine({
  state,
  updatedAt
}: {
  state: PRState
  updatedAt?: string
}): React.JSX.Element {
  const intlLocale = useIntlLocale()
  return (
    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
      {STATE_LABELS[state]}
      {updatedAt ? (
        <time dateTime={updatedAt} title={new Date(updatedAt).toLocaleString(intlLocale)}>
          {' · updated '}
          {formatUiRelativeTimeFromDate(updatedAt, undefined, intlLocale)}
        </time>
      ) : null}
    </span>
  )
}
