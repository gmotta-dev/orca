import { create } from 'zustand'

export type MarkdownReadingWidthMode = 'compact' | 'wide' | 'full'

const STORAGE_KEY = 'orca-custom:markdown-reading-width'
const WIDTH_ORDER: readonly MarkdownReadingWidthMode[] = ['compact', 'wide', 'full']

function readStoredWidthMode(): MarkdownReadingWidthMode {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === 'compact' || raw === 'wide' || raw === 'full') {
      return raw
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return 'compact'
}

function applyWidthModeAttribute(mode: MarkdownReadingWidthMode): void {
  if (typeof document === 'undefined') {
    return
  }
  document.documentElement.dataset.customMarkdownWidth = mode
}

const initialMode = typeof window !== 'undefined' ? readStoredWidthMode() : 'compact'
applyWidthModeAttribute(initialMode)

type MarkdownReadingWidthStoreState = {
  mode: MarkdownReadingWidthMode
  setMode: (mode: MarkdownReadingWidthMode) => void
  cycleMode: () => void
}

export const useMarkdownReadingWidthStore = create<MarkdownReadingWidthStoreState>((set, get) => ({
  mode: initialMode,
  setMode: (mode) => {
    applyWidthModeAttribute(mode)
    try {
      window.localStorage.setItem(STORAGE_KEY, mode)
    } catch {
      // Ignore storage write errors.
    }
    set({ mode })
  },
  cycleMode: () => {
    const current = get().mode
    const nextIndex = (WIDTH_ORDER.indexOf(current) + 1) % WIDTH_ORDER.length
    get().setMode(WIDTH_ORDER[nextIndex])
  }
}))
