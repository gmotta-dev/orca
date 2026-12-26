import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const MAX_WALK_DEPTH = 50
const MAX_SUBPROJECT_SCAN_DEPTH = 2
const IGNORED_SUBPROJECT_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.expo',
  '.turbo',
  '.cache',
  'coverage'
])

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

export function resolveCanonicalTsServerPath(scriptPath: string): string {
  try {
    return realpathSync(scriptPath)
  } catch {
    return path.resolve(scriptPath)
  }
}

function stripJsoncCommentsAndTrailingCommas(raw: string): string {
  let stripped = ''
  let inString = false
  let escaped = false
  let i = 0
  while (i < raw.length) {
    const ch = raw[i]
    const next = raw[i + 1]
    if (inString) {
      stripped += ch
      if (escaped) {
        escaped = false
      } else if (ch === '\\') {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
      i += 1
      continue
    }
    if (ch === '"') {
      inString = true
      stripped += ch
      i += 1
      continue
    }
    if (ch === '/' && next === '/') {
      i += 2
      while (i < raw.length && raw[i] !== '\n') {
        i += 1
      }
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) {
        i += 1
      }
      i += 2
      continue
    }
    stripped += ch
    i += 1
  }
  return stripped.replace(/,\s*([}\]])/g, '$1')
}

export function readVscodeTypescriptTsdk(dir: string): string | null {
  const settingsPath = path.join(dir, '.vscode', 'settings.json')
  if (!existsSync(settingsPath)) {
    return null
  }
  try {
    const raw = readFileSync(settingsPath, 'utf8')
    const parsed = JSON.parse(stripJsoncCommentsAndTrailingCommas(raw)) as Record<string, unknown>
    const tsdk = parsed['typescript.tsdk']
    if (typeof tsdk !== 'string' || !tsdk.trim()) {
      return null
    }
    return path.isAbsolute(tsdk) ? path.normalize(tsdk) : path.resolve(dir, tsdk.trim())
  } catch {
    return null
  }
}

function resolveTsServerFromTsdk(tsdkPath: string): string | null {
  if (path.basename(tsdkPath).toLowerCase() === 'tsserver.js' && existsSync(tsdkPath)) {
    return tsdkPath
  }
  const direct = path.join(tsdkPath, 'tsserver.js')
  if (existsSync(direct)) {
    return direct
  }
  const nested = path.join(tsdkPath, 'lib', 'tsserver.js')
  if (existsSync(nested)) {
    return nested
  }
  return null
}

function resolveTscFromTsdk(tsdkPath: string): string | null {
  for (const candidate of [
    path.join(tsdkPath, 'tsc.js'),
    path.join(tsdkPath, '..', 'bin', 'tsc'),
    path.join(tsdkPath, 'bin', 'tsc'),
    path.join(tsdkPath, 'lib', 'tsc.js')
  ]) {
    if (existsSync(candidate)) {
      return candidate
    }
  }
  return null
}

function findTsServerInDir(dir: string): string | null {
  const tsdkPath = readVscodeTypescriptTsdk(dir)
  if (tsdkPath) {
    const fromTsdk = resolveTsServerFromTsdk(tsdkPath)
    if (fromTsdk) {
      return fromTsdk
    }
  }
  const candidate = path.join(dir, 'node_modules', 'typescript', 'lib', 'tsserver.js')
  return existsSync(candidate) ? candidate : null
}

function findTsServerWalkingUp(startDir: string, stopAtDir?: string): string | null {
  let currentDir = path.resolve(startDir)
  const comparableStop = stopAtDir ? normalizePathForCompare(stopAtDir) : null
  for (let depth = 0; depth < MAX_WALK_DEPTH; depth += 1) {
    const found = findTsServerInDir(currentDir)
    if (found) {
      return found
    }
    if (comparableStop && normalizePathForCompare(currentDir) === comparableStop) {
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

function findTsServerInSubprojects(worktreeRoot: string): string | null {
  const queue: { dir: string; depth: number }[] = [{ dir: worktreeRoot, depth: 0 }]
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current || current.depth >= MAX_SUBPROJECT_SCAN_DEPTH) {
      continue
    }
    let entries
    try {
      entries = readdirSync(current.dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (
        !entry.isDirectory() ||
        entry.name.startsWith('.') ||
        IGNORED_SUBPROJECT_DIRS.has(entry.name)
      ) {
        continue
      }
      const subDir = path.join(current.dir, entry.name)
      const found = findTsServerInDir(subDir)
      if (found) {
        return found
      }
      if (current.depth + 1 < MAX_SUBPROJECT_SCAN_DEPTH) {
        queue.push({ dir: subDir, depth: current.depth + 1 })
      }
    }
  }
  return null
}

export function resolveTsServerScript(worktreePath: string, hintFilePath?: string): string | null {
  const resolvedWorktree = path.resolve(worktreePath)
  const fileDir = hintFilePath ? path.dirname(path.resolve(hintFilePath)) : null
  const fileInsideWorktree = fileDir ? isPathInsideOrEqual(fileDir, resolvedWorktree) : false

  // 1. Walk up from the active file's directory within the worktree (handles deep paths & monorepo packages like apps/web/node_modules/typescript).
  if (fileDir) {
    const fromFile = findTsServerWalkingUp(
      fileDir,
      fileInsideWorktree ? resolvedWorktree : undefined
    )
    if (fromFile) {
      return fromFile
    }
  }

  // 2. Check worktree root when not already covered by step 1.
  if (!fileInsideWorktree) {
    const fromRoot = findTsServerInDir(resolvedWorktree)
    if (fromRoot) {
      return fromRoot
    }
  }

  // 3. Scan subprojects inside the worktree up to depth 2 (e.g. frontend/, apps/web/, packages/ui/).
  const fromSubproject = findTsServerInSubprojects(resolvedWorktree)
  if (fromSubproject) {
    return fromSubproject
  }

  // 4. Walk up above the worktree root (handles opening a monorepo subpackage as a folder workspace with hoisted node_modules/typescript).
  const parentOfWorktree = path.dirname(resolvedWorktree)
  if (parentOfWorktree !== resolvedWorktree) {
    const fromAncestor = findTsServerWalkingUp(parentOfWorktree)
    if (fromAncestor) {
      return fromAncestor
    }
  }

  // 5. Fallback to bundled typescript-api (available in dev) or global npm typescript.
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

export function resolveTscBin(startDir: string): string | null {
  let currentDir = path.resolve(startDir)
  for (let depth = 0; depth < MAX_WALK_DEPTH; depth += 1) {
    const tsdkPath = readVscodeTypescriptTsdk(currentDir)
    if (tsdkPath) {
      const fromTsdk = resolveTscFromTsdk(tsdkPath)
      if (fromTsdk) {
        return fromTsdk
      }
    }
    const candidate = path.join(currentDir, 'node_modules', 'typescript', 'bin', 'tsc')
    if (existsSync(candidate)) {
      return candidate
    }
    const parentDir = path.dirname(currentDir)
    if (parentDir === currentDir) {
      break
    }
    currentDir = parentDir
  }

  try {
    const req = createRequire(import.meta.url)
    return req.resolve('typescript-api/bin/tsc')
  } catch {
    return null
  }
}
