import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import type {
  TsNavCompletionDetailResult,
  TsNavCompletionItem,
  TsNavCompletionsResult,
  TsNavDiagnostic,
  TsNavLocation
} from '../shared/ts-navigation-types'

export type TsServerSpan = {
  file: string
  start: { line: number; offset: number }
  end: { line: number; offset: number }
  lineText?: string
}

export type TsServerResponseMessage = {
  type?: string
  request_seq?: number
  success?: boolean
  message?: string
  body?: unknown
}

export function toTsServerPath(filePath: string): string {
  return path.resolve(filePath).replace(/\\/g, '/')
}

export function fromTsServerPath(filePath: string): string {
  return path.normalize(filePath)
}

export function inferTsScriptKind(filePath: string): 'TS' | 'TSX' | 'JS' | 'JSX' {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.tsx') {
    return 'TSX'
  }
  if (ext === '.jsx') {
    return 'JSX'
  }
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
    return 'JS'
  }
  return 'TS'
}

export function buildTsOpenArgs(
  worktreePath: string,
  filePath: string,
  content?: string
): Record<string, unknown> {
  return {
    file: toTsServerPath(filePath),
    ...(typeof content === 'string' ? { fileContent: content } : {}),
    scriptKindName: inferTsScriptKind(filePath),
    projectRootPath: toTsServerPath(worktreePath)
  }
}

export function spanToTsNavLocation(span: TsServerSpan): TsNavLocation {
  return {
    filePath: fromTsServerPath(span.file),
    startLine: span.start.line,
    startColumn: span.start.offset,
    endLine: span.end.line,
    endColumn: span.end.offset,
    ...(typeof span.lineText === 'string' ? { lineText: span.lineText } : {})
  }
}

export type TsServerDiagnostic = {
  start?: { line: number; offset: number } | number
  end?: { line: number; offset: number }
  startLocation?: { line: number; offset: number }
  endLocation?: { line: number; offset: number }
  text?: string
  message?: string
  code?: number
  category?: string
}

export function mapTsServerDiagnostics(
  syntactic: TsServerDiagnostic[],
  semantic: TsServerDiagnostic[]
): TsNavDiagnostic[] {
  const all = [
    ...(Array.isArray(syntactic) ? syntactic : []),
    ...(Array.isArray(semantic) ? semantic : [])
  ]
  const diagnostics: TsNavDiagnostic[] = []
  for (const item of all) {
    const startLoc = item.startLocation ?? (typeof item.start === 'object' ? item.start : undefined)
    const endLoc = item.endLocation ?? item.end
    const message = item.message ?? item.text
    if (!startLoc || !endLoc || !message) {
      continue
    }
    const severity: TsNavDiagnostic['severity'] =
      item.category === 'warning' ? 'warning' : item.category === 'suggestion' ? 'info' : 'error'
    diagnostics.push({
      startLine: startLoc.line,
      startColumn: startLoc.offset,
      endLine: endLoc.line,
      endColumn: endLoc.offset,
      message,
      severity,
      code: item.code,
      source: 'ts'
    })
  }
  return diagnostics
}

export type TsServerCompletionEntry = {
  name: string
  kind: string
  sortText?: string
  insertText?: string
  isRecommended?: boolean
}

const numericSortCollator = new Intl.Collator(undefined, { numeric: true })

export function mapTsServerCompletions(
  entries: TsServerCompletionEntry[] | undefined,
  maxItems = 400
): TsNavCompletionsResult {
  const list = Array.isArray(entries) ? entries : []
  // tsserver returns entries alphabetically, not by relevance; sort by sortText before slicing so high-priority properties (e.g. `toast`) are never truncated.
  const sorted = [...list].sort((a, b) => {
    if (Boolean(a.isRecommended) !== Boolean(b.isRecommended)) {
      return a.isRecommended ? -1 : 1
    }
    const sortA = a.sortText ?? '99'
    const sortB = b.sortText ?? '99'
    if (sortA !== sortB) {
      return numericSortCollator.compare(sortA, sortB)
    }
    return a.name.localeCompare(b.name)
  })
  const items: TsNavCompletionItem[] = sorted.slice(0, maxItems).map((entry) => ({
    name: entry.name,
    kind: entry.kind,
    sortText: entry.sortText ?? '99',
    insertText: entry.insertText,
    isRecommended: entry.isRecommended
  }))
  return { items, isIncomplete: list.length > maxItems }
}

