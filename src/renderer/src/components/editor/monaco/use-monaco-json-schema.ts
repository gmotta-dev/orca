import { useEffect, useId, useRef } from 'react'
import type { editor } from 'monaco-editor'
import { useAppStore } from '@/store/index'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { findFirstIndexedWorktree } from '@/lib/workspace/ownership/worktree-runtime-owner-index'
import { documentResourceAccess } from '@/lib/files/access/local-file-access'
import { readRuntimeFilePreview } from '@/runtime/files/reads/runtime-file-read-client'
import { deriveMarkdownPreviewSourceRoot } from '../markdown-preview/links/markdown-preview-source-routing'
import { useDocumentImageRuntimeContext } from '../markdown-preview/surface/use-document-image-runtime-context'
import { monacoJsonSchemaRegistry } from '@/lib/editor/monaco/monaco-json-schema-registry'
import {
  extractTopLevelJsonSchema,
  resolveLocalJsonSchemaTarget
} from '@/lib/editor/monaco/monaco-json-schema-utils'

const SCHEMA_SYNC_DEBOUNCE_MS = 250

export function useMonacoJsonSchema(params: {
  editorInstance: editor.IStandaloneCodeEditor | null
  modelUri: string
  fileId: string
  filePath: string
  worktreeId: string | undefined
  language: string
  content: string
}): void {
  const { editorInstance, modelUri, fileId, filePath, worktreeId, language, content } = params
  const isJson = language === 'json'
  const ownerId = useId()
  const contentRef = useRef(content)
  contentRef.current = content

  const openFile = useAppStore((state) =>
    isJson ? state.openFiles?.find((entry) => entry.id === fileId) : undefined
  )
  const rootPath = useAppStore((state) =>
    isJson && worktreeId
      ? (findFirstIndexedWorktree(selectWorktreesByRepo(state), worktreeId)?.path ?? null)
      : null
  )

  const { connectionId, runtimeContext: documentRuntimeContext } = useDocumentImageRuntimeContext({
    filePath,
    worktreeId: worktreeId ?? null,
    worktreeRoot:
      rootPath ??
      (worktreeId ? deriveMarkdownPreviewSourceRoot(filePath, openFile?.relativePath) : null),
    runtimeEnvironmentId: openFile?.runtimeEnvironmentId,
    externalSshTargetId: openFile?.externalSshTargetId
  })

  // Prevent reading a remote-owned file's local $schema off the client disk before owner resolution finishes.
  const schemaRuntimeContext =
    documentRuntimeContext === undefined && openFile?.runtimeEnvironmentId?.trim()
      ? null
      : documentRuntimeContext

  useEffect(() => {
    if (!isJson || !filePath || schemaRuntimeContext === null) {
      monacoJsonSchemaRegistry.unregister(ownerId)
      return
    }

    const access = documentResourceAccess(filePath)
    const readSchemaText = async (diskPath: string): Promise<string | null> => {
      const result = !schemaRuntimeContext
        ? await window.api.fs.readFile({
            filePath: diskPath,
            connectionId: connectionId ?? undefined,
            ...(!connectionId ? { access } : {})
          })
        : await readRuntimeFilePreview(
            {
              ...schemaRuntimeContext,
              connectionId: schemaRuntimeContext.connectionId ?? connectionId ?? undefined
            },
            diskPath,
            access
          )
      return !result.isBinary && typeof result.content === 'string' ? result.content : null
    }

    let lastRawSchema: string | null | undefined
    let debounceTimer: ReturnType<typeof setTimeout> | null = null

    const syncFromText = (text: string): void => {
      const rawSchema = extractTopLevelJsonSchema(text)
      if (rawSchema === lastRawSchema) {
        return
      }
      lastRawSchema = rawSchema
      const target = rawSchema ? resolveLocalJsonSchemaTarget(rawSchema, filePath, modelUri) : null
      if (!target) {
        monacoJsonSchemaRegistry.unregister(ownerId)
        return
      }
      void monacoJsonSchemaRegistry.register(ownerId, {
        modelUri,
        filePath,
        target,
        connectionId,
        readSchemaText
      })
    }

    const initialText = editorInstance?.getModel()?.getValue() ?? contentRef.current
    syncFromText(initialText)

    const changeSub = editorInstance?.onDidChangeModelContent(() => {
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer)
      }
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        const model = editorInstance.getModel()
        if (model && !model.isDisposed()) {
          syncFromText(model.getValue())
        }
      }, SCHEMA_SYNC_DEBOUNCE_MS)
    })

    return () => {
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer)
      }
      changeSub?.dispose()
      monacoJsonSchemaRegistry.unregister(ownerId)
    }
  }, [isJson, ownerId, filePath, modelUri, connectionId, schemaRuntimeContext, editorInstance])
}
