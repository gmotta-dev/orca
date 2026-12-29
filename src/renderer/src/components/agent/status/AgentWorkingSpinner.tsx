import React from 'react'
import { AgentWorkingDot } from '../../../../../custom/renderer/AgentWorkingDot'

/** The fork draws upstream's spinner as a blinking dot. Small badges fill `size`; larger boxes keep
 *  a 2px margin, so the dot matches the other status dots of that slot. */
export const AgentWorkingSpinner = React.memo(function AgentWorkingSpinner({
  size
}: {
  /** Box width and height in px. */
  size: number
}): React.JSX.Element {
  const diameter = size <= 8 ? size : size - 4
  return (
    <span
      aria-hidden="true"
      data-agent-spinner=""
      className="flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <AgentWorkingDot style={{ width: diameter, height: diameter }} />
    </span>
  )
})