export type TsServerCompletionDetailEntry = {
  displayParts?: { text: string }[]
  documentation?: { text: string }[]
}

export function mapTsServerCompletionDetail(
  body: TsServerCompletionDetailEntry[] | undefined
): TsNavCompletionDetailResult {
  const first = Array.isArray(body) ? body[0] : undefined
  if (!first) {
    return null
  }
  const detail = (first.displayParts ?? []).map((p) => p.text).join('')
  const documentation = (first.documentation ?? []).map((p) => p.text).join('')
  return detail || documentation ? { detail, documentation } : null
}

const HEADER_SEPARATOR = Buffer.from('\r\n\r\n')

export function drainTsServerFrames(buffer: Buffer, onMessage: (rawJson: string) => void): Buffer {
  let current = buffer
  while (true) {
    const headerEnd = current.indexOf(HEADER_SEPARATOR)
    if (headerEnd === -1) {
      return current
    }
    const headerText = current.subarray(0, headerEnd).toString('ascii')
    const match = /Content-Length:\s*(\d+)/i.exec(headerText)
    if (!match) {
      current = current.subarray(headerEnd + HEADER_SEPARATOR.length)
      continue
    }
    const contentLength = Number.parseInt(match[1], 10)
    const bodyStart = headerEnd + HEADER_SEPARATOR.length
    const bodyEnd = bodyStart + contentLength
    if (current.length < bodyEnd) {
      return current
    }
    const bodyText = current.subarray(bodyStart, bodyEnd).toString('utf8')
    current = current.subarray(bodyEnd)
    onMessage(bodyText)
  }
}

export function spawnTsServerChild(
  worktreePath: string,
  hintFilePath?: string
): ChildProcessWithoutNullStreams {
  const tsServerScript = resolveTsServerScript(worktreePath, hintFilePath)
  if (!tsServerScript) {
    throw new Error('TypeScript language server (tsserver.js) could not be located')
  }
  return spawn(process.execPath, [tsServerScript, '--disableAutomaticTypingAcquisition'], {
    cwd: worktreePath,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true
  })
}

function findTsServerWalkingUp(startDir: string): string | null {
  let currentDir = path.resolve(startDir)
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = path.join(currentDir, 'node_modules', 'typescript', 'lib', 'tsserver.js')
    if (existsSync(candidate)) {
      return candidate
    }
    const parentDir = path.dirname(currentDir)
    if (parentDir === currentDir) {
      break
    }
    currentDir = parentDir
  }
  return null
}

export function resolveTsServerScript(worktreePath: string, hintFilePath?: string): string | null {
  // 1. Walk up from the active file's directory first (handles monorepos like apps/web/node_modules/typescript).
  if (hintFilePath) {
    const fromFile = findTsServerWalkingUp(path.dirname(hintFilePath))
    if (fromFile) {
      return fromFile
    }
  }

  // 2. Walk up from the worktree root.
  const fromRoot = findTsServerWalkingUp(worktreePath)
  if (fromRoot) {
    return fromRoot
  }

  // 3. Scan immediate child folders of worktree root (e.g. frontend/, web/, mobile/).
  try {
    for (const entry of readdirSync(path.resolve(worktreePath), { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules') {
        continue
      }
      const candidate = path.join(
        worktreePath,
        entry.name,
        'node_modules',
        'typescript',
        'lib',
        'tsserver.js'
      )
      if (existsSync(candidate)) {
        return candidate
      }
    }
  } catch {
    // Ignore unreadable directories.
  }

  // 4. Fallback to bundled typescript-api (available in dev) or global npm typescript.
  try {
    const req = createRequire(import.meta.url)
    return req.resolve('typescript-api/lib/tsserver.js')
  } catch {
    // Fall through to global npm lookup.
  }

  const appData = process.env.APPDATA
  if (appData) {
    const globalCandidate = path.join(
      appData,
      'npm',
      'node_modules',
      'typescript',
      'lib',
      'tsserver.js'
    )
    if (existsSync(globalCandidate)) {
      return globalCandidate
    }
  }

  return null
}
