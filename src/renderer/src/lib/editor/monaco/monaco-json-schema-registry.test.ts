import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Monaco from 'monaco-editor'
import type { FsChangedPayload } from '../../../../../shared/file-watch/filesystem-change-event'
import { createMonacoJsonSchemaRegistry } from './monaco-json-schema-registry'
import { resolveLocalJsonSchemaTarget } from './monaco-json-schema-utils'

describe('createMonacoJsonSchemaRegistry', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('enables enableSchemaRequest on attach, registers local schemas with transitive $refs, and evicts on unregister', async () => {
    const applied: Monaco.json.DiagnosticsOptions[] = []
    const registry = createMonacoJsonSchemaRegistry()
    registry.attachHost({
      setDiagnosticsOptions: (options) => {
        applied.push(options)
      }
    })

    expect(applied).toHaveLength(1)
    expect(applied[0].enableSchemaRequest).toBe(true)
    expect(applied[0].schemas).toEqual([])

    const target = resolveLocalJsonSchemaTarget(
      '../../kit.docs.schema.json',
      '/repo/docs/guide/page.json',
      'vscode-remote://owner1/repo/docs/guide/page.json'
    )!

    const files: Record<string, string> = {
      '/repo/kit.docs.schema.json': JSON.stringify({
        type: 'object',
        properties: { meta: { $ref: './meta.schema.json' } }
      }),
      '/repo/meta.schema.json': JSON.stringify({
        type: 'object',
        properties: { title: { type: 'string' } }
      })
    }

    await registry.register('tab-1', {
      modelUri: 'vscode-remote://owner1/repo/docs/guide/page.json',
      filePath: '/repo/docs/guide/page.json',
      target,
      connectionId: null,
      readSchemaText: async (diskPath) => files[diskPath] ?? null
    })

    expect(applied).toHaveLength(2)
    expect(applied[1].enableSchemaRequest).toBe(true)
    expect(applied[1].schemas).toEqual([
      {
        uri: 'vscode-remote://owner1/repo/kit.docs.schema.json',
        fileMatch: ['vscode-remote://owner1/repo/docs/guide/page.json'],
        schema: {
          type: 'object',
          properties: { meta: { $ref: './meta.schema.json' } }
        }
      },
      {
        uri: 'vscode-remote://owner1/repo/meta.schema.json',
        schema: {
          type: 'object',
          properties: { title: { type: 'string' } }
        }
      }
    ])

    registry.unregister('tab-1')
    expect(applied).toHaveLength(3)
    expect(applied[2].schemas).toEqual([])
  })

  it('reloads schemas on fs:changed and evicts stale schema when deleted or broken', async () => {
    const applied: Monaco.json.DiagnosticsOptions[] = []
    let fsListener: ((payload: FsChangedPayload) => void) | null = null
    const registry = createMonacoJsonSchemaRegistry()
    registry.attachHost({
      setDiagnosticsOptions: (options) => {
        applied.push(options)
      },
      onFsChanged: (listener) => {
        fsListener = listener
        return () => {
          fsListener = null
        }
      }
    })

    const target = resolveLocalJsonSchemaTarget(
      './schema.json',
      '/repo/config.json',
      'file:///repo/config.json'
    )!

    let schemaContent: string | null = JSON.stringify({ properties: { v: { const: 1 } } })
    await registry.register('tab-1', {
      modelUri: 'file:///repo/config.json',
      filePath: '/repo/config.json',
      target,
      connectionId: null,
      readSchemaText: async () => schemaContent
    })
    expect(applied.at(-1)?.schemas?.[0]?.schema).toEqual({ properties: { v: { const: 1 } } })

    schemaContent = JSON.stringify({ properties: { v: { const: 2 } } })
    fsListener!({
      worktreePath: '/repo',
      events: [{ kind: 'update', absolutePath: '/repo/schema.json' }]
    })
    await vi.waitFor(() => {
      expect(applied.at(-1)?.schemas?.[0]?.schema).toEqual({ properties: { v: { const: 2 } } })
    })

    // Deleting or corrupting the schema file must evict the stale cached schema.
    schemaContent = '{ invalid json'
    fsListener!({
      worktreePath: '/repo',
      events: [{ kind: 'update', absolutePath: '/repo/schema.json' }]
    })
    await vi.waitFor(() => {
      expect(applied.at(-1)?.schemas).toEqual([])
    })
  })

  it('cancels stale async loads when an owner unregisters before read completes', async () => {
    const applied: Monaco.json.DiagnosticsOptions[] = []
    const registry = createMonacoJsonSchemaRegistry()
    registry.attachHost({
      setDiagnosticsOptions: (options) => {
        applied.push(options)
      }
    })

    const target = resolveLocalJsonSchemaTarget(
      './schema.json',
      '/repo/config.json',
      'file:///repo/config.json'
    )!

    let resolveRead!: (value: string | null) => void
    const pending = registry.register('tab-1', {
      modelUri: 'file:///repo/config.json',
      filePath: '/repo/config.json',
      target,
      connectionId: null,
      readSchemaText: () =>
        new Promise((resolve) => {
          resolveRead = resolve
        })
    })

    registry.unregister('tab-1')
    resolveRead(JSON.stringify({ type: 'object' }))
    await pending

    expect(applied.at(-1)?.schemas).toEqual([])
  })

  it('reloads active schema when its open Monaco model is edited live', async () => {
    const applied: Monaco.json.DiagnosticsOptions[] = []
    let modelListener: ((normalizedUri: string, text: string | null) => void) | null = null
    let liveModelText: string | null = JSON.stringify({ properties: { a: { type: 'string' } } })

    const registry = createMonacoJsonSchemaRegistry()
    registry.attachHost({
      setDiagnosticsOptions: (options) => {
        applied.push(options)
      },
      getOpenModelText: () => liveModelText,
      onOpenModelChanged: (listener) => {
        modelListener = listener
        return () => {
          modelListener = null
        }
      }
    })

    const target = resolveLocalJsonSchemaTarget(
      './schema.json',
      '/repo/config.json',
      'file:///repo/config.json'
    )!

    await registry.register('tab-1', {
      modelUri: 'file:///repo/config.json',
      filePath: '/repo/config.json',
      target,
      connectionId: null,
      readSchemaText: async () => JSON.stringify({ properties: { fromDisk: { type: 'boolean' } } })
    })
    expect(applied.at(-1)?.schemas?.[0]?.schema).toEqual({
      properties: { a: { type: 'string' } }
    })

    liveModelText = JSON.stringify({ properties: { b: { type: 'number' } } })
    modelListener!(target.normalizedMonacoUri, liveModelText)
    await vi.advanceTimersByTimeAsync(400)

    expect(applied.at(-1)?.schemas?.[0]?.schema).toEqual({
      properties: { b: { type: 'number' } }
    })
  })
})
