import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { EslintDiagnosticsManager } from './eslint-local-diagnostics'
import { normalizeEslintMessages, resolveEslintProject } from './eslint-project-resolver'

const tempDirs: string[] = []
const managers: EslintDiagnosticsManager[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function writeFile(targetPath: string, content: string): void {
  mkdirSync(path.dirname(targetPath), { recursive: true })
  writeFileSync(targetPath, content, 'utf8')
}

afterEach(() => {
  for (const manager of managers.splice(0)) {
    manager.disposeAll()
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  }
})

describe('resolveEslintProject', () => {
  it('resolves nearest sub-app flat config and local eslint in a pnpm-style monorepo', () => {
    const root = makeTempDir('orca-eslint-mono-')
    writeFile(path.join(root, 'eslint.config.mjs'), 'export default []\n')
    writeFile(path.join(root, 'node_modules', 'eslint', 'package.json'), '{"name":"eslint"}')

    const webDir = path.join(root, 'apps', 'web')
    writeFile(path.join(webDir, 'eslint.config.js'), 'module.exports = []\n')
    writeFile(path.join(webDir, 'node_modules', 'eslint', 'package.json'), '{"name":"eslint"}')

    const deepFile = path.join(
      webDir,
      'src',
      'a',
      'b',
      'c',
      'd',
      'e',
      'f',
      'g',
      'h',
      'i',
      'Component.tsx'
    )
    writeFile(deepFile, 'export const x = 1\n')

    const resolved = resolveEslintProject(root, deepFile)
    expect(resolved).toEqual({
      configDir: webDir,
      configPath: path.join(webDir, 'eslint.config.js'),
      configType: 'flat',
      eslintPkgDir: path.join(webDir, 'node_modules', 'eslint')
    })

    // Sub-app without its own node_modules/eslint falls back to monorepo root node_modules/eslint.
    const mobileDir = path.join(root, 'apps', 'mobile')
    writeFile(path.join(mobileDir, 'eslint.config.ts'), 'export default []\n')
    const mobileFile = path.join(mobileDir, 'src', 'App.tsx')
    writeFile(mobileFile, 'export const y = 2\n')

    expect(resolveEslintProject(root, mobileFile)).toEqual({
      configDir: mobileDir,
      configPath: path.join(mobileDir, 'eslint.config.ts'),
      configType: 'flat',
      eslintPkgDir: path.join(root, 'node_modules', 'eslint')
    })
  })

  it('returns null gracefully when eslint or config is missing', () => {
    const rootNoConfig = makeTempDir('orca-eslint-noconf-')
    writeFile(
      path.join(rootNoConfig, 'node_modules', 'eslint', 'package.json'),
      '{"name":"eslint"}'
    )
    const fileA = path.join(rootNoConfig, 'src', 'index.ts')
    writeFile(fileA, 'const a = 1\n')
    expect(resolveEslintProject(rootNoConfig, fileA)).toBeNull()

    const rootNoPkg = makeTempDir('orca-eslint-nopkg-')
    writeFile(path.join(rootNoPkg, 'eslint.config.js'), 'module.exports = []\n')
    const fileB = path.join(rootNoPkg, 'src', 'index.ts')
    writeFile(fileB, 'const b = 1\n')
    expect(resolveEslintProject(rootNoPkg, fileB)).toBeNull()
  })
})

describe('normalizeEslintMessages', () => {
  it('preserves multi-line endColumn and filters ignored-file warnings', () => {
    const diagnostics = normalizeEslintMessages([
      {
        line: 1,
        column: 1,
        severity: 1,
        ruleId: null,
        message: 'File ignored because of a matching ignore pattern.'
      },
      {
        line: 10,
        column: 25,
        endLine: 12,
        endColumn: 4,
        severity: 2,
        ruleId: '@typescript-eslint/no-restricted-imports',
        message: 'Restricted import'
      },
      {
        line: 3,
        column: 7,
        severity: 1,
        ruleId: 'no-console',
        message: 'Unexpected console statement.'
      }
    ])

    expect(diagnostics).toEqual([
      {
        startLine: 10,
        startColumn: 25,
        endLine: 12,
        endColumn: 4,
        message: 'Restricted import',
        severity: 'error',
        code: '@typescript-eslint/no-restricted-imports',
        source: 'eslint'
      },
      {
        startLine: 3,
        startColumn: 7,
        endLine: 3,
        endColumn: 8,
        message: 'Unexpected console statement.',
        severity: 'warning',
        code: 'no-console',
        source: 'eslint'
      }
    ])
  })
})

describe('EslintDiagnosticsManager persistent worker', () => {
  it('runs local eslint in configDir, ignores ignored paths, survives stdout noise, and reloads on config change', async () => {
    const root = makeTempDir('orca-eslint-worker-')
    const appDir = path.join(root, 'apps', 'web')
    const configPath = path.join(appDir, 'eslint.config.js')
    writeFile(configPath, 'module.exports = { ruleName: "no-restricted-syntax" }\n')

    // Minimal realistic local eslint package exposing loadESLint + FlatESLint API.
    const eslintDir = path.join(root, 'node_modules', 'eslint')
    writeFile(
      path.join(eslintDir, 'package.json'),
      JSON.stringify({ name: 'eslint', version: '9.0.0', main: 'index.js' })
    )
    writeFile(
      path.join(eslintDir, 'index.js'),
      `
const fs = require('node:fs');
const path = require('node:path');

class FakeFlatESLint {
  constructor(opts) {
    this.cwd = opts.cwd;
    // Simulate noisy plugin logging to stdout; must not corrupt worker framing.
    console.log('noisy plugin banner from', this.cwd);
    const cfgPath = path.join(this.cwd, 'eslint.config.js');
    delete require.cache[require.resolve(cfgPath)];
    this.cfg = require(cfgPath);
  }
  async isPathIgnored(filePath) {
    return filePath.endsWith('.ignored.ts');
  }
  async lintText(content) {
    const messages = [];
    const lines = content.split(/\\r?\\n/);
    lines.forEach((line, idx) => {
      const col = line.indexOf('FORBIDDEN');
      if (col !== -1) {
        messages.push({
          line: idx + 1,
          column: col + 1,
          endLine: idx + 1,
          endColumn: col + 10,
          severity: 2,
          ruleId: this.cfg.ruleName,
          message: 'Forbidden token in ' + path.basename(this.cwd)
        });
      }
    });
    return [{ messages }];
  }
}

exports.loadESLint = async ({ useFlatConfig } = {}) => {
  if (!useFlatConfig) {
    throw new Error('Expected flat config');
  }
  return FakeFlatESLint;
};
`
    )

    const filePath = path.join(appDir, 'src', 'index.ts')
    writeFile(filePath, 'const x = FORBIDDEN\n')

    const manager = new EslintDiagnosticsManager()
    managers.push(manager)

    const first = await manager.getDiagnostics({
      worktreePath: root,
      filePath,
      content: 'const x = FORBIDDEN\n'
    })
    expect(first.diagnostics).toEqual([
      {
        startLine: 1,
        startColumn: 11,
        endLine: 1,
        endColumn: 20,
        message: 'Forbidden token in web',
        severity: 'error',
        code: 'no-restricted-syntax',
        source: 'eslint'
      }
    ])

    // Ignored files return empty diagnostics.
    const ignored = await manager.getDiagnostics({
      worktreePath: root,
      filePath: path.join(appDir, 'src', 'skip.ignored.ts'),
      content: 'const x = FORBIDDEN\n'
    })
    expect(ignored.diagnostics).toEqual([])

    // Updating eslint.config.js mtime reloads the ESLint instance inside the warm worker.
    writeFile(configPath, 'module.exports = { ruleName: "custom/reloaded-rule" }\n')
    const future = new Date(Date.now() + 5_000)
    utimesSync(configPath, future, future)

    const reloaded = await manager.getDiagnostics({
      worktreePath: root,
      filePath,
      content: 'const x = FORBIDDEN\n'
    })
    expect(reloaded.diagnostics[0]?.code).toBe('custom/reloaded-rule')

    // Rapid edits for the same file supersede stale in-flight requests cleanly.
    const [staleResult, latestResult] = await Promise.all([
      manager.getDiagnostics({
        worktreePath: root,
        filePath,
        content: 'const oldVal = FORBIDDEN\n'
      }),
      manager.getDiagnostics({
        worktreePath: root,
        filePath,
        content: 'const cleanVal = 123\n'
      })
    ])
    expect(staleResult.diagnostics).toEqual([])
    expect(latestResult.diagnostics).toEqual([])
  })
})
