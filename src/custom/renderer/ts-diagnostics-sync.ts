import { useEffect } from 'react'
import * as monacoApi from 'monaco-editor'
import type * as Monaco from 'monaco-editor'
import type { TsNavDiagnostic } from '../shared/ts-navigation-types'
import { getTsNavModelContext, registerTsNavModelContext } from './ts-navigation-context'
import {
  ensureSidebarFocusShortcutInstalled,
  registerActiveMonacoEditor
} from './sidebar-focus-navigation'
import { useTsDiagnosticsStore } from './ts-diagnostics-store'
import { registerNavigationModelContext } from '@/lib/editor/navigation/monaco-code-navigation'

const TS_MARKER_OWNER = 'orca-ts-diagnostics'
const ESLINT_MARKER_OWNER = 'orca-eslint-diagnostics'
const TS_DEBOUNCE_MS = 450
const ESLINT_DEBOUNCE_MS = 1000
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
    message:
      diag.code !== undefined ? `${diag.message} (${diag.source}:${diag.code})` : diag.message,
    severity:
      diag.severity === 'error'
        ? monaco.MarkerSeverity.Error
        : diag.severity === 'warning'
          ? monaco.MarkerSeverity.Warning
          : monaco.MarkerSeverity.Info,
    source: diag.source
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
  const disposeDiagnostics = installMonacoDiagnosticsSync(editorInstance, monaco, params.filePath)
  return () => {
    unregister()
    unregisterEditor()
    disposeDiagnostics()
  }
}

export function installMonacoDiagnosticsSync(
  editorInstance: Monaco.editor.IStandaloneCodeEditor,
  monaco: typeof Monaco,
  filePath: string
): () => void {
  if (!SUPPORTED_EXT.test(filePath) || !window.api?.tsNav) {
    return () => {}
  }

  let disposed = false
  let tsRequestSeq = 0
  let eslintRequestSeq = 0
  let tsTimer: ReturnType<typeof setTimeout> | null = null
  let eslintTimer: ReturnType<typeof setTimeout> | null = null

  const runTsDiagnostics = (): void => {
    const model = editorInstance.getModel()
    if (!model || disposed || !window.api?.tsNav) {
      return
    }
    const context = getTsNavModelContext(model.uri.toString())
    if (!context) {
      return
    }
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

  const changeSub = editorInstance.onDidChangeModelContent(() => {
    scheduleAll()
  })

  // Run initial diagnostics shortly after mount once model text is synced.
  tsTimer = setTimeout(runTsDiagnostics, 200)
  eslintTimer = setTimeout(runEslintDiagnostics, 600)

  return () => {
    disposed = true
    changeSub.dispose()
    if (tsTimer !== null) {
      clearTimeout(tsTimer)
    }
    if (eslintTimer !== null) {
      clearTimeout(eslintTimer)
    }
    const model = editorInstance.getModel()
    if (model && !model.isDisposed()) {
      monaco.editor.setModelMarkers(model, TS_MARKER_OWNER, [])
      monaco.editor.setModelMarkers(model, ESLINT_MARKER_OWNER, [])
    }
  }
}
