import { useTranslate } from '@/i18n/use-translate'
import { useState } from 'react'
import { Undo2, Redo2, X, SquareMousePointer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useLayoutPicker } from './use-layout-picker'
import { LayoutField, LayoutPresets } from './LayoutControls'
import { applyLayout, resetFields, travel, useSidebarLayout } from './layout-store'
import {
  sectionKeys,
  sections,
  childStates,
  rowStates,
  type RowState,
  type Label
} from './sidebar-layout'

const modes: Record<RowState, Label> = {
  normal: (t) => t('sidebarLayout.normal', 'Normal'),
  hover: (t) => t('sidebarLayout.hover', 'Hover'),
  selected: (t) => t('sidebarLayout.selected', 'Selected')
}
export default function LayoutPanel({
  root,
  close
}: {
  root: HTMLElement | null
  close: () => void
}) {
  const t = useTranslate()
  const { section, mode, setMode, choose, hover } = useLayoutPicker(root)
  const [presets, setPresets] = useState(false)
  const saved = useSidebarLayout((s) => s.saved)
  const undo = useSidebarLayout((s) => s.past.length > 0)
  const redo = useSidebarLayout((s) => s.future.length > 0)
  const current = sections[section]
  const states = section === 'row' ? rowStates : section === 'childRow' ? childStates : null
  const fields = states?.[mode] ?? current.fields
  const currentLabel = current.label(t)
  return (
    <div className="flex max-h-[min(620px,var(--radix-popover-content-available-height))] flex-col text-foreground">
      <div className="flex items-center gap-1 border-b px-3 py-2">
        <SquareMousePointer className="size-4 text-primary" />
        <span className="mr-auto text-sm font-medium">
          {t('sidebarLayout.sidebarLayout', 'Sidebar layout')}
        </span>
        {[
          {
            icon: Undo2,
            action: () => travel(false),
            label: t('sidebarLayout.undo', 'Undo'),
            enabled: undo
          },
          {
            icon: Redo2,
            action: () => travel(true),
            label: t('sidebarLayout.redo', 'Redo'),
            enabled: redo
          },
          { icon: X, action: close, label: t('sidebarLayout.close', 'Close'), enabled: true }
        ].map((item) => (
          <Button
            size="icon-xs"
            variant="ghost"
            key={item.label}
            title={item.label}
            aria-label={item.label}
            disabled={!item.enabled}
            onClick={item.action}
          >
            <item.icon />
          </Button>
        ))}
      </div>
      <div className="scrollbar-sleek min-h-0 space-y-3 overflow-y-auto p-3">
        <div className="text-xs text-muted-foreground">
          {hover
            ? sections[hover].label(t)
            : t(
                'sidebarLayout.pickAnElementToEditAllOfItsKind',
                'Pick an element to edit all of its kind.'
              )}
        </div>
        <Select
          value={section}
          onValueChange={(value) => {
            const key = sectionKeys.find((k) => k === value)
            if (key) {
              choose(key)
            }
          }}
        >
          <SelectTrigger
            size="sm"
            className="w-full"
            aria-label={t('sidebarLayout.element', 'Element')}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sectionKeys.map((key) => (
              <SelectItem key={key} value={key}>
                {sections[key].label(t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {states && (
          <div className="flex gap-1">
            {(['normal', 'hover', 'selected'] as const).map((key) => (
              <Button
                className="flex-1"
                variant={key === mode ? 'secondary' : 'ghost'}
                aria-pressed={key === mode}
                size="toolbar"
                key={key}
                onClick={() => setMode(key)}
              >
                {modes[key](t)}
              </Button>
            ))}
          </div>
        )}
        <div className="space-y-2">
          {fields.map((field) => (
            <LayoutField key={field.key} field={field} root={root} />
          ))}
        </div>
        <div className="flex justify-between border-t pt-2">
          <Button
            variant="ghost"
            size="toolbar"
            aria-expanded={presets}
            onClick={() => setPresets(!presets)}
          >
            {t('sidebarLayout.presetsJSON', 'Presets & JSON')}
          </Button>
          <Button
            variant="ghost"
            size="toolbar"
            title={currentLabel}
            onClick={() => resetFields(fields.map((field) => field.key))}
          >
            {t('sidebarLayout.resetSection', 'Reset section')}
          </Button>
        </div>
        {presets && <LayoutPresets />}
      </div>
      <div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
        <span role="status">
          {saved
            ? t('sidebarLayout.autosaveOn', 'Autosave on')
            : t('sidebarLayout.couldNotSaveLocally', 'Could not save locally')}
        </span>
        <Button variant="outline" size="toolbar" onClick={() => applyLayout({})}>
          {t('sidebarLayout.resetAll', 'Reset all')}
        </Button>
      </div>
    </div>
  )
}
