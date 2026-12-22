import { useEffect } from 'react'
import * as monacoApi from 'monaco-editor'
import type * as Monaco from 'monaco-editor'
import type { TsNavDiagnostic } from '../shared/ts-navigation-types'
import { getTsNavModelContext, registerTsNavModelContext } from './ts-navigation-context'
import {
  ensureSidebarFocusShortcutInstalled,
  registerActiveMonacoEditor
} from './sidebar-focus-navigation'
import { useAppStore } from '@/store/index'
import { useTsDiagnosticsStore } from './ts-diagnostics-store'
import { registerNavigationModelContext } from '@/lib/editor/navigation/monaco-code-navigation'

const TS_MARKER_OWNER = 'orca-ts-diagnostics'
const ESLINT_MARKER_OWNER = 'orca-eslint-diagnostics'
const TS_DEBOUNCE_MS = 450
const ESLINT_DEBOUNCE_MS = 500
const SUPPORTED_EXT = /\.(?:[cm]?[jt]sx?)$/i

function countBySeverity(diagnostics: TsNavDiagnostic[]): { errors: number; warnings: number } {
  let errors = 0
  let warnings = 0
  for (const diag of diagnostics) {
    if (diag.severity === 'error') {
      errors += 1
    } else if (diag.severity === 'warning') {
      warnings += 1
    }
  }
  return { errors, warnings }
}

function toMarkerData(
  monaco: typeof Monaco,
  diagnostics: TsNavDiagnostic[]
): Monaco.editor.IMarkerData[] {
  return diagnostics.map((diag) => ({
    startLineNumber: diag.startLine,
    startColumn: diag.startColumn,
    endLineNumber: diag.endLine,
    endColumn: diag.endColumn,
    message: diag.message,
    severity:
      diag.severity === 'error'
        ? monaco.MarkerSeverity.Error
        : diag.severity === 'warning'
          ? monaco.MarkerSeverity.Warning
          : monaco.MarkerSeverity.Info,
    source: diag.source,
    ...(diag.code !== undefined ? { code: String(diag.code) } : {})
  }))
}

export function useCustomTsEditor(params: {
  editorInstance: Monaco.editor.IStandaloneCodeEditor | null
  modelUri: string
  fileId: string
  filePath: string
  relativePath: string
  worktreeId: string | undefined
}): void {
  const { editorInstance, modelUri, fileId, filePath, relativePath, worktreeId } = params
  useEffect(() => {
    if (!editorInstance || !worktreeId) {
      return
    }
    const registerCurrent = (): (() => void) => {
      const model = editorInstance.getModel()
      return model
        ? registerNavigationModelContext(model.uri.toString(), {
            worktreeId,
            filePath,
            relativePath
          })
        : () => {}
    }
    let unregister = registerCurrent()
    const modelSub = editorInstance.onDidChangeModel(() => {
      unregister()
      unregister = registerCurrent()
    })
    return () => {
      modelSub.dispose()
      unregister()
    }
  }, [editorInstance, modelUri, worktreeId, filePath, relativePath])
  useEffect(() => {
    if (!editorInstance) {
      return
    }
    return installCustomTsEditorHooks(editorInstance, monacoApi, {
      modelUri,
      fileId,
      filePath,
      worktreeId,
      content: editorInstance.getValue()
    })
  }, [editorInstance, modelUri, fileId, filePath, worktreeId])
}

export function installCustomTsEditorHooks(
  editorInstance: Monaco.editor.IStandaloneCodeEditor,
  monaco: typeof Monaco,
  params: {
    modelUri: string
    fileId: string
    filePath: string
    worktreeId: string | undefined
    content?: string
  }
): () => void {
  ensureSidebarFocusShortcutInstalled()
  const unregister = registerTsNavModelContext(params)
  const unregisterEditor = registerActiveMonacoEditor(params.fileId, editorInstance)
  const disposeDiagnostics = installMonacoDiagnosticsSync(
    editorInstance,
    monaco,
    params.filePath,
    params.fileId
  )
  return () => {
    disposeDiagnostics()
    unregister()
    unregisterEditor()
  }
}

