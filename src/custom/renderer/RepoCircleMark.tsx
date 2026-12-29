import React from 'react'
import { RepoMarkView } from '@/components/repo/RepoMark'
import { isAvatarRepoIcon } from '../../shared/repository/appearance/repo-icon'
import type { RepoMarkAppearance } from '../../shared/repository/appearance/repo-mark-appearance'

type CircleStyle = React.CSSProperties & Record<`--${string}`, string | number>

/** A project's round sidebar mark, with its icon at the size chosen for it. */
export function RepoCircleMark({
  appearance
}: {
  appearance: RepoMarkAppearance
}): React.JSX.Element {
  const { icon, color } = appearance
  const scale = icon.type === 'letters' ? undefined : icon.scale
  const circleStyle: CircleStyle = {
    color,
    ...(scale && { '--repo-icon-scale': scale, overflow: 'hidden' })
  }
  return (
    <span
      className="custom-project-mark"
      data-avatar-mark={isAvatarRepoIcon(icon) || undefined}
      style={circleStyle}
    >
      <RepoMarkView
        appearance={appearance}
        size="md"
        className={scale ? 'scale-(--repo-icon-scale)' : undefined}
      />
    </span>
  )
}
