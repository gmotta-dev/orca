import type * as Monaco from 'monaco-editor'
import { detectLanguage } from '../../shared/editor-language/editor-language-detect'
import type { TsNavLocation } from '../shared/ts-navigation-types'
import { registerEnhancedCSharpSyntax } from './csharp-monaco-syntax'
import {
  getTsNavModelContext,
  openTsNavTargetInOrcaEditor,
  registerTsNavModelContext,
  resolveTsNavLocationUri
} from './ts-navigation-context'

export { registerTsNavModelContext }

const TS_LANGUAGES = ['typescript', 'javascript'] as const
const MAX_REFERENCE_PREVIEW_FILES = 20
const MAX_TRANSIENT_PREVIEW_MODELS = 40

const transientPreviewModels = new Map<string, Monaco.editor.ITextModel>()
let providersInstalled = false

function mapCompletionKind(
  monaco: typeof Monaco,
  kind: string
): Monaco.languages.CompletionItemKind {
  switch (kind) {
    case 'method':
    case 'getter':
    case 'setter':
      return monaco.languages.CompletionItemKind.Method
    case 'function':
    case 'local function':
      return monaco.languages.CompletionItemKind.Function
    case 'constructor':
      return monaco.languages.CompletionItemKind.Constructor
    case 'property':
    case 'JSX attribute':
      return monaco.languages.CompletionItemKind.Property
    case 'var':
    case 'let':
    case 'const':
    case 'local var':
    case 'parameter':
      return monaco.languages.CompletionItemKind.Variable
    case 'class':
    case 'local class':
      return monaco.languages.CompletionItemKind.Class
    case 'interface':
      return monaco.languages.CompletionItemKind.Interface
    case 'type':
    case 'type parameter':
    case 'primitive type':
      return monaco.languages.CompletionItemKind.TypeParameter
    case 'enum':
      return monaco.languages.CompletionItemKind.Enum
    case 'enum member':
      return monaco.languages.CompletionItemKind.EnumMember
    case 'module':
    case 'external module name':
    case 'directory':
      return monaco.languages.CompletionItemKind.Module
    case 'keyword':
      return monaco.languages.CompletionItemKind.Keyword
    default:
      return monaco.languages.CompletionItemKind.Text
  }
}

function toMonacoRange(monaco: typeof Monaco, location: TsNavLocation): Monaco.Range {
  return new monaco.Range(
    location.startLine,
    location.startColumn,
    location.endLine,
    location.endColumn
  )
}

async function ensurePreviewModelsForReferences(
  monaco: typeof Monaco,
  targets: { uri: Monaco.Uri; filePath: string }[]
): Promise<void> {
  const missing: { uri: Monaco.Uri; filePath: string }[] = []
  const seen = new Set<string>()
  for (const target of targets) {
    const key = target.uri.toString()
    if (seen.has(key) || monaco.editor.getModel(target.uri)) {
      continue
    }
    seen.add(key)
    missing.push(target)
    if (missing.length >= MAX_REFERENCE_PREVIEW_FILES) {
      break
    }
  }

  await Promise.all(
    missing.map(async ({ uri, filePath }) => {
      try {
        const result = await window.api.fs.readFile({ filePath })
        if (result.isBinary || monaco.editor.getModel(uri)) {
          return
        }
        const model = monaco.editor.createModel(result.content, detectLanguage(filePath), uri)
        transientPreviewModels.set(uri.toString(), model)
        if (transientPreviewModels.size > MAX_TRANSIENT_PREVIEW_MODELS) {
          const oldestKey = transientPreviewModels.keys().next().value
          if (oldestKey) {
            const oldest = transientPreviewModels.get(oldestKey)
            transientPreviewModels.delete(oldestKey)
            oldest?.dispose()
          }
        }
      } catch {
        // Ignore unreadable reference targets.
      }
    })
  )
}

