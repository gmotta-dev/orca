import { isTuiAgent } from '../catalog/tui-agent-config'
import type { TuiAgent } from '../catalog/tui-agent'
import { normalizeAgentLaunchChoices, type AgentLaunchChoices } from './agent-launch-choices'
import type { GlobalSettings } from '../../settings/global-settings-types'

export type RepoAgentDefaults = {
  defaultAgent?: TuiAgent
  agentLaunchChoices?: AgentLaunchChoices
}

export function normalizeRepoAgentDefaults(value: unknown): RepoAgentDefaults | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined
  }
  const entries = new Map<string, unknown>(Object.entries(value))
  const rawAgent = entries.get('defaultAgent')
  const defaultAgent = typeof rawAgent === 'string' && isTuiAgent(rawAgent) ? rawAgent : undefined
  const normalizedChoices = normalizeAgentLaunchChoices(entries.get('agentLaunchChoices'))
  const agentLaunchChoices =
    Object.keys(normalizedChoices).length > 0 ? normalizedChoices : undefined
  if (!defaultAgent && !agentLaunchChoices) {
    return undefined
  }
  return {
    ...(defaultAgent ? { defaultAgent } : {}),
    ...(agentLaunchChoices ? { agentLaunchChoices } : {})
  }
}

export function mergeAgentLaunchChoices(
  base: AgentLaunchChoices | undefined,
  override: AgentLaunchChoices | undefined
): AgentLaunchChoices | undefined {
  if (!override || Object.keys(override).length === 0) {
    return base
  }
  const merged: AgentLaunchChoices = { ...base }
  for (const [agent, entry] of Object.entries(override)) {
    if (!isTuiAgent(agent) || !entry) {
      continue
    }
    const baseEntry = base?.[agent]
    const modelChanged =
      baseEntry?.model !== undefined && entry.model !== undefined && entry.model !== baseEntry.model
    const mergedOptions = {
      ...(modelChanged ? undefined : baseEntry?.options),
      ...entry.options
    }
    const model = entry.model ?? baseEntry?.model
    merged[agent] = {
      ...(model !== undefined ? { model } : {}),
      ...(Object.keys(mergedOptions).length > 0 ? { options: mergedOptions } : {})
    }
  }
  return merged
}

type AgentDefaultsSettingsShape = Partial<
  Pick<GlobalSettings, 'defaultTuiAgent' | 'agentLaunchChoices'>
>

export function applyRepoAgentDefaults<T extends AgentDefaultsSettingsShape>(
  settings: T | null | undefined,
  repo: { agentDefaults?: RepoAgentDefaults } | null | undefined
): T | null {
  const defaults = repo?.agentDefaults
  if (!defaults) {
    return settings ?? null
  }
  const mergedChoices = mergeAgentLaunchChoices(
    settings?.agentLaunchChoices,
    defaults.agentLaunchChoices
  )
  if (!settings) {
    return null
  }
  return {
    ...settings,
    ...(defaults.defaultAgent ? { defaultTuiAgent: defaults.defaultAgent } : {}),
    ...(mergedChoices !== undefined ? { agentLaunchChoices: mergedChoices } : {})
  }
}

export function resolveRepoDefaultAgent(
  globalDefault: GlobalSettings['defaultTuiAgent'] | undefined,
  repo: { agentDefaults?: RepoAgentDefaults } | null | undefined
): GlobalSettings['defaultTuiAgent'] | undefined {
  return repo?.agentDefaults?.defaultAgent ?? globalDefault
}
