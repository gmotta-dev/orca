import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { TsNavigationManager } from './ts-navigation-manager'
import type { TsServerProcess } from './ts-server-process'
import { readVscodeTypescriptTsdk, resolveTsServerScript } from './ts-workspace-resolver'

const tempDirs: string[] = []
const managers: TsNavigationManager[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function writeFile(targetPath: string, content = ''): void {
  mkdirSync(path.dirname(targetPath), { recursive: true })
  writeFileSync(targetPath, content, 'utf8')
}

function createFakeTsServer(baseDir: string): string {
  const tsServerPath = path.join(baseDir, 'node_modules', 'typescript', 'lib', 'tsserver.js')
  writeFile(tsServerPath, '// fake tsserver\n')
  return tsServerPath
}

function createStubServerProcess() {
  const synced: string[] = []
  const closed: string[] = []
  let disposed = false
  let lastUsedAt = 1

  const process = {
    getLastUsedAt: () => lastUsedAt,
    syncFile: (filePath: string) => {
      lastUsedAt += 1
      synced.push(filePath)
    },
    closeFile: (filePath: string) => {
      closed.push(filePath)
    },
    dispose: () => {
      disposed = true
    }
  } as unknown as TsServerProcess

  return { process, synced, closed, isDisposed: () => disposed }
}

afterEach(() => {
  for (const manager of managers.splice(0)) {
    manager.disposeAll()
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  }
})

describe('resolveTsServerScript', () => {
  it('resolves package-local tsserver for deeply nested (>8 levels) monorepo files', () => {
    const root = makeTempDir('orca-ts-deep-')
    const rootTs = createFakeTsServer(root)
    const webDir = path.join(root, 'apps', 'web')
    const webTs = createFakeTsServer(webDir)

    const deepFile = path.join(
      webDir,
      'src',
      'app',
      'dashboard',
      'org',
      'settings',
      'ai',
      'models',
      'components',
      'selectors',
      'SelectModel.tsx'
    )
    writeFile(deepFile, 'export const x = 1\n')

    expect(resolveTsServerScript(root, deepFile)).toBe(webTs)

    const rootScript = path.join(root, 'scripts', 'check.ts')
    writeFile(rootScript, 'export const y = 2\n')
    expect(resolveTsServerScript(root, rootScript)).toBe(rootTs)
  })

  it('prefers depth-2 worktree subprojects over unrelated ancestor node_modules', () => {
    const outer = makeTempDir('orca-ts-outer-')
    createFakeTsServer(outer)

    const worktree = path.join(outer, 'workspace-repo')
    const webDir = path.join(worktree, 'apps', 'web')
    const webTs = createFakeTsServer(webDir)
    const rootFile = path.join(worktree, 'eslint.config.ts')
    writeFile(rootFile, 'export default []\n')

    expect(resolveTsServerScript(worktree, rootFile)).toBe(webTs)
  })

  it('resolves hoisted ancestor typescript when a monorepo subpackage is opened as a folder workspace', () => {
    const monorepo = makeTempDir('orca-ts-hoisted-')
    const hoistedTs = createFakeTsServer(monorepo)
    const subpkg = path.join(monorepo, 'packages', 'ui')
    const file = path.join(subpkg, 'src', 'Button.tsx')
    writeFile(file, 'export const Button = () => null\n')

    expect(resolveTsServerScript(subpkg, file)).toBe(hoistedTs)
  })

  it('respects .vscode/settings.json typescript.tsdk with JSONC comments while preserving package-local precedence', () => {
    const root = makeTempDir('orca-ts-tsdk-')
    const yarnSdkTs = path.join(root, '.yarn', 'sdks', 'typescript', 'lib', 'tsserver.js')
    writeFile(yarnSdkTs, '// yarn pnp tsserver\n')
    writeFile(
      path.join(root, '.vscode', 'settings.json'),
      `{
        // Use Yarn PnP SDK
        "typescript.tsdk": ".yarn/sdks/typescript/lib", /* trailing comma */
      }\n`
    )

    expect(readVscodeTypescriptTsdk(root)).toBe(
      path.join(root, '.yarn', 'sdks', 'typescript', 'lib')
    )

    const rootFile = path.join(root, 'src', 'index.ts')
    writeFile(rootFile, 'export const a = 1\n')
    expect(resolveTsServerScript(root, rootFile)).toBe(yarnSdkTs)

    // Subpackage with its own node_modules/typescript still uses its local version.
    const webDir = path.join(root, 'apps', 'web')
    const webTs = createFakeTsServer(webDir)
    const webFile = path.join(webDir, 'src', 'App.tsx')
    writeFile(webFile, 'export const App = () => null\n')
    expect(resolveTsServerScript(root, webFile)).toBe(webTs)
  })
})

describe('TsNavigationManager', () => {
  it('routes packages with different TypeScript versions to separate servers and shares one server for symlinked pnpm installs', () => {
    const root = makeTempDir('orca-ts-mgr-')
    const legacyDir = path.join(root, 'apps', 'legacy')
    const webDir = path.join(root, 'apps', 'web')
    const uiDir = path.join(root, 'packages', 'ui')

    const legacyTs = createFakeTsServer(legacyDir)
    const storeTs6Dir = path.join(
      root,
      'node_modules',
      '.pnpm',
      'typescript@6.0.3',
      'node_modules',
      'typescript'
    )
    writeFile(path.join(storeTs6Dir, 'lib', 'tsserver.js'), '// ts 6.0.3\n')

    mkdirSync(path.join(webDir, 'node_modules'), { recursive: true })
    mkdirSync(path.join(uiDir, 'node_modules'), { recursive: true })
    const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
    symlinkSync(storeTs6Dir, path.join(webDir, 'node_modules', 'typescript'), symlinkType)
    symlinkSync(storeTs6Dir, path.join(uiDir, 'node_modules', 'typescript'), symlinkType)

    const legacyFile = path.join(legacyDir, 'src', 'index.ts')
    const webFile = path.join(webDir, 'src', 'App.tsx')
    const uiFile = path.join(uiDir, 'src', 'Select.tsx')
    writeFile(legacyFile, 'export const a = 1\n')
    writeFile(webFile, 'export const b = 2\n')
    writeFile(uiFile, 'export const c = 3\n')

    const spawned: { script: string; stub: ReturnType<typeof createStubServerProcess> }[] = []
    const manager = new TsNavigationManager((_worktreePath, script) => {
      const stub = createStubServerProcess()
      spawned.push({ script, stub })
      return stub.process
    })
    managers.push(manager)

    // Opening legacy TS 5.x file first must NOT pin apps/web (TS 6.0.3) to the legacy server.
    manager.syncFile({ worktreePath: root, filePath: legacyFile, content: 'export const a = 1\n' })
    manager.syncFile({ worktreePath: root, filePath: webFile, content: 'export const b = 2\n' })
    manager.syncFile({ worktreePath: root, filePath: uiFile, content: 'export const c = 3\n' })

    expect(spawned).toHaveLength(2)
    expect(spawned[0].script).toBe(legacyTs)
    expect(spawned[0].stub.synced).toEqual([legacyFile])
    expect(spawned[1].stub.synced).toEqual([webFile, uiFile])

    manager.closeFile({ worktreePath: root, filePath: webFile })
    expect(spawned[1].stub.closed).toContain(webFile)
  })
})
