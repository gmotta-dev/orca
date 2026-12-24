import { useId, useMemo, useState } from 'react'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import { DEFAULT_DISABLED_TUI_AGENTS } from '../../../../../shared/agent-launch/catalog/tui-agent-selection'
import { ALL_TUI_AGENTS } from '../../../../../shared/agent-launch/catalog/tui-agent-display-names'
import { listedAgentIds } from '../../../../../shared/agent-launch/picker/agent-launch-picker-listing'
import type { AgentDedicatedChoices } from '../../../../../shared/agent-launch/choices/agent-launch-choices'
import {
  normalizeRepoAgentDefaults,
  type RepoAgentDefaults
} from '../../../../../shared/agent-launch/choices/repo-agent-defaults'
import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import { launchModelLabel } from '@/components/agent/agent-launch-model-label'
import { AgentChoiceControls } from '@/components/agent/launch-settings/AgentChoiceControls'
import { useAgentSettingsModelCatalog } from '@/components/agent/launch-settings/use-agent-settings-model-catalog'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { searchKeywords } from '../search/settings-search-keywords'
import { Button } from '../../ui/button'
import { Label } from '../../ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsGroup } from '../section-layout/SettingsGroup'

const INHERIT_GLOBAL_VALUE = '__inherit_global__'

export function getRepositoryAgentDefaultsSearchEntry(t: Translate = translate) {
  return {
    title: t('settings.repositoryAgentDefaults.title', 'Default chat agent'),
    description: t(
      'settings.repositoryAgentDefaults.description',
      'Override the default AI agent, model, and effort for new chats in this project.'
    ),
    keywords: searchKeywords(
      [
        [
          'settings.repositoryAgentDefaults.keywords',
          'agent ai chat default model effort reasoning claude codex gemini antigravity'
        ]
      ],
      t
    )
  }
}

function RepositoryAgentChoiceControls({
  agent,
  repo,
  value,
  globalChoices,
  disabled,
  onChange
}: {
  agent: TuiAgent
  repo: Repo
  value: AgentDedicatedChoices | undefined
  globalChoices: AgentDedicatedChoices | undefined
  disabled: boolean
  onChange: (next: AgentDedicatedChoices | undefined) => void
}): React.JSX.Element {
  const t = useTranslate()
  const catalogTarget = useMemo(
    () => structuredAgentSessionTargetForHost(getRepoExecutionHostId(repo)),
    [repo]
  )
  const { catalog: liveCatalog, usesSeedModels } = useAgentSettingsModelCatalog(
    agent,
    catalogTarget
  )
  const globalModelLabel = globalChoices?.model
    ? launchModelLabel(agent, globalChoices.model)
    : undefined
  const globalEffort = globalChoices?.options?.effort
  const defaultLabels = {
    model: globalModelLabel
      ? t('settings.repositoryAgentDefaults.inheritValue', 'Inherit global ({{value}})', {
          value: globalModelLabel
        })
      : t('settings.repositoryAgentDefaults.inheritGlobal', 'Inherit global'),
    options: {
      effort: globalEffort
        ? t('settings.repositoryAgentDefaults.inheritValue', 'Inherit global ({{value}})', {
            value: globalEffort
          })
        : t('settings.repositoryAgentDefaults.inheritGlobal', 'Inherit global')
    }
  }
  return (
    <AgentChoiceControls
      agent={agent}
      value={value}
      disabled={disabled}
      layout="rows"
      liveCatalog={liveCatalog}
      usesSeedModels={usesSeedModels}
      defaultLabels={defaultLabels}
      optionIds={['effort']}
      onChange={onChange}
    />
  )
}

