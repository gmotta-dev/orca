import { URI } from 'monaco-editor/esm/vs/base/common/uri.js'
import {
  isWindowsAbsolutePathLike,
  normalizeRuntimePathForComparison,
  resolveRuntimePath
} from '../../../../../shared/file-access/cross-platform-path'
import { fileUriToFilesystemPath } from '../../../../../shared/file-links/file-uri-path'

const URI_SCHEME_PREFIX = /^\w[\w\d+.-]*:/
const HTTP_SCHEME_PREFIX = /^https?:/i
const FILE_SCHEME_PREFIX = /^file:/i
const SLASH_CHAR_CODE = '/'.charCodeAt(0)
const DOT_CHAR_CODE = '.'.charCodeAt(0)

export type LocalJsonSchemaTarget = {
  /** Absolute filesystem path on the document's host used to read the schema via IPC/runtime. */
  diskPath: string
  /** Normalized comparison key for matching fs:changed events. */
  comparisonPath: string
  /** URI matching what Monaco's jsonWorker resolves for `$schema` so schemasById hits directly. */
  monacoUri: string
  /** Normalized Monaco URI key (`URI.parse(uri).toString(true)`), matching jsonSchemaService.normalizeId. */
  normalizedMonacoUri: string
}

/**
 * Extracts the top-level `"$schema"` string property from a JSON or JSONC document.
 * Tolerates comments, trailing commas, and syntax errors elsewhere in the file while editing.
 */
export function extractTopLevelJsonSchema(content: string): string | null {
  const len = content.length
  let index = content.charCodeAt(0) === 0xfeff ? 1 : 0

  const skipWhitespaceAndComments = (): void => {
    while (index < len) {
      const ch = content.charCodeAt(index)
      if (ch === 32 || ch === 9 || ch === 10 || ch === 13) {
        index += 1
        continue
      }
      if (ch === 47 && index + 1 < len) {
        const next = content.charCodeAt(index + 1)
        if (next === 47) {
          index += 2
          while (
            index < len &&
            content.charCodeAt(index) !== 10 &&
            content.charCodeAt(index) !== 13
          ) {
            index += 1
          }
          continue
        }
        if (next === 42) {
          index += 2
          while (index + 1 < len) {
            if (content.charCodeAt(index) === 42 && content.charCodeAt(index + 1) === 47) {
              index += 2
              break
            }
            index += 1
          }
          continue
        }
      }
      break
    }
  }

  const readString = (): string | null => {
    if (index >= len || content.charCodeAt(index) !== 34) {
      return null
    }
    const start = index
    index += 1
    while (index < len) {
      const ch = content.charCodeAt(index)
      if (ch === 92) {
        index += 2
        continue
      }
      if (ch === 34) {
        index += 1
        try {
          const parsed = JSON.parse(content.slice(start, index))
          return typeof parsed === 'string' ? parsed : null
        } catch {
          return null
        }
      }
      if (ch === 10 || ch === 13) {
        return null
      }
      index += 1
    }
    return null
  }

  const skipValue = (): boolean => {
    skipWhitespaceAndComments()
    if (index >= len) {
      return false
    }
    const ch = content.charCodeAt(index)
    if (ch === 34) {
      return readString() !== null
    }
    if (ch === 123 || ch === 91) {
      let depth = 0
      while (index < len) {
        skipWhitespaceAndComments()
        if (index >= len) {
          return false
        }
        const cur = content.charCodeAt(index)
        if (cur === 34) {
          if (readString() === null) {
            return false
          }
          continue
        }
        if (cur === 123 || cur === 91) {
          depth += 1
          index += 1
          continue
        }
        if (cur === 125 || cur === 93) {
          depth -= 1
          index += 1
          if (depth === 0) {
            return true
          }
          continue
        }
        index += 1
      }
      return false
    }
    // Primitive token (number, true, false, null).
    const start = index
    while (index < len) {
      const cur = content.charCodeAt(index)
      if (cur <= 32 || cur === 44 || cur === 47 || cur === 93 || cur === 125) {
        break
      }
      index += 1
    }
    return index > start
  }

  skipWhitespaceAndComments()
  if (index >= len || content.charCodeAt(index) !== 123) {
    return null
  }
  index += 1

  while (index < len) {
    skipWhitespaceAndComments()
    if (index >= len || content.charCodeAt(index) === 125) {
      return null
    }
    if (content.charCodeAt(index) === 44) {
      index += 1
      continue
    }
    const key = readString()
    if (key === null) {
      return null
    }
    skipWhitespaceAndComments()
    if (index >= len || content.charCodeAt(index) !== 58) {
      return null
    }
    index += 1
    skipWhitespaceAndComments()
    if (key === '$schema') {
      return readString()
    }
    if (!skipValue()) {
      return null
    }
  }

  return null
}

