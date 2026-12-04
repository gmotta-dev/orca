export type TsNavLocation = {
  filePath: string
  startLine: number
  startColumn: number
  endLine: number
  endColumn: number
  lineText?: string
}

export type TsNavDefinitionResult = {
  locations: TsNavLocation[]
}

export type TsNavReferencesResult = {
  locations: TsNavLocation[]
}

export type TsNavHoverResult = {
  displayString: string
  documentation: string
} | null

export type TsNavSyncFileParams = {
  worktreePath: string
  filePath: string
  content: string
}

export type TsNavCloseFileParams = {
  worktreePath: string
  filePath: string
}

export type TsNavPositionParams = {
  worktreePath: string
  filePath: string
  line: number
  column: number
  content?: string
}

export type TsNavDiagnostic = {
  startLine: number
  startColumn: number
  endLine: number
  endColumn: number
  message: string
  severity: 'error' | 'warning' | 'info'
  code?: string | number
  source: 'ts' | 'eslint'
}

export type TsNavDiagnosticsParams = {
  worktreePath: string
  filePath: string
  content: string
}

export type TsNavDiagnosticsResult = {
  diagnostics: TsNavDiagnostic[]
}

export type TsProjectCheckParams = {
  worktreePath: string
}

export type TsProjectCheckError = {
  filePath: string
  line: number
  column: number
  code: string
  message: string
  severity: 'error' | 'warning'
}

export type TsProjectCheckResult = {
  errors: TsProjectCheckError[]
  truncated: boolean
  durationMs: number
  message?: string
}

export type TsNavCompletionItem = {
  name: string
  kind: string
  sortText: string
  insertText?: string
  isRecommended?: boolean
}

export type TsNavCompletionsResult = {
  items: TsNavCompletionItem[]
  isIncomplete: boolean
}

export type TsNavCompletionDetailParams = {
  worktreePath: string
  filePath: string
  line: number
  column: number
  name: string
}

export type TsNavCompletionDetailResult = {
  detail: string
  documentation: string
} | null
