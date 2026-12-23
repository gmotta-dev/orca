import { create } from 'zustand'
import { parseLayout, type Layout } from './sidebar-layout'

const storageKey = 'orca.custom.sidebar-layout.v1'
type Preset = { name: string; layout: Layout }
type Saved = {
  layout: Layout
  presets: Preset[]
}
type State = {
  past: Layout[]
  future: Layout[]
  saved: boolean
} & Saved
function read(): Saved {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (data && Array.isArray(data.presets)) {
      const presets: Preset[] = []
      for (const preset of data.presets) {
        if (typeof preset.name === 'string') {
          presets.push({ name: preset.name, layout: parseLayout(preset.layout) })
        }
      }
      return { layout: parseLayout(data.layout), presets }
    }
  } catch {
    // Invalid local preferences should never block the sidebar.
  }
  return { layout: {}, presets: [] }
}
export const useSidebarLayout = create<State>(() => ({
  ...read(),
  saved: true,
  past: [],
  future: []
}))
let editing: string | undefined
function commit(next: Partial<State>) {
  const { layout, presets } = { ...useSidebarLayout.getState(), ...next }
  let saved = true
  try {
    localStorage.setItem(storageKey, JSON.stringify({ layout, presets }))
  } catch {
    saved = false
  }
  useSidebarLayout.setState({ ...next, saved })
}
export function finishEdit() {
  editing = undefined
}
export function applyLayout(layout: Layout, key?: string) {
  const state = useSidebarLayout.getState()
  if (
    Object.keys(layout).length === Object.keys(state.layout).length &&
    Object.entries(layout).every(([id, value]) => state.layout[id] === value)
  ) {
    return
  }
  const past = key && editing === key ? state.past : [...state.past.slice(-49), state.layout]
  editing = key
  commit({ layout, past, future: [] })
}
export function setField(key: string, value: string | number) {
  applyLayout({ ...useSidebarLayout.getState().layout, [key]: value }, key)
}
export function resetFields(keys: string[]) {
  const layout = { ...useSidebarLayout.getState().layout }
  for (const key of keys) {
    delete layout[key]
  }
  applyLayout(layout)
}
export function travel(redo: boolean) {
  finishEdit()
  const { layout, past, future } = useSidebarLayout.getState()
  const next = (redo ? future : past).at(-1)
  if (!next) {
    return
  }
  commit(
    redo
      ? { layout: next, past: [...past, layout], future: future.slice(0, -1) }
      : { layout: next, past: past.slice(0, -1), future: [...future, layout] }
  )
}
export function savePreset(name: string, remove = false) {
  const { layout, presets } = useSidebarLayout.getState()
  const next = presets.filter((preset) => preset.name !== name)
  if (!remove) {
    next.push({ name, layout })
  }
  commit({ presets: next })
}
export function syncLayout(event: StorageEvent) {
  if (event.key !== storageKey) {
    return
  }
  finishEdit()
  useSidebarLayout.setState({ ...read(), saved: true, past: [], future: [] })
}
