import { basename } from 'node:path'
import type { Store } from '../../persistence/loading-store/store'
import type { ParsedTranscriptMetrics } from './context-xray-classifier'

export type ProjectRoot = {
  key: string
  label: string
  normalizedPath: string
}

export type BotAutomationMarkers = {
  botWorktreeKeys: Set<string>
  botBranches: Set<string>
}

export function normalizePathKey(rawPath: string): string {
  const normalized = rawPath.replaceAll('\\', '/').replace(/\/+/g, '/').replace(/\/+$/, '')
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

function addRootIfNew(
  roots: ProjectRoot[],
  seenPaths: Set<string>,
  rawPath: string,
  key: string,
  label: string
): void {
  if (!rawPath) {
    return
  }
  const normalizedPath = normalizePathKey(rawPath)
  if (!normalizedPath || seenPaths.has(normalizedPath)) {
    return
  }
  seenPaths.add(normalizedPath)
  roots.push({ key, label, normalizedPath })
}

function extractWorktreeIdParts(worktreeId: string): { repoId: string; path: string } | null {
  const sepIdx = worktreeId.indexOf('::')
  if (sepIdx === -1) {
    return null
  }
  const repoId = worktreeId.slice(0, sepIdx)
  const path = worktreeId.slice(sepIdx + 2)
  return repoId && path ? { repoId, path } : null
}

export function buildProjectRoots(store: Store): {
  roots: ProjectRoot[]
  canonicalProjects: { key: string; label: string }[]
} {
  const roots: ProjectRoot[] = []
  const seenPaths = new Set<string>()
  const repoById = new Map<string, { key: string; label: string }>()
  const canonicalMap = new Map<string, { key: string; label: string }>()

  for (const repo of store.getRepos()) {
    if (!repo.path) {
      continue
    }
    const label = repo.displayName?.trim() || basename(repo.path) || repo.id
    const key = normalizePathKey(label)
    repoById.set(repo.id, { key, label })
    canonicalMap.set(key, { key, label })
    addRootIfNew(roots, seenPaths, repo.path, key, label)
  }

  // Map every registered git worktree path (and prior paths) back to its parent repository.
  for (const [worktreeId, meta] of Object.entries(store.getAllWorktreeMeta())) {
    const parsed = extractWorktreeIdParts(worktreeId)
    const ownerRepo = parsed ? repoById.get(parsed.repoId) : undefined
    if (parsed && ownerRepo) {
      addRootIfNew(roots, seenPaths, parsed.path, ownerRepo.key, ownerRepo.label)
    }
    if (meta.priorWorktreeIds && ownerRepo) {
      for (const priorId of meta.priorWorktreeIds) {
        const priorParsed = extractWorktreeIdParts(priorId)
        if (priorParsed) {
          addRootIfNew(roots, seenPaths, priorParsed.path, ownerRepo.key, ownerRepo.label)
        }
      }
    }
  }

  for (const folder of store.getFolderWorkspaces()) {
    if (!folder.folderPath) {
      continue
    }
    const label = folder.name?.trim() || basename(folder.folderPath) || folder.id
    const key = normalizePathKey(label)
    canonicalMap.set(key, { key, label })
    addRootIfNew(roots, seenPaths, folder.folderPath, key, label)
  }

  roots.sort((a, b) => b.normalizedPath.length - a.normalizedPath.length)
  return { roots, canonicalProjects: [...canonicalMap.values()] }
}

export function collectBotAutomationMarkers(store: Store): BotAutomationMarkers {
  const botWorktreeKeys = new Set<string>()
  const botBranches = new Set<string>()

  for (const [worktreeId, meta] of Object.entries(store.getAllWorktreeMeta())) {
    if (meta.botOwner || meta.automationProvenance) {
      botWorktreeKeys.add(normalizePathKey(worktreeId))
      const parsed = extractWorktreeIdParts(worktreeId)
      if (parsed) {
        botWorktreeKeys.add(normalizePathKey(parsed.path))
      }
      if (meta.displayName) {
        botBranches.add(meta.displayName.toLowerCase())
      }
    }
  }

  for (const folder of store.getFolderWorkspaces()) {
    if (folder.botOwner && folder.folderPath) {
      botWorktreeKeys.add(normalizePathKey(folder.folderPath))
    }
  }

  return { botWorktreeKeys, botBranches }
}

function matchProjectForPath(
  rawPath: string,
  roots: readonly ProjectRoot[],
  canonicalByKey: ReadonlyMap<string, { key: string; label: string }>
): { key: string; label: string } | null {
  const normalized = normalizePathKey(rawPath)
  for (const root of roots) {
    if (normalized === root.normalizedPath || normalized.startsWith(`${root.normalizedPath}/`)) {
      return { key: root.key, label: root.label }
    }
  }

  // Fallback for deleted/external worktrees nested under ".../worktrees/<repoFolder>/<branch>" or ".../workspaces/<repoFolder>/<branch>".
  const wtMatch = /\/(?:worktrees|workspaces)\/([^/]+)(?:\/|$)/i.exec(normalized)
  if (wtMatch?.[1]) {
    const slug = wtMatch[1].toLowerCase()
    const repoMatch = canonicalByKey.get(slug) ?? canonicalByKey.get(slug.replace(/[-_]+/g, ' '))
    if (repoMatch) {
      return repoMatch
    }
  }
  return null
}

export function resolveSessionProject(
  metrics: ParsedTranscriptMetrics,
  roots: readonly ProjectRoot[],
  canonicalProjects: readonly { key: string; label: string }[]
): { key: string; label: string } {
  const canonicalByKey = new Map<string, { key: string; label: string }>()
  for (const p of canonicalProjects) {
    canonicalByKey.set(p.key, p)
    canonicalByKey.set(p.key.replace(/\s+/g, '-'), p)
  }
  for (const root of roots) {
    const folderSlug = basename(root.normalizedPath).toLowerCase()
    if (folderSlug && !canonicalByKey.has(folderSlug)) {
      canonicalByKey.set(folderSlug, { key: root.key, label: root.label })
    }
  }

  if (metrics.cwd) {
    const matched = matchProjectForPath(metrics.cwd, roots, canonicalByKey)
    if (matched) {
      return matched
    }
  }

  const hitCounts = new Map<string, { project: { key: string; label: string }; count: number }>()
  for (const touched of metrics.touchedPaths) {
    const matched = matchProjectForPath(touched, roots, canonicalByKey)
    if (!matched) {
      continue
    }
    const existing = hitCounts.get(matched.key)
    if (existing) {
      existing.count += 1
    } else {
      hitCounts.set(matched.key, { project: matched, count: 1 })
    }
  }
  let best: { project: { key: string; label: string }; count: number } | null = null
  for (const item of hitCounts.values()) {
    if (!best || item.count > best.count) {
      best = item
    }
  }
  if (best) {
    return best.project
  }

  if (metrics.cwd) {
    const name = basename(metrics.cwd.replace(/[\\/]+$/, '')) || metrics.cwd
    return { key: normalizePathKey(name), label: name }
  }

  return { key: 'unassigned', label: 'Other / General' }
}

export function detectBotOrAutomation(
  metrics: ParsedTranscriptMetrics,
  markers: BotAutomationMarkers
): boolean {
  if (metrics.isAutomationHint) {
    return true
  }
  const pathsToCheck = [metrics.cwd, ...metrics.touchedPaths.slice(0, 6)].filter((p): p is string =>
    Boolean(p)
  )
  for (const raw of pathsToCheck) {
    const norm = normalizePathKey(raw)
    if (
      norm.includes('/.orca/automations/') ||
      norm.includes('/.orca/bots/') ||
      norm.includes('/orca-automations/')
    ) {
      return true
    }
    for (const botKey of markers.botWorktreeKeys) {
      if (botKey.length > 4 && (norm === botKey || norm.startsWith(`${botKey}/`))) {
        return true
      }
    }
  }
  return Boolean(metrics.branch && markers.botBranches.has(metrics.branch.toLowerCase()))
}
