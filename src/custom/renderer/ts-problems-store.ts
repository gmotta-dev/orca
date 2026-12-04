import { create } from 'zustand'
import { useAppStore } from '@/store/index'
import type { TsProjectCheckError } from '../shared/ts-navigation-types'
import { useTsDiagnosticsStore } from './ts-diagnostics-store'
import { useTsReferencesStore } from './ts-references-store'

export type TsProblemFileGroup = {
  filePath: string
  relativePath: string
  items: TsProjectCheckError[]
}

type TsProblemsState = {
  active: boolean
  loading: boolean
  worktreeId: string | null
  worktreePath: string | null
  groups: TsProblemFileGroup[]
  totalCount: number
  truncated: boolean
  durationMs: number
  statusMessage: string | null
  runProjectCheck: (worktreeId: string, worktreePath: string) => Promise<void>
  close: () => void
}

function normalizePathForCompare(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  return normalized.includes(':') ? normalized.toLowerCase() : normalized
}

function computeRelativePath(worktreePath: string, filePath: string): string {
  const rootNorm = worktreePath.replace(/\\/g, '/').replace(/\/+$/, '')
  const fileNorm = filePath.replace(/\\/g, '/')
  if (normalizePathForCompare(fileNorm).startsWith(`${normalizePathForCompare(rootNorm)}/`)) {
    return fileNorm.slice(rootNorm.length + 1)
  }
  return fileNorm.split('/').at(-1) ?? filePath
}

function groupErrorsByFile(
  errors: TsProjectCheckError[],
  worktreePath: string
): {
  groups: TsProblemFileGroup[]
  countsByFile: Map<string, { errors: number; warnings: number }>
} {
  const groupMap = new Map<string, TsProblemFileGroup>()
  const countsByFile = new Map<string, { errors: number; warnings: number }>()

  for (const err of errors) {
    const key = normalizePathForCompare(err.filePath)
    let group = groupMap.get(key)
    if (!group) {
      group = {
        filePath: err.filePath,
        relativePath: computeRelativePath(worktreePath, err.filePath),
        items: []
      }
      groupMap.set(key, group)
    }
    group.items.push(err)

    const prev = countsByFile.get(err.filePath) ?? { errors: 0, warnings: 0 }
    if (err.severity === 'warning') {
      prev.warnings += 1
    } else {
      prev.errors += 1
    }
    countsByFile.set(err.filePath, prev)
  }

  return { groups: Array.from(groupMap.values()), countsByFile }
}

let checkSeq = 0

export const useTsProblemsStore = create<TsProblemsState>((set) => ({
  active: false,
  loading: false,
  worktreeId: null,
  worktreePath: null,
  groups: [],
  totalCount: 0,
  truncated: false,
  durationMs: 0,
  statusMessage: null,
  runProjectCheck: async (worktreeId, worktreePath) => {
    if (!window.api?.tsNav) {
      return
    }
    const seq = ++checkSeq
    useTsReferencesStore.getState().close()
    const appState = useAppStore.getState()
    appState.setRightSidebarOpen(true)
    appState.setRightSidebarTab('explorer')

    set({
      active: true,
      loading: true,
      worktreeId,
      worktreePath,
      statusMessage: null
    })

    const result = await window.api.tsNav.projectCheck({ worktreePath })
    if (seq !== checkSeq) {
      return
    }

    const { groups, countsByFile } = groupErrorsByFile(result.errors, worktreePath)
    useTsDiagnosticsStore.getState().replaceWorktreeTsCounts(worktreePath, countsByFile)

    set({
      loading: false,
      groups,
      totalCount: result.errors.length,
      truncated: result.truncated,
      durationMs: result.durationMs,
      statusMessage: result.message ?? null
    })
  },
  close: () => set({ active: false })
}))