export function installMonacoTsNavigationProviders(monaco: typeof Monaco): void {
  registerEnhancedCSharpSyntax(monaco)
  if (providersInstalled || !window.api?.tsNav) {
    return
  }
  providersInstalled = true

  // Disable Monaco's built-in single-file TS/JS providers so sandboxed worker junk never overrides or duplicates real tsserver IntelliSense.
  const disabledBuiltins: Monaco.typescript.ModeConfiguration = {
    completionItems: false,
    hovers: false,
    definitions: false,
    references: false,
    diagnostics: false,
    documentSymbols: false,
    documentRangeFormattingEdits: true,
    signatureHelp: true,
    rename: false,
    inlayHints: false
  }
  monaco.typescript.typescriptDefaults.setModeConfiguration(disabledBuiltins)
  monaco.typescript.javascriptDefaults.setModeConfiguration(disabledBuiltins)

  monaco.editor.registerEditorOpener({
    openCodeEditor(source, resource, selectionOrPosition) {
      return openTsNavTargetInOrcaEditor(source, resource, selectionOrPosition)
    }
  })

  for (const languageId of TS_LANGUAGES) {
    monaco.languages.registerDefinitionProvider(languageId, {
      async provideDefinition(model, position) {
        const context = getTsNavModelContext(model.uri.toString())
        if (!context || !window.api?.tsNav) {
          return null
        }
        const result = await window.api.tsNav.definition({
          worktreePath: context.worktreePath,
          filePath: context.filePath,
          line: position.lineNumber,
          column: position.column,
          content: model.getValue()
        })
        if (!result.locations.length) {
          return null
        }
        return result.locations.map((loc) => ({
          uri: resolveTsNavLocationUri(monaco, model, context, loc),
          range: toMonacoRange(monaco, loc)
        }))
      }
    })

    monaco.languages.registerReferenceProvider(languageId, {
      async provideReferences(model, position) {
        const context = getTsNavModelContext(model.uri.toString())
        if (!context || !window.api?.tsNav) {
          return null
        }
        const result = await window.api.tsNav.references({
          worktreePath: context.worktreePath,
          filePath: context.filePath,
          line: position.lineNumber,
          column: position.column,
          content: model.getValue()
        })
        if (!result.locations.length) {
          return null
        }
        const mapped = result.locations.map((loc) => ({
          uri: resolveTsNavLocationUri(monaco, model, context, loc),
          filePath: loc.filePath,
          range: toMonacoRange(monaco, loc)
        }))
        await ensurePreviewModelsForReferences(monaco, mapped)
        return mapped.map(({ uri, range }) => ({ uri, range }))
      }
    })

    monaco.languages.registerHoverProvider(languageId, {
      async provideHover(model, position) {
        const context = getTsNavModelContext(model.uri.toString())
        if (!context || !window.api?.tsNav) {
          return null
        }
        const result = await window.api.tsNav.hover({
          worktreePath: context.worktreePath,
          filePath: context.filePath,
          line: position.lineNumber,
          column: position.column,
          content: model.getValue()
        })
        if (!result) {
          return null
        }
        const contents: Monaco.IMarkdownString[] = []
        if (result.displayString) {
          contents.push({ value: `\`\`\`ts\n${result.displayString}\n\`\`\`` })
        }
        if (result.documentation) {
          contents.push({ value: result.documentation })
        }
        return contents.length > 0 ? { contents } : null
      }
    })

    monaco.languages.registerCompletionItemProvider(languageId, {
      triggerCharacters: ['.', '"', "'", '/', '@', '<'],
      async provideCompletionItems(model, position) {
        const context = getTsNavModelContext(model.uri.toString())
        if (!context || !window.api?.tsNav) {
          return null
        }
        const result = await window.api.tsNav.completions({
          worktreePath: context.worktreePath,
          filePath: context.filePath,
          line: position.lineNumber,
          column: position.column,
          content: model.getValue()
        })
        if (!result.items.length) {
          return null
        }
        const word = model.getWordUntilPosition(position)
        const range = new monaco.Range(
          position.lineNumber,
          word.startColumn,
          position.lineNumber,
          word.endColumn
        )
        return {
          incomplete: result.isIncomplete,
          suggestions: result.items.map((item) => {
            // Global ranking: recommended > data properties/variables > methods/other > `$`/`_` meta members.
            const isMetaPrefixed = item.name.startsWith('$') || item.name.startsWith('_')
            const isPropertyLike =
              item.kind === 'property' ||
              item.kind === 'JSX attribute' ||
              item.kind === 'var' ||
              item.kind === 'let' ||
              item.kind === 'const' ||
              item.kind === 'parameter'
            const tier = item.isRecommended
              ? '0'
              : isMetaPrefixed
                ? '3'
                : isPropertyLike
                  ? '1'
                  : '2'
            return {
              label: item.name,
              kind: mapCompletionKind(monaco, item.kind),
              insertText: item.insertText ?? item.name,
              sortText: `${tier}_${item.sortText.padStart(4, '0')}_${item.name}`,
              range,
              _tsResolve: {
                worktreePath: context.worktreePath,
                filePath: context.filePath,
                line: position.lineNumber,
                column: position.column,
                name: item.name
              }
            } as Monaco.languages.CompletionItem
          })
        }
      },
      async resolveCompletionItem(item) {
        const meta = (
          item as Monaco.languages.CompletionItem & {
            _tsResolve?: {
              worktreePath: string
              filePath: string
              line: number
              column: number
              name: string
            }
          }
        )._tsResolve
        if (!meta || !window.api?.tsNav) {
          return item
        }
        const resolved = await window.api.tsNav.completionDetail(meta)
        if (!resolved) {
          return item
        }
        return {
          ...item,
          detail: resolved.detail || item.detail,
          documentation: resolved.documentation
            ? { value: resolved.documentation }
            : item.documentation
        }
      }
    })
  }
}
