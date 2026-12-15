import {
  getPreparedQuickOpenFiles,
  NON_ASCII,
  rankQuickOpenFiles,
  QUICK_OPEN_RESULT_LIMIT
} from '../../../../../shared/quick-open/quick-open-path-search'

type ListedPaths = {
  exact: ReadonlySet<string>
  /** Null when the listing's host keeps both spellings apart; unset until a history entry needs it. */
  composed?: ReadonlyMap<string, string> | null
}

// One listing serves every keystroke; rebuilding its membership set per query scanned it all again.
const listedPaths = new WeakMap<readonly string[], ListedPaths>()

function composedListing(files: readonly string[]): ReadonlyMap<string, string> {
  const composed = new Map<string, string>()
  for (const file of files) {
    if (NON_ASCII.test(file)) {
      const key = file.normalize('NFC')
      if (!composed.has(key)) {
        composed.set(key, file)
      }
    }
  }
  return composed
}

/** The listed spelling of each history entry, newest first. */
function listedHistoryPaths(
  files: readonly string[],
  history: readonly string[],
  hostFoldsUnicodeSpellings: () => boolean
): string[] {
  let listed = listedPaths.get(files)
  if (!listed) {
    listed = { exact: new Set(files) }
    listedPaths.set(files, listed)
  }
  const found = new Set<string>()
  for (const path of history) {
    if (listed.exact.has(path)) {
      found.add(path)
    } else if (NON_ASCII.test(path)) {
      // A listing comes from one host, so its spelling rule is read once per listing, not per query.
      if (listed.composed === undefined) {
        listed.composed = hostFoldsUnicodeSpellings() ? composedListing(files) : null
      }
      const match = listed.composed?.get(path.normalize('NFC'))
      if (match !== undefined) {
        found.add(match)
      }
    }
  }
  return [...found]
}

export function rankQuickOpenFilesWithHistory(
  query: string,
  files: readonly string[],
  history: readonly string[],
  hostFoldsUnicodeSpellings: () => boolean
): { path: string; score: number }[] {
  const eligibleHistory = listedHistoryPaths(files, history, hostFoldsUnicodeSpellings)
  const recency = new Map(eligibleHistory.map((path, index) => [path, index]))
  if (query.trim().length === 0) {
    const recent = rankQuickOpenFiles(
      query,
      getPreparedQuickOpenFiles(eligibleHistory),
      eligibleHistory.length
    )
    recent.sort((a, b) => (recency.get(a.path) ?? 0) - (recency.get(b.path) ?? 0))
    const recentPaths = new Set(recent.map((item) => item.path))
    return [
      ...recent,
      ...rankQuickOpenFiles(query, getPreparedQuickOpenFiles(files)).filter(
        (item) => !recentPaths.has(item.path)
      )
    ].slice(0, QUICK_OPEN_RESULT_LIMIT)
  }

  // With an active query, boost recent files modestly instead of pinning weak path matches above exact filename hits.
  const recentMatches = rankQuickOpenFiles(
    query,
    getPreparedQuickOpenFiles(eligibleHistory),
    eligibleHistory.length
  )
  const allMatches = rankQuickOpenFiles(query, getPreparedQuickOpenFiles(files))
  const merged = new Map<string, { path: string; score: number; order: number }>()
  let order = 0
  for (const item of allMatches) {
    const recentIdx = recency.get(item.path)
    const recencyBoost = recentIdx === undefined ? 0 : Math.max(5, 20 - recentIdx)
    merged.set(item.path, { path: item.path, score: item.score - recencyBoost, order: order++ })
  }
  for (const item of recentMatches) {
    if (!merged.has(item.path)) {
      const recentIdx = recency.get(item.path) ?? 0
      const recencyBoost = Math.max(5, 20 - recentIdx)
      merged.set(item.path, { path: item.path, score: item.score - recencyBoost, order: order++ })
    }
  }
  return [...merged.values()]
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .slice(0, QUICK_OPEN_RESULT_LIMIT)
    .map(({ path, score }) => ({ path, score }))
}
