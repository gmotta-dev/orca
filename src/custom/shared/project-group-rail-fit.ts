/** Which bubbles fit; the rest go behind a "+N" bubble. The active one always stays in view. */
export function fitProjectGroupRail<T>(
  entries: readonly T[],
  active: T | undefined,
  capacity: number
): { shown: readonly T[]; hidden: readonly T[] } {
  if (entries.length <= capacity) {
    return { shown: entries, hidden: [] }
  }
  const slots = Math.max(0, capacity - 1)
  if (slots === 0) {
    return active ? { shown: [active], hidden: [] } : { shown: [], hidden: entries }
  }
  const head = entries.slice(0, slots)
  const shown = active && !head.includes(active) ? [...head.slice(0, -1), active] : head
  return { shown, hidden: entries.filter((entry) => !shown.includes(entry)) }
}
