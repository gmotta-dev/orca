import type * as Monaco from 'monaco-editor'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import type { FsChangedPayload } from '../../../../../shared/file-watch/filesystem-change-event'
import { loadLocalJsonSchemaGraph, type LoadedSchemaEntry } from './monaco-json-schema-loader'
import type { LocalJsonSchemaTarget } from './monaco-json-schema-utils'

const LIVE_MODEL_RELOAD_DEBOUNCE_MS = 350

export type MonacoJsonSchemaRegistration = {
  modelUri: string
  filePath: string
  target: LocalJsonSchemaTarget
  connectionId: string | null | undefined
  readSchemaText: (diskPath: string) => Promise<string | null>
}

type OwnerEntry = {
  registration: MonacoJsonSchemaRegistration
  generation: number
  schemas: LoadedSchemaEntry[]
}

export type MonacoJsonSchemaRegistryHost = {
  setDiagnosticsOptions: (options: Monaco.json.DiagnosticsOptions) => void
  getBaseDiagnosticsOptions?: () => Monaco.json.DiagnosticsOptions | undefined
  onFsChanged?: (listener: (payload: FsChangedPayload) => void) => () => void
  getOpenModelText?: (normalizedUri: string) => string | null
  onOpenModelChanged?: (
    listener: (normalizedUri: string, text: string | null) => void
  ) => () => void
}

export type MonacoJsonSchemaRegistry = {
  attachHost: (host: MonacoJsonSchemaRegistryHost) => () => void
  register: (ownerId: string, registration: MonacoJsonSchemaRegistration) => Promise<void>
  unregister: (ownerId: string) => void
  invalidateByFsChanged: (payload: FsChangedPayload) => void
  dispose: () => void
}

