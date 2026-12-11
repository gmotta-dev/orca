import {
  extractLocalSchemaRefs,
  resolveLocalJsonSchemaTarget,
  type LocalJsonSchemaTarget
} from './monaco-json-schema-utils'

const MAX_TRANSITIVE_SCHEMAS = 32

export type LoadedSchemaEntry = {
  target: LocalJsonSchemaTarget
  rawText: string
  parsed: Record<string, unknown>
}

function parseJsonSchemaObject(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
    return null
  } catch {
    return null
  }
}

export async function loadLocalJsonSchemaGraph(params: {
  rootTarget: LocalJsonSchemaTarget
  readSchemaText: (diskPath: string) => Promise<string | null>
  getOpenModelText?: (normalizedUri: string) => string | null
  preferDisk: boolean
}): Promise<LoadedSchemaEntry[]> {
  const { rootTarget, readSchemaText, getOpenModelText, preferDisk } = params
  const loaded: LoadedSchemaEntry[] = []
  const visitedUris = new Set<string>()
  const queue: LocalJsonSchemaTarget[] = [rootTarget]

  while (queue.length > 0 && loaded.length < MAX_TRANSITIVE_SCHEMAS) {
    const current = queue.shift()!
    if (visitedUris.has(current.normalizedMonacoUri)) {
      continue
    }
    visitedUris.add(current.normalizedMonacoUri)

    let rawText: string | null = null
    if (!preferDisk && getOpenModelText) {
      rawText = getOpenModelText(current.normalizedMonacoUri)
    }
    if (rawText === null) {
      try {
        rawText = await readSchemaText(current.diskPath)
      } catch {
        rawText = null
      }
    }
    if (rawText === null) {
      if (loaded.length === 0) {
        return []
      }
      continue
    }

    const parsed = parseJsonSchemaObject(rawText)
    if (!parsed) {
      if (loaded.length === 0) {
        return []
      }
      continue
    }

    loaded.push({ target: current, rawText, parsed })

    for (const ref of extractLocalSchemaRefs(parsed)) {
      const refTarget = resolveLocalJsonSchemaTarget(ref, current.diskPath, current.monacoUri)
      if (refTarget && !visitedUris.has(refTarget.normalizedMonacoUri)) {
        queue.push(refTarget)
      }
    }
  }

  return loaded
}
