import { useLayoutEffect } from 'react'
import { useShallow } from '@/store/shallow'
import { useSidebarLayout, syncLayout } from './layout-store'
import { layoutSizes, layoutVariables } from './sidebar-layout'

export function useSidebarDesign(enabled: boolean, element: HTMLElement | null) {
  const sizes = useSidebarLayout(
    useShallow((state) => (enabled ? layoutSizes(state.layout) : undefined))
  )
  useLayoutEffect(() => {
    if (!element || !enabled) {
      return
    }
    let previous: Record<string, string> = {}
    const update = () => {
      const { layout } = useSidebarLayout.getState()
      const next = layoutVariables(layout)
      for (const key of Object.keys(previous)) {
        if (!(key in next)) {
          element.style.removeProperty(key)
        }
      }
      for (const [key, value] of Object.entries(next)) {
        if (previous[key] !== value) {
          element.style.setProperty(key, value)
        }
      }
      element.dataset.slKeys = Object.keys(layout).join(' ')
      previous = next
    }
    update()
    const stop = useSidebarLayout.subscribe(update)
    window.addEventListener('storage', syncLayout)
    return () => {
      stop()
      window.removeEventListener('storage', syncLayout)
      delete element.dataset.slKeys
      for (const key of Object.keys(previous)) {
        element.style.removeProperty(key)
      }
    }
  }, [element, enabled])
  return sizes
}
