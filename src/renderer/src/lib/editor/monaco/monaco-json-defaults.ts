import type * as Monaco from 'monaco-editor'
import { monacoJsonSchemaRegistry } from './monaco-json-schema-registry'
import { normalizeMonacoSchemaUri } from './monaco-json-schema-utils'

export function installMonacoJsonDefaults(monacoApi: typeof Monaco): () => void {
  const modelContentSubs = new Map<string, Monaco.IDisposable>()

  return monacoJsonSchemaRegistry.attachHost({
    setDiagnosticsOptions: (options) => {
      monacoApi.json.jsonDefaults.setDiagnosticsOptions(options)
    },
    getBaseDiagnosticsOptions: () => monacoApi.json.jsonDefaults.diagnosticsOptions,
    onFsChanged: window.api?.fs?.onFsChanged
      ? (listener) => window.api.fs.onFsChanged(listener)
      : undefined,
    getOpenModelText: (normalizedUri) => {
      for (const model of monacoApi.editor.getModels()) {
        if (
          !model.isDisposed() &&
          normalizeMonacoSchemaUri(model.uri.toString()) === normalizedUri
        ) {
          return model.getValue()
        }
      }
      return null
    },
    onOpenModelChanged: (listener) => {
      const watchModel = (model: Monaco.editor.ITextModel): void => {
        const uriKey = normalizeMonacoSchemaUri(model.uri.toString())
        if (modelContentSubs.has(uriKey)) {
          return
        }
        modelContentSubs.set(
          uriKey,
          model.onDidChangeContent(() => {
            if (!model.isDisposed()) {
              listener(uriKey, model.getValue())
            }
          })
        )
      }

      for (const model of monacoApi.editor.getModels()) {
        watchModel(model)
      }

      const createSub = monacoApi.editor.onDidCreateModel((model) => {
        watchModel(model)
        if (!model.isDisposed()) {
          listener(normalizeMonacoSchemaUri(model.uri.toString()), model.getValue())
        }
      })

      const disposeSub = monacoApi.editor.onWillDisposeModel((model) => {
        const uriKey = normalizeMonacoSchemaUri(model.uri.toString())
        modelContentSubs.get(uriKey)?.dispose()
        modelContentSubs.delete(uriKey)
        listener(uriKey, null)
      })

      return () => {
        createSub.dispose()
        disposeSub.dispose()
        for (const sub of modelContentSubs.values()) {
          sub.dispose()
        }
        modelContentSubs.clear()
      }
    }
  })
}