export function normalizeMonacoSchemaUri(uri: string): string {
  try {
    return URI.parse(uri).toString(true)
  } catch {
    return uri
  }
}

function normalizeUriPathSegments(parts: string[]): string {
  const normalized: string[] = []
  for (const part of parts) {
    if (part.length === 0 || (part.length === 1 && part.charCodeAt(0) === DOT_CHAR_CODE)) {
      continue
    }
    if (
      part.length === 2 &&
      part.charCodeAt(0) === DOT_CHAR_CODE &&
      part.charCodeAt(1) === DOT_CHAR_CODE
    ) {
      normalized.pop()
    } else {
      normalized.push(part)
    }
  }
  if (parts.length > 1 && parts.at(-1)?.length === 0) {
    normalized.push('')
  }
  let result = normalized.join('/')
  if (parts[0]?.length === 0) {
    result = `/${result}`
  }
  return result
}

/** Mirrors Monaco jsonWorker.js resolveRelativePath so registered schema URIs match worker lookups. */
export function resolveMonacoRelativeSchemaUri(relativePath: string, resourceUri: string): string {
  const base = resourceUri.slice(0, resourceUri.lastIndexOf('/') + 1)
  const parsed = URI.parse(base)
  if (relativePath.charCodeAt(0) === SLASH_CHAR_CODE) {
    return parsed.with({ path: normalizeUriPathSegments(relativePath.split('/')) }).toString()
  }
  const parts = [...parsed.path.split('/'), ...relativePath.split('/')]
  return parsed.with({ path: normalizeUriPathSegments(parts) }).toString()
}

function getParentDirectoryPath(filePath: string): string {
  const isWindows = isWindowsAbsolutePathLike(filePath)
  const lastSlash = filePath.lastIndexOf('/')
  const lastSep = isWindows ? Math.max(lastSlash, filePath.lastIndexOf('\\')) : lastSlash
  if (lastSep < 0) {
    return '.'
  }
  if (lastSep === 0) {
    return '/'
  }
  if (isWindows && lastSep === 2 && filePath.charCodeAt(1) === 58) {
    return filePath.slice(0, 3)
  }
  return filePath.slice(0, lastSep)
}

function stripFragmentAndQuery(rawPath: string): string {
  const cutIndex = rawPath.search(/[?#]/)
  return cutIndex === -1 ? rawPath : rawPath.slice(0, cutIndex)
}

/**
 * Resolves a local `$schema` (or local `$ref`) reference to its disk path and Monaco URI.
 * Returns null for http(s) URLs, internal `#` refs, or unsupported URI schemes.
 */
export function resolveLocalJsonSchemaTarget(
  rawSchema: string,
  documentFilePath: string,
  documentModelUri: string
): LocalJsonSchemaTarget | null {
  const trimmed = rawSchema.trim()
  if (!trimmed || trimmed.startsWith('#') || HTTP_SCHEME_PREFIX.test(trimmed)) {
    return null
  }

  const withoutFragment = stripFragmentAndQuery(trimmed)
  if (!withoutFragment) {
    return null
  }

  let diskPath: string | null = null
  let monacoUri: string

  if (FILE_SCHEME_PREFIX.test(trimmed)) {
    try {
      diskPath = fileUriToFilesystemPath(new URL(withoutFragment))
    } catch {
      return null
    }
    monacoUri = withoutFragment
  } else if (isWindowsAbsolutePathLike(withoutFragment)) {
    diskPath = resolveRuntimePath(getParentDirectoryPath(documentFilePath), withoutFragment)
    // Windows drive letters match jsonSchemaService's scheme regex, so the worker keeps the raw string.
    monacoUri = withoutFragment
  } else if (URI_SCHEME_PREFIX.test(trimmed)) {
    return null
  } else {
    diskPath = resolveRuntimePath(getParentDirectoryPath(documentFilePath), withoutFragment)
    monacoUri = resolveMonacoRelativeSchemaUri(withoutFragment, documentModelUri)
  }

  if (!diskPath) {
    return null
  }

  return {
    diskPath,
    comparisonPath: normalizeRuntimePathForComparison(diskPath),
    monacoUri,
    normalizedMonacoUri: normalizeMonacoSchemaUri(monacoUri)
  }
}

/** Collects unique local file `$ref` targets from a parsed JSON Schema object. */
export function extractLocalSchemaRefs(schema: unknown): string[] {
  const refs = new Set<string>()
  const visited = new Set<unknown>()

  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object' || visited.has(node)) {
      return
    }
    visited.add(node)
    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item)
      }
      return
    }
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (key === '$ref' && typeof value === 'string') {
        const refFile = stripFragmentAndQuery(value.trim())
        if (refFile && !HTTP_SCHEME_PREFIX.test(refFile)) {
          refs.add(refFile)
        }
      } else if (value && typeof value === 'object') {
        walk(value)
      }
    }
  }

  walk(schema)
  return [...refs]
}