export function installMonacoDiagnosticsSync(
  editorInstance: Monaco.editor.IStandaloneCodeEditor,
  monaco: typeof Monaco,
  filePath: string,
  fileId?: string
): () => void {
  if (!SUPPORTED_EXT.test(filePath) || !window.api?.tsNav) {
    return () => {}
  }

  let disposed = false
  let tsRequestSeq = 0
  let eslintRequestSeq = 0
  let tsTimer: ReturnType<typeof setTimeout> | null = null
  let eslintTimer: ReturnType<typeof setTimeout> | null = null
  let lastContext: { worktreePath: string; filePath: string } | null = null

  const runTsDiagnostics = (): void => {
    const model = editorInstance.getModel()
    if (!model || disposed || !window.api?.tsNav) {
      return
    }
    const context = getTsNavModelContext(model.uri.toString())
    if (!context) {
      return
    }
    lastContext = { worktreePath: context.worktreePath, filePath: context.filePath }
    const seq = ++tsRequestSeq
    void window.api.tsNav
      .diagnostics({
        worktreePath: context.worktreePath,
        filePath: context.filePath,
        content: model.getValue()
      })
      .then((result) => {
        if (disposed || seq !== tsRequestSeq || model.isDisposed()) {
          return
        }
        monaco.editor.setModelMarkers(
          model,
          TS_MARKER_OWNER,
          toMarkerData(monaco, result.diagnostics)
        )
        const counts = countBySeverity(result.diagnostics)
        useTsDiagnosticsStore
          .getState()
          .setSourceCounts(context.filePath, 'ts', counts.errors, counts.warnings)
      })
      .catch(() => {})
  }

  const runEslintDiagnostics = (): void => {
    const model = editorInstance.getModel()
    if (!model || disposed || !window.api?.tsNav) {
      return
    }
    const context = getTsNavModelContext(model.uri.toString())
    if (!context) {
      return
    }
    lastContext = { worktreePath: context.worktreePath, filePath: context.filePath }
    const seq = ++eslintRequestSeq
    void window.api.tsNav
      .eslintDiagnostics({
        worktreePath: context.worktreePath,
        filePath: context.filePath,
        content: model.getValue()
      })
      .then((result) => {
        if (disposed || seq !== eslintRequestSeq || model.isDisposed()) {
          return
        }
        monaco.editor.setModelMarkers(
          model,
          ESLINT_MARKER_OWNER,
          toMarkerData(monaco, result.diagnostics)
        )
        const counts = countBySeverity(result.diagnostics)
        useTsDiagnosticsStore
          .getState()
          .setSourceCounts(context.filePath, 'eslint', counts.errors, counts.warnings)
      })
      .catch(() => {})
  }

  const scheduleAll = (): void => {
    if (tsTimer !== null) {
      clearTimeout(tsTimer)
    }
    if (eslintTimer !== null) {
      clearTimeout(eslintTimer)
    }
    tsTimer = setTimeout(runTsDiagnostics, TS_DEBOUNCE_MS)
    eslintTimer = setTimeout(runEslintDiagnostics, ESLINT_DEBOUNCE_MS)
  }

  const triggerImmediateRefresh = (): void => {
    if (tsTimer !== null) {
      clearTimeout(tsTimer)
      tsTimer = null
    }
    if (eslintTimer !== null) {
      clearTimeout(eslintTimer)
      eslintTimer = null
    }
    runTsDiagnostics()
    runEslintDiagnostics()
  }

  const changeSub = editorInstance.onDidChangeModelContent(() => {
    scheduleAll()
  })

  const modelSub = editorInstance.onDidChangeModel(() => {
    scheduleAll()
  })

  let wasDirty = Boolean(
    fileId && useAppStore.getState().openFiles.find((entry) => entry.id === fileId)?.isDirty
  )
  const unsubscribeSave = fileId
    ? useAppStore.subscribe((state) => {
        const isDirty = Boolean(state.openFiles.find((entry) => entry.id === fileId)?.isDirty)
        if (wasDirty && !isDirty) {
          triggerImmediateRefresh()
        }
        wasDirty = isDirty
      })
    : () => {}

  // Run initial diagnostics shortly after mount once model text is synced.
  tsTimer = setTimeout(runTsDiagnostics, 200)
  eslintTimer = setTimeout(runEslintDiagnostics, 350)

  return () => {
    disposed = true
    changeSub.dispose()
    modelSub.dispose()
    unsubscribeSave()
    if (tsTimer !== null) {
      clearTimeout(tsTimer)
    }
    if (eslintTimer !== null) {
      clearTimeout(eslintTimer)
    }
    const model = editorInstance.getModel()
    const currentContext = model ? getTsNavModelContext(model.uri.toString()) : null
    const cleanupContext = currentContext
      ? { worktreePath: currentContext.worktreePath, filePath: currentContext.filePath }
      : lastContext
    if (model && !model.isDisposed()) {
      monaco.editor.setModelMarkers(model, TS_MARKER_OWNER, [])
      monaco.editor.setModelMarkers(model, ESLINT_MARKER_OWNER, [])
    }
    if (cleanupContext && window.api?.tsNav) {
      const stillOpenElsewhere = useAppStore
        .getState()
        .openFiles.some(
          (entry) =>
            entry.id !== fileId &&
            entry.filePath.replace(/\\/g, '/').toLowerCase() ===
              cleanupContext.filePath.replace(/\\/g, '/').toLowerCase()
        )
      if (!stillOpenElsewhere) {
        void window.api.tsNav.closeFile(cleanupContext).catch(() => {})
      }
    }
  }
}
