import type * as Monaco from 'monaco-editor'
import { useAppStore } from '@/store/index'
import { detectLanguage } from '../../shared/editor-language/editor-language-detect'
import { parseWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import {
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'
import type { TsNavLocation } from '../shared/ts-navigation-types'

export type ModelNavContext = {
  filePath: string
  worktreeId: string
  worktreePath: string
  runtimeEnvironmentId: string | null
}

const modelContextByUri = new Map<string, ModelNavContext>()
const targetContextByUri = new Map<string, ModelNavContext>()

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

function resolveWorktreePath(worktreeId: string | undefined): string | null {
  if (!worktreeId) {
    return null
  }
  const state = useAppStore.getState()
  const parsedWorkspaceKey = parseWorkspaceKey(worktreeId)
  if (parsedWorkspaceKey?.type === 'folder') {
    return (
      selectFolderWorkspaces(state).find(
        (workspace) => workspace.id === parsedWorkspaceKey.folderWorkspaceId
      )?.folderPath ?? null
    )
  }
  const worktrees = Object.values(selectWorktreesByRepo(state) ?? {}).flat()
  return worktrees.find((worktree) => worktree.id === worktreeId)?.path ?? null
}

const TS_LSP_LANGUAGE_IDS = new Set([
  'typescript',
  'javascript',
  'typescriptreact',
  'javascriptreact'
])

export function getTsNavModelContext(modelUri: string): ModelNavContext | undefined {
  return modelContextByUri.get(modelUri)
}

/** Returns true when our local tsserver LSP owns definition/references/hover for this model. */
export function isModelHandledByCustomTsLsp(model: Monaco.editor.ITextModel): boolean {
  return Boolean(
    window.api?.tsNav &&
    TS_LSP_LANGUAGE_IDS.has(model.getLanguageId()) &&
    modelContextByUri.has(model.uri.toString())
  )
}

export function registerTsNavModelContext(params: {
  modelUri: string
  fileId: string
  filePath: string
  worktreeId: string | undefined
  content?: string
}): () => void {
  const { modelUri, fileId, filePath, worktreeId } = params
  if (!worktreeId || !filePath) {
    return () => {}
  }
  const worktreePath = resolveWorktreePath(worktreeId)
  if (!worktreePath) {
    return () => {}
  }

  const file = useAppStore.getState().openFiles.find((entry) => entry.id === fileId)
  const runtimeEnvironmentId = file?.runtimeEnvironmentId ?? null
  // Skip remote runtime files because local tsserver only indexes local worktrees.
  if (runtimeEnvironmentId) {
    return () => {}
  }

  const context: ModelNavContext = {
    filePath,
    worktreeId,
    worktreePath,
    runtimeEnvironmentId
  }
  modelContextByUri.set(modelUri, context)

  // Warm up tsserver in the background when a TS/JS file opens so gd/gr/F12 respond immediately.
  if (/\.(?:[cm]?[jt]sx?)$/i.test(filePath) && window.api?.tsNav) {
    void window.api.tsNav
      .syncFile({ worktreePath, filePath, content: params.content ?? '' })
      .catch(() => {})
  }

  return () => {
    if (modelContextByUri.get(modelUri) === context) {
      modelContextByUri.delete(modelUri)
    }
  }
}

export function resolveTsNavLocationUri(
  monaco: typeof Monaco,
  sourceModel: Monaco.editor.ITextModel,
  sourceContext: ModelNavContext,
  location: TsNavLocation
): Monaco.Uri {
  const targetComparable = normalizePathForCompare(location.filePath)
  if (normalizePathForCompare(sourceContext.filePath) === targetComparable) {
    return sourceModel.uri
  }

  for (const [uriString, ctx] of modelContextByUri.entries()) {
    if (
      ctx.worktreeId === sourceContext.worktreeId &&
      normalizePathForCompare(ctx.filePath) === targetComparable
    ) {
      return monaco.Uri.parse(uriString)
    }
  }

  const uri = monaco.Uri.file(location.filePath)
  targetContextByUri.set(uri.toString(), {
    filePath: location.filePath,
    worktreeId: sourceContext.worktreeId,
    worktreePath: sourceContext.worktreePath,
    runtimeEnvironmentId: sourceContext.runtimeEnvironmentId
  })
  return uri
}

export function openTsNavTargetInOrcaEditor(
  source: Monaco.editor.ICodeEditor,
  resource: Monaco.Uri,
  selectionOrPosition?: Monaco.IRange | Monaco.IPosition
): boolean {
  const resourceKey = resource.toString()
  const line =
    selectionOrPosition && 'startLineNumber' in selectionOrPosition
      ? selectionOrPosition.startLineNumber
      : (selectionOrPosition?.lineNumber ?? 1)
  const column =
    selectionOrPosition && 'startColumn' in selectionOrPosition
      ? selectionOrPosition.startColumn
      : (selectionOrPosition?.column ?? 1)

  // Let upstream's navigation opener handle same-file jumps so Navigation History records them.
  if (source.getModel()?.uri.toString() === resourceKey) {
    return false
  }

  const targetContext =
    targetContextByUri.get(resourceKey) ?? modelContextByUri.get(resourceKey) ?? null
  if (!targetContext) {
    return false
  }

  const state = useAppStore.getState()
  const targetComparable = normalizePathForCompare(targetContext.filePath)
  const existingOpen = state.openFiles.find(
    (f) =>
      f.worktreeId === targetContext.worktreeId &&
      normalizePathForCompare(f.filePath) === targetComparable
  )
  const canonicalFilePath = existingOpen ? existingOpen.filePath : targetContext.filePath
  const relativePath = computeRelativePath(targetContext.worktreePath, canonicalFilePath)
  const opened = state.openFile(
    {
      filePath: canonicalFilePath,
      relativePath,
      worktreeId: targetContext.worktreeId,
      runtimeEnvironmentId: targetContext.runtimeEnvironmentId,
      language: detectLanguage(relativePath),
      mode: 'edit'
    },
    {
      focusEditor: true,
      suppressActiveRuntimeFallback: targetContext.runtimeEnvironmentId === null,
      requireSelectionForResult: true
    }
  )

  const reveal = (fileId: string | undefined): void => {
    if (fileId) {
      // Keep selection collapsed so jumping via F12 / Ctrl+Click does not enter Vim Visual mode.
      useAppStore.getState().setPendingEditorReveal({
        fileId,
        filePath: canonicalFilePath,
        line,
        column,
        matchLength: 0,
        lfPosition: true
      })
    }
  }
  if (typeof opened === 'string') {
    reveal(opened)
  } else {
    void opened.then(reveal)
  }
  return true
}
