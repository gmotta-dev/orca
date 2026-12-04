import { create } from 'zustand'

type FileDiagCounts = {
  tsErrors: number
  tsWarnings: number
  eslintErrors: number
  eslintWarnings: number
}

type TsDiagnosticsState = {
  byPath: Record<string, FileDiagCounts>
  setSourceCounts: (
    filePath: string,
    source: 'ts' | 'eslint',
    errors: number,
    warnings: number
  ) => void
  replaceWorktreeTsCounts: (
    worktreePath: string,
    countsByFile: Map<string, { errors: number; warnings: number }>
  ) => void
  clearFile: (filePath: string) => void
}

function normalizePathKey(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/').replace(/\/+$/, '')
  return normalized.includes(':') ? normalized.toLowerCase() : normalized
}

export const useTsDiagnosticsStore = create<TsDiagnosticsState>((set) => ({
  byPath: {},
  setSourceCounts: (filePath, source, errors, warnings) => {
    const key = normalizePathKey(filePath)
    set((state) => {
      const prev = state.byPath[key] ?? {
        tsErrors: 0,
        tsWarnings: 0,
        eslintErrors: 0,
        eslintWarnings: 0
      }
      const next: FileDiagCounts =
        source === 'ts'
          ? { ...prev, tsErrors: errors, tsWarnings: warnings }
          : { ...prev, eslintErrors: errors, eslintWarnings: warnings }

      if (
        prev.tsErrors === next.tsErrors &&
        prev.tsWarnings === next.tsWarnings &&
        prev.eslintErrors === next.eslintErrors &&
        prev.eslintWarnings === next.eslintWarnings
      ) {
        return state
      }

      const nextByPath = { ...state.byPath }
      if (
        next.tsErrors === 0 &&
        next.tsWarnings === 0 &&
        next.eslintErrors === 0 &&
        next.eslintWarnings === 0
      ) {
        delete nextByPath[key]
      } else {
        nextByPath[key] = next
      }
      return { byPath: nextByPath }
    })
  },
  replaceWorktreeTsCounts: (worktreePath, countsByFile) => {
    const rootPrefix = `${normalizePathKey(worktreePath)}/`
    set((state) => {
      const nextByPath: Record<string, FileDiagCounts> = {}
      // Keep ESLint counts and entries from other worktrees; reset TS counts under this worktree.
      for (const [key, entry] of Object.entries(state.byPath)) {
        if (!key.startsWith(rootPrefix)) {
          nextByPath[key] = entry
        } else if (entry.eslintErrors > 0 || entry.eslintWarnings > 0) {
          nextByPath[key] = {
            tsErrors: 0,
            tsWarnings: 0,
            eslintErrors: entry.eslintErrors,
            eslintWarnings: entry.eslintWarnings
          }
        }
      }
      for (const [filePath, counts] of countsByFile.entries()) {
        if (counts.errors === 0 && counts.warnings === 0) {
          continue
        }
        const key = normalizePathKey(filePath)
        const existing = nextByPath[key] ?? {
          tsErrors: 0,
          tsWarnings: 0,
          eslintErrors: 0,
          eslintWarnings: 0
        }
        nextByPath[key] = {
          ...existing,
          tsErrors: counts.errors,
          tsWarnings: counts.warnings
        }
      }
      return { byPath: nextByPath }
    })
  },
  clearFile: (filePath) => {
    const key = normalizePathKey(filePath)
    set((state) => {
      if (!(key in state.byPath)) {
        return state
      }
      const nextByPath = { ...state.byPath }
      delete nextByPath[key]
      return { byPath: nextByPath }
    })
  }
}))

export function usePathDiagnosticCounts(
  nodePath: string,
  isDirectory: boolean
): { errors: number; warnings: number } {
  const normalizedNode = normalizePathKey(nodePath)
  const dirPrefix = `${normalizedNode}/`

  const errors = useTsDiagnosticsStore((state) => {
    if (!isDirectory) {
      const entry = state.byPath[normalizedNode]
      return entry ? entry.tsErrors + entry.eslintErrors : 0
    }
    let total = 0
    for (const [key, entry] of Object.entries(state.byPath)) {
      if (key.startsWith(dirPrefix)) {
        total += entry.tsErrors + entry.eslintErrors
      }
    }
    return total
  })

  const warnings = useTsDiagnosticsStore((state) => {
    if (!isDirectory) {
      const entry = state.byPath[normalizedNode]
      return entry ? entry.tsWarnings + entry.eslintWarnings : 0
    }
    let total = 0
    for (const [key, entry] of Object.entries(state.byPath)) {
      if (key.startsWith(dirPrefix)) {
        total += entry.tsWarnings + entry.eslintWarnings
      }
    }
    return total
  })

  return { errors, warnings }
}
