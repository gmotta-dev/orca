import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import { Label } from '@/components/ui/label'
import { SearchableSetting } from '@/components/settings/section-layout/SearchableSetting'
import { SettingsSegmentedControl } from '@/components/settings/form-controls/SettingsFormControls'

type EditorVimModeSettingProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

export function EditorVimModeSetting({
  settings,
  updateSettings
}: EditorVimModeSettingProps): React.JSX.Element {
  const lineNumbers = settings.editorLineNumbers ?? 'relative'

  return (
    <SearchableSetting
      id="editor-line-numbers"
      title="Line numbers"
      description="Show relative line numbers (hybrid: current line absolute, others relative) for Vim jumps like 12j / 8k."
      keywords={['line numbers', 'relative', 'vim', 'hybrid', 'gutter']}
      className="flex items-center justify-between gap-4 py-3"
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <Label>Line numbers</Label>
        <p className="text-xs text-muted-foreground">
          Show relative line numbers (hybrid: current line absolute, others relative) for Vim jumps
          like 12j / 8k.
        </p>
      </div>
      <SettingsSegmentedControl
        ariaLabel="Line numbers"
        value={lineNumbers}
        onChange={(option) => updateSettings({ editorLineNumbers: option })}
        options={[
          { value: 'on', label: 'Absolute' },
          { value: 'relative', label: 'Relative' }
        ]}
      />
    </SearchableSetting>
  )
}
