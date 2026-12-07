import React from 'react'
import { AlertTriangle } from 'lucide-react'
import SmartWorkspaceNameField from '@/components/new-workspace/SmartWorkspaceNameField'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { shouldShowComposerBaseRefPicker } from '../branch-selection/base-ref-picker-visibility'
import { ComposerBaseRefPicker } from '../branch-selection/ComposerBaseRefPicker'
import { ComposerBranchChoice } from '../branch-selection/ComposerBranchChoice'
import type { NewWorkspaceComposerCardProps } from './new-workspace-composer-card-props'

type NewWorkspaceComposerNameSectionProps = Pick<
  NewWorkspaceComposerCardProps,
  | 'nameInputRef'
  | 'eligibleRepos'
  | 'selectedRepo'
  | 'repoId'
  | 'onRepoChange'
  | 'name'
  | 'onNameValueChange'
  | 'onSmartGitHubItemSelect'
  | 'onSmartGitLabItemSelect'
  | 'onSmartBranchSelect'
  | 'onSmartLinearIssueSelect'
  | 'onSmartJiraIssueSelect'
  | 'onOpenJiraSettings'
  | 'smartNameSelection'
  | 'onClearSmartNameSelection'
  | 'smartNameGitHubSourceContext'
  | 'smartNameJiraSourceContext'
  | 'selectedRepoRequiresConnection'
  | 'selectedRepoIsGit'
  | 'branchesEnabled'
  | 'repoBackedSourcesDisabled'
  | 'repoBackedSearchRepos'
  | 'allowSmartNameAddProject'
  | 'smartNameRepoSwitchTarget'
  | 'onSmartNameModeChange'
  | 'smartNameMode'
  | 'forkPushWarning'
  | 'canReuseSelectedBranch'
  | 'reuseSelectedBranch'
  | 'reuseEligibleBranch'
  | 'branchNameOverride'
  | 'onBranchNameOverrideChange'
  | 'onReuseSelectedBranchChange'
  | 'onOpenSelectedBranchWorkspace'
  | 'baseBranch'
  | 'onBaseBranchChange'
  | 'startFromResetHint'
> & {
  onNamePlainEnter: () => void
}