export function createMonacoJsonSchemaRegistry(): MonacoJsonSchemaRegistry {
  const owners = new Map<string, OwnerEntry>()
  const modelReloadTimers = new Map<string, ReturnType<typeof setTimeout>>()
  let host: MonacoJsonSchemaRegistryHost | null = null
  let hostCleanups: (() => void)[] = []
  let lastAppliedFingerprint: string | null = null

  const buildSchemasList = (): {
    schemas: NonNullable<Monaco.json.DiagnosticsOptions['schemas']>
    fingerprint: string
  } => {
    const byUri = new Map<
      string,
      {
        uri: string
        fileMatch: Set<string>
        schema: Record<string, unknown>
        rawText: string
      }
    >()

    for (const owner of owners.values()) {
      for (let i = 0; i < owner.schemas.length; i += 1) {
        const entry = owner.schemas[i]
        const key = entry.target.normalizedMonacoUri
        let bucket = byUri.get(key)
        if (!bucket) {
          bucket = {
            uri: entry.target.monacoUri,
            fileMatch: new Set<string>(),
            schema: entry.parsed,
            rawText: entry.rawText
          }
          byUri.set(key, bucket)
        } else {
          bucket.schema = entry.parsed
          bucket.rawText = entry.rawText
        }
        // Only the root schema associates directly with the JSON document via fileMatch;
        // transitive $ref schemas are matched by their URI in schemasById.
        if (i === 0) {
          bucket.fileMatch.add(owner.registration.modelUri)
        }
      }
    }

    const sortedKeys = [...byUri.keys()].sort()
    const schemas: NonNullable<Monaco.json.DiagnosticsOptions['schemas']> = []
    const fingerprintParts: string[] = []

    for (const key of sortedKeys) {
      const bucket = byUri.get(key)!
      const sortedMatches = [...bucket.fileMatch].sort()
      schemas.push({
        uri: bucket.uri,
        ...(sortedMatches.length > 0 ? { fileMatch: sortedMatches } : {}),
        schema: bucket.schema
      })
      fingerprintParts.push(`${key}\0${sortedMatches.join('\x1f')}\0${bucket.rawText}`)
    }

    return { schemas, fingerprint: fingerprintParts.join('\x1e') }
  }

  const applyDiagnosticsOptions = (force = false): void => {
    if (!host) {
      return
    }
    const { schemas, fingerprint } = buildSchemasList()
    if (!force && fingerprint === lastAppliedFingerprint) {
      return
    }
    lastAppliedFingerprint = fingerprint
    const existing = host.getBaseDiagnosticsOptions?.()
    host.setDiagnosticsOptions({
      validate: existing?.validate ?? true,
      allowComments: existing?.allowComments ?? true,
      schemaRequest: existing?.schemaRequest ?? 'warning',
      schemaValidation: existing?.schemaValidation ?? 'warning',
      comments: existing?.comments ?? 'error',
      trailingCommas: existing?.trailingCommas ?? 'error',
      enableSchemaRequest: true,
      schemas
    })
  }

  const loadSchemaGraph = (
    registration: MonacoJsonSchemaRegistration,
    preferDisk: boolean
  ): Promise<LoadedSchemaEntry[]> =>
    loadLocalJsonSchemaGraph({
      rootTarget: registration.target,
      readSchemaText: registration.readSchemaText,
      getOpenModelText: host?.getOpenModelText,
      preferDisk
    })

  const reloadOwner = async (ownerId: string, preferDisk: boolean): Promise<void> => {
    const existing = owners.get(ownerId)
    if (!existing) {
      return
    }
    const generation = existing.generation + 1
    existing.generation = generation
    const schemas = await loadSchemaGraph(existing.registration, preferDisk)
    const latest = owners.get(ownerId)
    if (!latest || latest.generation !== generation) {
      return
    }
    latest.schemas = schemas
    applyDiagnosticsOptions()
  }

  const handleFsChanged = (payload: FsChangedPayload): void => {
    if (owners.size === 0 || payload.events.length === 0) {
      return
    }
    const payloadConnectionId = payload.connectionId ?? null
    const hasOverflow = payload.events.some((event) => event.kind === 'overflow')
    const changedPaths = new Set<string>()
    if (!hasOverflow) {
      for (const event of payload.events) {
        if (event.absolutePath) {
          changedPaths.add(normalizeRuntimePathForComparison(event.absolutePath))
        }
        if (event.oldAbsolutePath) {
          changedPaths.add(normalizeRuntimePathForComparison(event.oldAbsolutePath))
        }
      }
    }

    for (const [ownerId, owner] of owners.entries()) {
      const ownerConnectionId = owner.registration.connectionId ?? null
      if (ownerConnectionId !== payloadConnectionId) {
        continue
      }
      if (hasOverflow) {
        void reloadOwner(ownerId, true)
        continue
      }
      const matchesRoot = changedPaths.has(owner.registration.target.comparisonPath)
      const matchesLoaded = owner.schemas.some((entry) =>
        changedPaths.has(entry.target.comparisonPath)
      )
      if (matchesRoot || matchesLoaded) {
        void reloadOwner(ownerId, true)
      }
    }
  }

  const handleOpenModelChanged = (normalizedUri: string, text: string | null): void => {
    const affectedOwnerIds: string[] = []
    for (const [ownerId, owner] of owners.entries()) {
      if (
        owner.registration.target.normalizedMonacoUri === normalizedUri ||
        owner.schemas.some((entry) => entry.target.normalizedMonacoUri === normalizedUri)
      ) {
        affectedOwnerIds.push(ownerId)
      }
    }
    if (affectedOwnerIds.length === 0) {
      return
    }
    const existingTimer = modelReloadTimers.get(normalizedUri)
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer)
    }
    const preferDisk = text === null
    modelReloadTimers.set(
      normalizedUri,
      setTimeout(() => {
        modelReloadTimers.delete(normalizedUri)
        for (const ownerId of affectedOwnerIds) {
          void reloadOwner(ownerId, preferDisk)
        }
      }, LIVE_MODEL_RELOAD_DEBOUNCE_MS)
    )
  }

  const detachHost = (): void => {
    for (const cleanup of hostCleanups) {
      cleanup()
    }
    hostCleanups = []
    for (const timer of modelReloadTimers.values()) {
      clearTimeout(timer)
    }
    modelReloadTimers.clear()
    host = null
    lastAppliedFingerprint = null
  }

  return {
    attachHost(nextHost) {
      detachHost()
      host = nextHost
      if (nextHost.onFsChanged) {
        hostCleanups.push(nextHost.onFsChanged(handleFsChanged))
      }
      if (nextHost.onOpenModelChanged) {
        hostCleanups.push(nextHost.onOpenModelChanged(handleOpenModelChanged))
      }
      applyDiagnosticsOptions(true)
      return () => {
        if (host === nextHost) {
          detachHost()
        }
      }
    },

    async register(ownerId, registration) {
      const previous = owners.get(ownerId)
      const generation = (previous?.generation ?? 0) + 1
      const entry: OwnerEntry = {
        registration,
        generation,
        schemas: previous?.schemas ?? []
      }
      owners.set(ownerId, entry)

      const schemas = await loadSchemaGraph(registration, false)
      const latest = owners.get(ownerId)
      if (!latest || latest.generation !== generation) {
        return
      }
      latest.schemas = schemas
      applyDiagnosticsOptions()
    },

    unregister(ownerId) {
      if (!owners.delete(ownerId)) {
        return
      }
      applyDiagnosticsOptions()
    },

    invalidateByFsChanged(payload) {
      handleFsChanged(payload)
    },

    dispose() {
      owners.clear()
      detachHost()
    }
  }
}

export const monacoJsonSchemaRegistry = createMonacoJsonSchemaRegistry()