export function RepositoryAgentDefaultsSection({
  repo,
  updateRepo,
  forceVisible = false
}: {
  repo: Repo
  forceVisible?: boolean
  updateRepo: (
    repoId: string,
    updates: { agentDefaults?: Repo['agentDefaults'] | null }
  ) => void | Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const agentSelectId = useId()
  const [saving, setSaving] = useState(false)
  const globalDefaultAgent = useAppStoreKey('settings', (s) => s?.defaultTuiAgent ?? null)
  const disabledTuiAgents = useAppStoreKey(
    'settings',
    (s) => s?.disabledTuiAgents ?? DEFAULT_DISABLED_TUI_AGENTS
  )
  const globalAgentChoices = useAppStoreKey('settings', (s) => s?.agentLaunchChoices)
  const entry = getRepositoryAgentDefaultsSearchEntry(t)

  const repoDefaults = repo.agentDefaults
  const selectedAgent = repoDefaults?.defaultAgent
  const effectiveAgent: TuiAgent | null =
    selectedAgent ??
    (globalDefaultAgent && isTuiAgent(globalDefaultAgent) ? globalDefaultAgent : null)

  const availableAgents = useMemo(
    () =>
      listedAgentIds({
        detected: ALL_TUI_AGENTS,
        disabled: disabledTuiAgents,
        kept: selectedAgent
      }),
    [disabledTuiAgents, selectedAgent]
  )

  const commitDefaults = async (next: RepoAgentDefaults | undefined): Promise<void> => {
    const normalized = normalizeRepoAgentDefaults(next)
    setSaving(true)
    try {
      await updateRepo(repo.id, { agentDefaults: normalized ?? null })
    } finally {
      setSaving(false)
    }
  }

  const handleAgentChange = (value: string): void => {
    const nextAgent =
      value === INHERIT_GLOBAL_VALUE ? undefined : isTuiAgent(value) ? value : undefined
    void commitDefaults({
      ...repoDefaults,
      defaultAgent: nextAgent
    })
  }

  const handleChoicesChange = (nextChoices: AgentDedicatedChoices | undefined): void => {
    if (!effectiveAgent) {
      return
    }
    const nextMap = { ...repoDefaults?.agentLaunchChoices }
    if (
      !nextChoices ||
      (!nextChoices.model &&
        (!nextChoices.options || Object.keys(nextChoices.options).length === 0))
    ) {
      delete nextMap[effectiveAgent]
    } else {
      nextMap[effectiveAgent] = {
        ...(nextChoices.model ? { model: nextChoices.model } : {}),
        ...(nextChoices.options && Object.keys(nextChoices.options).length > 0
          ? { options: nextChoices.options }
          : {})
      }
    }
    void commitDefaults({
      ...repoDefaults,
      agentLaunchChoices: Object.keys(nextMap).length > 0 ? nextMap : undefined
    })
  }

  const inheritAgentLabel =
    globalDefaultAgent && isTuiAgent(globalDefaultAgent)
      ? t('settings.repositoryAgentDefaults.inheritValue', 'Inherit global ({{value}})', {
          value: getAgentLabel(globalDefaultAgent)
        })
      : t('settings.repositoryAgentDefaults.inheritGlobal', 'Inherit global')

  return (
    <SearchableSetting {...entry} forceVisible={forceVisible}>
      <SettingsGroup title={entry.title} description={entry.description}>
        <div className="space-y-4 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 space-y-0.5">
              <Label htmlFor={agentSelectId}>
                {t('settings.repositoryAgentDefaults.agentLabel', 'Agent')}
              </Label>
              <p className="text-xs text-muted-foreground">
                {t(
                  'settings.repositoryAgentDefaults.agentHelp',
                  'Preselected agent for new chats and workspaces in this project.'
                )}
              </p>
            </div>
            <Select
              value={selectedAgent ?? INHERIT_GLOBAL_VALUE}
              onValueChange={handleAgentChange}
              disabled={saving}
            >
              <SelectTrigger id={agentSelectId} className="w-[220px] shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={INHERIT_GLOBAL_VALUE}>{inheritAgentLabel}</SelectItem>
                {availableAgents.map((agent) => (
                  <SelectItem key={agent} value={agent}>
                    {getAgentLabel(agent)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {effectiveAgent ? (
            <div className="space-y-2 border-t border-border/50 pt-3">
              <RepositoryAgentChoiceControls
                key={`${repo.id}:${effectiveAgent}`}
                agent={effectiveAgent}
                repo={repo}
                value={repoDefaults?.agentLaunchChoices?.[effectiveAgent]}
                globalChoices={globalAgentChoices?.[effectiveAgent]}
                disabled={saving}
                onChange={handleChoicesChange}
              />
            </div>
          ) : null}
          {repoDefaults ? (
            <div className="flex justify-end pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => void commitDefaults(undefined)}
              >
                {t('settings.repositoryAgentDefaults.reset', 'Reset to global defaults')}
              </Button>
            </div>
          ) : null}
        </div>
      </SettingsGroup>
    </SearchableSetting>
  )
}
