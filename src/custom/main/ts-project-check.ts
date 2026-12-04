import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import type {
  TsProjectCheckError,
  TsProjectCheckParams,
  TsProjectCheckResult
} from '../shared/ts-navigation-types'

const CHECK_TIMEOUT_MS = 60_000
const MAX_ERRORS = 500
const MAX_SUBPROJECT_CONFIGS = 8
const IGNORED_DIRS = new Set([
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

const activeChecksByRoot = new Map<string, ChildProcessWithoutNullStreams[]>()

const TSC_PAREN_RE = /^(.+)\((\d+),(\d+)\):\s+(error|warning)\s+(TS\d+):\s+(.+)$/
const TSC_COLON_RE = /^(.+):(\d+):(\d+)\s+-\s+(error|warning)\s+(TS\d+):\s+(.+)$/

function resolveTscBin(startDir: string): string | null {
  let currentDir = path.resolve(startDir)
  for (let depth = 0; depth < 6; depth += 1) {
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

function findTsConfigPaths(root: string): string[] {
  const rootConfig = path.join(root, 'tsconfig.json')
  if (existsSync(rootConfig)) {
    return [rootConfig]
  }

  // Monorepo / subfolder layout: scan up to 2 directory levels deep for tsconfig.json files.
  const found: string[] = []
  const queue: { dir: string; depth: number }[] = [{ dir: root, depth: 0 }]

  while (queue.length > 0 && found.length < MAX_SUBPROJECT_CONFIGS) {
    const current = queue.shift()
    if (!current || current.depth >= 2) {
      continue
    }
    let entries
    try {
      entries = readdirSync(current.dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.')) {
        continue
      }
      const subDir = path.join(current.dir, entry.name)
      const candidate = path.join(subDir, 'tsconfig.json')
      if (existsSync(candidate)) {
        found.push(candidate)
        if (found.length >= MAX_SUBPROJECT_CONFIGS) {
          break
        }
      } else if (current.depth + 1 < 2) {
        queue.push({ dir: subDir, depth: current.depth + 1 })
      }
    }
  }

  return found
}

function parseTscOutput(output: string, baseDir: string): TsProjectCheckError[] {
  const errors: TsProjectCheckError[] = []
  const lines = output.split(/\r?\n/)

  for (const rawLine of lines) {
    const line = rawLine.trimEnd()
    if (!line) {
      continue
    }
    const match = TSC_PAREN_RE.exec(line) ?? TSC_COLON_RE.exec(line)
    if (!match) {
      continue
    }
    const [, rawFile, lineNum, colNum, severity, code, message] = match
    const resolvedFile = path.isAbsolute(rawFile)
      ? path.normalize(rawFile)
      : path.resolve(baseDir, rawFile)

    errors.push({
      filePath: resolvedFile,
      line: Math.max(1, Number.parseInt(lineNum, 10) || 1),
      column: Math.max(1, Number.parseInt(colNum, 10) || 1),
      code,
      message: message.trim(),
      severity: severity === 'warning' ? 'warning' : 'error'
    })
  }

  return errors
}

function runSingleTsConfigCheck(
  tsconfigPath: string,
  registerChild: (child: ChildProcessWithoutNullStreams) => void
): Promise<TsProjectCheckError[]> {
  const projectDir = path.dirname(tsconfigPath)
  const tscBin = resolveTscBin(projectDir)
  if (!tscBin) {
    return Promise.resolve([])
  }

  return new Promise<TsProjectCheckError[]>((resolve) => {
    const child = spawn(
      process.execPath,
      [tscBin, '--noEmit', '--pretty', 'false', '-p', tsconfigPath],
      {
        cwd: projectDir,
        env: {
          ...process.env,
          ELECTRON_RUN_AS_NODE: '1'
        },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      }
    )

    registerChild(child)
    let combinedOutput = ''
    let settled = false

    const finish = (errors: TsProjectCheckError[]): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      resolve(errors)
    }

    const timer = setTimeout(() => {
      try {
        child.kill()
      } catch {
        // Ignore kill error.
      }
      finish([])
    }, CHECK_TIMEOUT_MS)

    child.stdout.on('data', (chunk: Buffer) => {
      combinedOutput += chunk.toString('utf8')
    })
    child.stderr.on('data', (chunk: Buffer) => {
      combinedOutput += chunk.toString('utf8')
    })

    child.on('error', () => finish([]))
    child.on('close', () => finish(parseTscOutput(combinedOutput, projectDir)))
  })
}

export async function runTsProjectCheck(
  params: TsProjectCheckParams
): Promise<TsProjectCheckResult> {
  const startedAt = Date.now()
  if (!params.worktreePath) {
    return { errors: [], truncated: false, durationMs: 0, message: 'No workspace selected.' }
  }

  const root = path.resolve(params.worktreePath)
  const tsconfigs = findTsConfigPaths(root)
  if (tsconfigs.length === 0) {
    return {
      errors: [],
      truncated: false,
      durationMs: Date.now() - startedAt,
      message: 'No tsconfig.json found in workspace.'
    }
  }

  const key = process.platform === 'win32' ? root.toLowerCase() : root
  const existing = activeChecksByRoot.get(key)
  if (existing) {
    for (const proc of existing) {
      try {
        proc.kill()
      } catch {
        // Ignore already-exited check.
      }
    }
    activeChecksByRoot.delete(key)
  }

  const running: ChildProcessWithoutNullStreams[] = []
  activeChecksByRoot.set(key, running)

  const perProjectErrors = await Promise.all(
    tsconfigs.map((cfg) => runSingleTsConfigCheck(cfg, (child) => running.push(child)))
  )

  if (activeChecksByRoot.get(key) === running) {
    activeChecksByRoot.delete(key)
  }

  const allErrors = perProjectErrors.flat()
  const truncated = allErrors.length > MAX_ERRORS
  return {
    errors: truncated ? allErrors.slice(0, MAX_ERRORS) : allErrors,
    truncated,
    durationMs: Date.now() - startedAt
  }
}