export function NewWorkspaceComposerNameSection({
  nameInputRef,
  eligibleRepos,
  selectedRepo,
  repoId,
  onRepoChange,
  name,
  onNameValueChange,
  onSmartGitHubItemSelect,
  onSmartGitLabItemSelect,
  onSmartBranchSelect,
  onSmartLinearIssueSelect,
  onSmartJiraIssueSelect,
  onOpenJiraSettings,
  smartNameSelection,
  onClearSmartNameSelection,
  smartNameGitHubSourceContext,
  smartNameJiraSourceContext,
  selectedRepoRequiresConnection,
  selectedRepoIsGit,
  branchesEnabled = true,
  repoBackedSourcesDisabled = false,
  repoBackedSearchRepos,
  allowSmartNameAddProject = true,
  smartNameRepoSwitchTarget = 'project',
  onSmartNameModeChange,
  smartNameMode,
  onNamePlainEnter,
  forkPushWarning,
  canReuseSelectedBranch,
  reuseSelectedBranch,
  reuseEligibleBranch,
  branchNameOverride,
  onBranchNameOverrideChange,
  onReuseSelectedBranchChange,
  onOpenSelectedBranchWorkspace,
  baseBranch,
  onBaseBranchChange,
  startFromResetHint
}: NewWorkspaceComposerNameSectionProps): React.JSX.Element {
  const t = useTranslate()
  const workspaceNameInputId = React.useId()
  const [sourceSearchQuery, setSourceSearchQuery] = React.useState('')
  const prevRepoIdRef = React.useRef(repoId)
  if (prevRepoIdRef.current !== repoId) {
    prevRepoIdRef.current = repoId
    if (sourceSearchQuery) {
      setSourceSearchQuery('')
    }
  }
  const hasSeparateNameField = selectedRepoIsGit
  const useSourceSearchQuery = hasSeparateNameField && smartNameMode !== 'text'
  const showBaseRefPicker =
    Boolean(onBaseBranchChange) &&
    shouldShowComposerBaseRefPicker({
      selectedRepoIsGit,
      branchesEnabled,
      smartNameMode: smartNameMode ?? 'branches',
      smartNameSelectionKind: smartNameSelection?.kind ?? null
    })
  return (
    <div className="min-w-0 space-y-3" data-contextual-tour-target="workspace-creation-name">
      {hasSeparateNameField ? (
        <div className="min-w-0 space-y-1">
          <label
            htmlFor={workspaceNameInputId}
            className="block min-w-0 truncate text-xs font-medium text-muted-foreground"
          >
            {t('auto.components.NewWorkspaceComposerCard.2688050e4b', 'Name')}{' '}
            <span className="text-muted-foreground/70">
              {t('auto.components.NewWorkspaceComposerCard.0c5d6a479c', '[Optional]')}
            </span>
          </label>
          <Input
            id={workspaceNameInputId}
            ref={nameInputRef}
            data-workspace-name-input="true"
            type="text"
            value={name}
            onChange={(event) => onNameValueChange(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.shiftKey &&
                !event.altKey
              ) {
                event.preventDefault()
                onNamePlainEnter()
              }
            }}
            placeholder={t('auto.components.NewWorkspaceComposerCard.0ee17638fe', 'Workspace name')}
            disabled={selectedRepoRequiresConnection}
          />
        </div>
      ) : null}
      <div className="min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label className="min-w-0 truncate text-xs font-medium text-muted-foreground">
            {selectedRepoIsGit
              ? t('auto.components.NewWorkspaceComposerCard.ac3748dcda', 'Create From')
              : t('auto.components.NewWorkspaceComposerCard.0ee17638fe', 'Workspace name')}{' '}
            <span className="text-muted-foreground/70">
              {t('auto.components.NewWorkspaceComposerCard.0c5d6a479c', '[Optional]')}
            </span>
          </label>
          {showBaseRefPicker && onBaseBranchChange ? (
            <ComposerBaseRefPicker
              repoId={repoId}
              baseBranch={baseBranch}
              onBaseBranchChange={onBaseBranchChange}
              resetHint={startFromResetHint}
              readOnly={selectedRepoRequiresConnection}
            />
          ) : null}
        </div>
        <SmartWorkspaceNameField
          inputRef={hasSeparateNameField ? undefined : nameInputRef}
          repos={eligibleRepos}
          selectedRepo={selectedRepo}
          repoId={repoId}
          onRepoChange={onRepoChange}
          value={useSourceSearchQuery ? sourceSearchQuery : name}
          onValueChange={useSourceSearchQuery ? setSourceSearchQuery : onNameValueChange}
          onGitHubItemSelect={(item) => {
            setSourceSearchQuery('')
            onSmartGitHubItemSelect(item)
          }}
          onGitLabItemSelect={
            onSmartGitLabItemSelect
              ? (item) => {
                  setSourceSearchQuery('')
                  onSmartGitLabItemSelect(item)
                }
              : undefined
          }
          onBranchSelect={(refName, localBranchName) => {
            setSourceSearchQuery('')
            onSmartBranchSelect(refName, localBranchName)
          }}
          onLinearIssueSelect={(issue) => {
            setSourceSearchQuery('')
            onSmartLinearIssueSelect(issue)
          }}
          onJiraIssueSelect={
            onSmartJiraIssueSelect
              ? (...args) => {
                  setSourceSearchQuery('')
                  onSmartJiraIssueSelect(...args)
                }
              : undefined
          }
          onOpenJiraSettings={onOpenJiraSettings}
          selectedSource={smartNameSelection}
          onClearSelectedSource={() => {
            setSourceSearchQuery('')
            onClearSmartNameSelection()
          }}
          githubSourceContext={smartNameGitHubSourceContext}
          jiraSourceContext={smartNameJiraSourceContext}
          disabled={selectedRepoRequiresConnection}
          disabledPlaceholder={t(
            'auto.components.NewWorkspaceComposerCard.connectProjectFirst',
            'Connect this project first'
          )}
          textOnly={!selectedRepoIsGit}
          branchesEnabled={branchesEnabled}
          repoBackedSourcesDisabled={repoBackedSourcesDisabled}
          repoBackedSearchRepos={repoBackedSearchRepos}
          allowCrossRepoProjectAdd={allowSmartNameAddProject}
          crossRepoSwitchTarget={smartNameRepoSwitchTarget}
          onActiveSourceModeChange={onSmartNameModeChange}
          onPlainEnter={onNamePlainEnter}
        />
      </div>
      {forkPushWarning ? (
        <p className="flex items-start gap-1.5 text-[11px] text-yellow-600 dark:text-yellow-500">
          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          <span>{forkPushWarning}</span>
        </p>
      ) : null}
      <div
        className={cn(
          'grid overflow-hidden transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
          canReuseSelectedBranch ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        )}
        aria-hidden={!canReuseSelectedBranch}
        inert={!canReuseSelectedBranch}
      >
        <div className="min-h-0">
          <div className="pt-3">
            <ComposerBranchChoice
              existingBranchName={reuseEligibleBranch ?? smartNameSelection?.label}
              reuseSelectedBranch={reuseSelectedBranch}
              onReuseSelectedBranchChange={onReuseSelectedBranchChange}
              branchNameOverride={branchNameOverride}
              onBranchNameOverrideChange={onBranchNameOverrideChange}
              onOpenSelectedBranchWorkspace={onOpenSelectedBranchWorkspace}
              disabled={!canReuseSelectedBranch}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
