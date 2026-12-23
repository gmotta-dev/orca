import { useLayoutEffect, useState } from 'react'
import { sectionKeys, sections, type Section, type RowState } from './sidebar-layout'
import { finishEdit } from './layout-store'

const targets = sectionKeys
  .filter((key) => key !== 'spacing' && sections[key].selector !== '')
  .map((key) => sections[key].selector)
  .join(',')
function closestPart(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return
  }
  const element = target.closest(targets)
  if (!element) {
    return
  }
  const section = sectionKeys.find(
    (key) => sections[key].selector && element.matches(sections[key].selector)
  )
  return section ? { section, element } : undefined
}

export function useLayoutPicker(root: HTMLElement | null) {
  const [section, setSection] = useState<Section>('project')
  const [mode, setMode] = useState<RowState>('normal')
  const [target, setTarget] = useState<Element | null>(null)
  const [hover, setHover] = useState<Section | null>(null)
  function choose(key: Section, element: Element | null = null) {
    finishEdit()
    setTarget(element)
    setSection(key)
    setMode(element?.hasAttribute('data-worktree-card-active') ? 'selected' : 'normal')
  }
  useLayoutEffect(() => {
    if (!root) {
      return
    }
    root.dataset.layoutInspecting = ''
    let hit: Element | undefined
    function clear() {
      hit?.removeAttribute('data-layout-hit')
      hit = undefined
      setHover(null)
    }
    function move(e: Event) {
      if (e.type === 'pointerover' || e.type === 'mouseover') {
        e.stopPropagation()
      }
      const part = closestPart(e.target)
      if (part?.element === hit) {
        return
      }
      clear()
      if (part) {
        hit = part.element
        hit.setAttribute('data-layout-hit', '')
        setHover(part.section)
      }
    }
    function pick(e: Event) {
      const part = closestPart(e.target)
      if (!part) {
        return
      }
      e.preventDefault()
      e.stopPropagation()
      if (e.type === 'click') {
        choose(part.section, part.element)
      }
    }
    const controller = new AbortController()
    const options = { capture: true, signal: controller.signal }
    const press = ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu', 'dragstart']
    const over = ['pointerover', 'mouseover', 'pointermove']
    for (const type of press) {
      root.addEventListener(type, pick, options)
    }
    for (const type of over) {
      root.addEventListener(type, move, options)
    }
    root.addEventListener('pointerleave', clear, { signal: controller.signal })
    return () => {
      root.removeAttribute('data-layout-inspecting')
      hit?.removeAttribute('data-layout-hit')
      controller.abort()
      finishEdit()
    }
  }, [root])
  useLayoutEffect(() => {
    if ((section !== 'row' && section !== 'childRow') || !root) {
      return
    }
    const element = target?.isConnected ? target : root.querySelector(sections[section].selector)
    element?.setAttribute('data-layout-preview', mode)
    return () => element?.removeAttribute('data-layout-preview')
  }, [section, mode, target, root])
  return { section, mode, setMode, choose, hover }
}
