import { create } from 'zustand'
import type { editor } from 'monaco-editor'
import { useAppStore } from '@/store/index'
import { detectLanguage } from '../../shared/editor-language/editor-language-detect'
import type { TsNavLocation } from '../shared/ts-navigation-types'
import { getTsNavModelContext, type ModelNavContext } from './ts-navigation-context'

export type TsReferenceItem = {
  filePath: string
  line: number
  column: number
  endColumn: number
  lineText: string
}

export type TsReferenceFileGroup = {
  filePath: string
  relativePath: string
  items: TsReferenceItem[]
}

type TsReferencesState = {
  active: boolean
  loading: boolean
  symbolName: string
  worktreeId: string | null
  worktreePath: string | null
  runtimeEnvironmentId: string | null
  groups: TsReferenceFileGroup[]
  totalCount: number
  focusRequestSeq: number
  startSearch: (params: {
    symbolName: string
    worktreeId: string
    worktreePath: string
    runtimeEnvironmentId: string | null
  }) => void
  setResults: (groups: TsReferenceFileGroup[], totalCount: number) => void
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

export const useTsReferencesStore = create<TsReferencesState>((set) => ({
  active: false,
  loading: false,
  symbolName: '',
  worktreeId: null,
  worktreePath: null,
  runtimeEnvironmentId: null,
  groups: [],
  totalCount: 0,
  focusRequestSeq: 0,
  startSearch: ({ symbolName, worktreeId, worktreePath, runtimeEnvironmentId }) =>
    set((state) => ({
      active: true,
      loading: true,
      symbolName,
      worktreeId,
      worktreePath,
      runtimeEnvironmentId,
      groups: [],
      totalCount: 0,
      focusRequestSeq: state.focusRequestSeq + 1
    })),
  setResults: (groups, totalCount) => set({ loading: false, groups, totalCount }),
  close: () => set({ active: false, loading: false })
}))

export function openTsLocationInOrca(params: {
  sourceEditor?: editor.ICodeEditor
  filePath: string
  worktreeId: string
  worktreePath: string
  runtimeEnvironmentId: string | null
  line: number
  column: number
  matchLength?: number
}): void {
  const { sourceEditor, filePath, worktreeId, worktreePath, runtimeEnvironmentId, line, column } =
    params

  const sourceModelUri = sourceEditor?.getModel()?.uri.toString()
  const sourceContext = sourceModelUri ? getTsNavModelContext(sourceModelUri) : undefined
  if (
    sourceEditor &&
    sourceContext &&
    normalizePathForCompare(sourceContext.filePath) === normalizePathForCompare(filePath)
  ) {
    sourceEditor.setPosition({ lineNumber: line, column })
    sourceEditor.revealPositionInCenter({ lineNumber: line, column })
    sourceEditor.focus()
    return
  }

  const state = useAppStore.getState()
  const relativePath = computeRelativePath(worktreePath, filePath)
  state.openFile(
    {
      filePath,
      relativePath,
      worktreeId,
      runtimeEnvironmentId,
      language: detectLanguage(relativePath),
      mode: 'edit'
    },
    {
      suppressActiveRuntimeFallback: runtimeEnvironmentId === null
    }
  )

  state.setPendingEditorReveal(null)
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      // Pass matchLength: 0 so Monaco places a collapsed cursor instead of a non-empty selection that triggers Vim Visual mode.
      useAppStore.getState().setPendingEditorReveal({
        filePath,
        line,
        column,
        matchLength: 0
      })
    })
  })
}

function groupReferencesByFile(
  locations: TsNavLocation[],
  context: ModelNavContext
): TsReferenceFileGroup[] {
  const map = new Map<string, TsReferenceFileGroup>()
  for (const loc of locations) {
    const key = normalizePathForCompare(loc.filePath)
    let group = map.get(key)
    if (!group) {
      group = {
        filePath: loc.filePath,
        relativePath: computeRelativePath(context.worktreePath, loc.filePath),
        items: []
      }
      map.set(key, group)
    }
    group.items.push({
      filePath: loc.filePath,
      line: loc.startLine,
      column: loc.startColumn,
      endColumn: loc.endColumn,
      lineText: (loc.lineText ?? '').trim()
    })
  }
  return Array.from(map.values())
}

export async function triggerTsGoToDefinition(
  editorInstance: editor.IStandaloneCodeEditor
): Promise<void> {
  const model = editorInstance.getModel()
  const position = editorInstance.getPosition()
  if (!model || !position) {
    return
  }
  const context = getTsNavModelContext(model.uri.toString())
  if (!context || !window.api?.tsNav) {
    editorInstance.trigger('vim', 'editor.action.revealDefinition', null)
    return
  }

  const result = await window.api.tsNav.definition({
    worktreePath: context.worktreePath,
    filePath: context.filePath,
    line: position.lineNumber,
    column: position.column,
    content: model.getValue()
  })

  if (result.locations.length === 0) {
    editorInstance.trigger('vim', 'editor.action.revealDefinition', null)
    return
  }

  const first = result.locations[0]
  openTsLocationInOrca({
    sourceEditor: editorInstance,
    filePath: first.filePath,
    worktreeId: context.worktreeId,
    worktreePath: context.worktreePath,
    runtimeEnvironmentId: context.runtimeEnvironmentId,
    line: first.startLine,
    column: first.startColumn,
    matchLength:
      first.startLine === first.endLine ? Math.max(0, first.endColumn - first.startColumn) : 0
  })
}

export async function triggerTsFindReferencesInSidebar(
  editorInstance: editor.IStandaloneCodeEditor
): Promise<void> {
  const model = editorInstance.getModel()
  const position = editorInstance.getPosition()
  if (!model || !position) {
    return
  }
  const context = getTsNavModelContext(model.uri.toString())
  if (!context || !window.api?.tsNav) {
    editorInstance.trigger('vim', 'editor.action.referenceSearch.trigger', null)
    return
  }

  const word = model.getWordAtPosition(position)?.word ?? ''
  const appState = useAppStore.getState()
  appState.setRightSidebarOpen(true)
  appState.setRightSidebarTab('explorer')

  const refStore = useTsReferencesStore.getState()
  refStore.startSearch({
    symbolName: word,
    worktreeId: context.worktreeId,
    worktreePath: context.worktreePath,
    runtimeEnvironmentId: context.runtimeEnvironmentId
  })

  const result = await window.api.tsNav.references({
    worktreePath: context.worktreePath,
    filePath: context.filePath,
    line: position.lineNumber,
    column: position.column,
    content: model.getValue()
  })

  const groups = groupReferencesByFile(result.locations, context)
  useTsReferencesStore.getState().setResults(groups, result.locations.length)
}
