import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { TsNavDiagnostic } from '../shared/ts-navigation-types'

export type EslintConfigType = 'flat' | 'legacy'

export type ResolvedEslintProject = {
  configDir: string
  configPath: string
  configType: EslintConfigType
  eslintPkgDir: string
}

export type RawEslintMessage = {
  line?: number
  column?: number
  endLine?: number
  endColumn?: number
  message?: string
  severity?: number
  ruleId?: string | null
  fatal?: boolean
}

const FLAT_CONFIG_FILENAMES = [
  'eslint.config.js',
  'eslint.config.mjs',
  'eslint.config.cjs',
  'eslint.config.ts',
  'eslint.config.mts',
  'eslint.config.cts'
] as const

const LEGACY_CONFIG_FILENAMES = [
  '.eslintrc.js',
  '.eslintrc.cjs',
  '.eslintrc.yaml',
  '.eslintrc.yml',
  '.eslintrc.json',
  '.eslintrc'
] as const

const MAX_FALLBACK_DEPTH = 25

function normalizePathForCompare(targetPath: string): string {
  const resolved = path.resolve(targetPath)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function isPathInsideOrEqual(candidatePath: string, rootPath: string): boolean {
  const candidate = normalizePathForCompare(candidatePath)
  const root = normalizePathForCompare(rootPath)
  if (candidate === root) {
    return true
  }
  const sep = root.endsWith(path.sep) ? '' : path.sep
  return candidate.startsWith(`${root}${sep}`)
}

function hasPackageJsonEslintConfig(pkgJsonPath: string): boolean {
  if (!existsSync(pkgJsonPath)) {
    return false
  }
  try {
    const parsed = JSON.parse(readFileSync(pkgJsonPath, 'utf8')) as {
      eslintConfig?: unknown
    }
    return Boolean(
      parsed && typeof parsed.eslintConfig === 'object' && parsed.eslintConfig !== null
    )
  } catch {
    return false
  }
}

function findConfigInDirectory(
  dir: string
): { configPath: string; configType: EslintConfigType } | null {
  for (const filename of FLAT_CONFIG_FILENAMES) {
    const candidate = path.join(dir, filename)
    if (existsSync(candidate)) {
      return { configPath: candidate, configType: 'flat' }
    }
  }
  for (const filename of LEGACY_CONFIG_FILENAMES) {
    const candidate = path.join(dir, filename)
    if (existsSync(candidate)) {
      return { configPath: candidate, configType: 'legacy' }
    }
  }
  const pkgJsonPath = path.join(dir, 'package.json')
  if (hasPackageJsonEslintConfig(pkgJsonPath)) {
    return { configPath: pkgJsonPath, configType: 'legacy' }
  }
  return null
}

function findNearestConfig(
  startDir: string,
  worktreeRoot: string
): { configDir: string; configPath: string; configType: EslintConfigType } | null {
  const stopAtWorktree = isPathInsideOrEqual(startDir, worktreeRoot)
  const comparableRoot = normalizePathForCompare(worktreeRoot)
  let currentDir = path.resolve(startDir)

  for (let depth = 0; depth < MAX_FALLBACK_DEPTH; depth += 1) {
    const found = findConfigInDirectory(currentDir)
    if (found) {
      return { configDir: currentDir, ...found }
    }
    if (stopAtWorktree && normalizePathForCompare(currentDir) === comparableRoot) {
      break
    }
    const parentDir = path.dirname(currentDir)
    if (parentDir === currentDir) {
      break
    }
    currentDir = parentDir
  }
  return null
}

function findEslintPackageWalkingUp(startDir: string): string | null {
  let currentDir = path.resolve(startDir)
  for (let depth = 0; depth < MAX_FALLBACK_DEPTH; depth += 1) {
    const pkgDir = path.join(currentDir, 'node_modules', 'eslint')
    if (existsSync(path.join(pkgDir, 'package.json'))) {
      return pkgDir
    }
    const parentDir = path.dirname(currentDir)
    if (parentDir === currentDir) {
      break
    }
    currentDir = parentDir
  }
  return null
}

export function resolveEslintProject(
  worktreePath: string,
  filePath: string
): ResolvedEslintProject | null {
  if (!worktreePath || !filePath) {
    return null
  }
  const resolvedWorktree = path.resolve(worktreePath)
  const fileDir = path.dirname(path.resolve(filePath))

  const config = findNearestConfig(fileDir, resolvedWorktree)
  if (!config) {
    return null
  }

  const eslintPkgDir =
    findEslintPackageWalkingUp(fileDir) ??
    findEslintPackageWalkingUp(config.configDir) ??
    findEslintPackageWalkingUp(resolvedWorktree)

  if (!eslintPkgDir) {
    return null
  }

  return {
    configDir: config.configDir,
    configPath: config.configPath,
    configType: config.configType,
    eslintPkgDir
  }
}

export function normalizeEslintMessage(msg: RawEslintMessage): TsNavDiagnostic | null {
  if (!msg.message) {
    return null
  }
  // Ignore ESLint's synthetic warning emitted when a file matches an ignore pattern.
  if (msg.ruleId == null && !msg.fatal && msg.message.startsWith('File ignored')) {
    return null
  }

  const startLine = Math.max(1, msg.line ?? 1)
  const startColumn = Math.max(1, msg.column ?? 1)
  const endLine = Math.max(startLine, msg.endLine ?? startLine)
  const endColumn =
    endLine === startLine
      ? Math.max(startColumn + 1, msg.endColumn ?? startColumn + 1)
      : Math.max(1, msg.endColumn ?? 1)

  return {
    startLine,
    startColumn,
    endLine,
    endColumn,
    message: msg.message,
    severity: msg.severity === 2 || msg.fatal ? 'error' : 'warning',
    code: msg.ruleId ?? undefined,
    source: 'eslint'
  }
}

export function normalizeEslintMessages(messages: RawEslintMessage[]): TsNavDiagnostic[] {
  const diagnostics: TsNavDiagnostic[] = []
  for (const msg of messages) {
    const normalized = normalizeEslintMessage(msg)
    if (normalized) {
      diagnostics.push(normalized)
    }
  }
  return diagnostics
}
