import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ColorPicker } from '@/components/ui/color-picker'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import {
  applyLayout,
  finishEdit,
  resetFields,
  savePreset,
  setField,
  useSidebarLayout
} from './layout-store'
import { parseLayout, type Field } from './sidebar-layout'

function themeHex(root: HTMLElement | null, token: string) {
  const value = getComputedStyle(root ?? document.documentElement)
    .getPropertyValue(token)
    .trim()
  if (/^#[0-9a-f]{6}$/i.test(value)) {
    return value
  }
  const context = document.createElement('canvas').getContext('2d')
  if (!context) {
    return ''
  }
  context.fillStyle = value
  context.fillRect(0, 0, 1, 1)
  return `#${Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3), (n) =>
    n.toString(16).padStart(2, '0')
  ).join('')}`
}

export function LayoutField({ field, root }: { field: Field; root: HTMLElement | null }) {
  const t = useTranslate()
  const { key, initial, unit, min, max, step } = field
  const label = field.label(t)
  const value = useSidebarLayout((s) => s.layout[key])
  const num = typeof value === 'number' ? value : initial
  const [draft, setDraft] = useState<string | null>(null)
  const [baseColor] = useState(() => (field.color ? themeHex(root, field.color) : ''))
  const reset = `${t('sidebarLayout.reset', 'Reset')} ${label}`
  return (
    <div className="flex items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
        <span className="w-28 shrink-0 text-xs">{label}</span>
        {field.color ? (
          <ColorPicker
            label={label}
            value={typeof value === 'string' ? value : baseColor}
            triggerLabel={value === undefined ? t('sidebarLayout.theme', 'Theme') : undefined}
            onChange={(hex) => setField(key, hex)}
          />
        ) : (
          <>
            <Slider
              thumbLabels={[label]}
              thumbValueLabels={[`${num}${unit}`]}
              className="min-w-10 flex-1"
              min={min}
              max={max}
              step={step}
              value={[num]}
              onValueChange={([n]) => setField(key, n)}
              onValueCommit={finishEdit}
            />
            <Input
              type="number"
              density="compact"
              className="w-16"
              aria-label={label + (unit ? ` (${unit})` : '')}
              min={min}
              max={max}
              step={step}
              value={draft ?? num}
              onChange={(e) => {
                const input = e.currentTarget
                setDraft(input.value)
                if (input.validity.valid && Number.isFinite(input.valueAsNumber)) {
                  setField(key, input.valueAsNumber)
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur()
                }
              }}
              onBlur={(event) => {
                const n = event.currentTarget.valueAsNumber
                if (Number.isFinite(n) && !event.currentTarget.validity.valid) {
                  setField(key, Math.min(max, Math.max(min, Math.round(n / step) * step)))
                }
                setDraft(null)
                finishEdit()
              }}
            />
            <span aria-hidden="true" className="w-4 shrink-0 text-xs text-muted-foreground">
              {unit}
            </span>
          </>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon-xs"
        title={reset}
        aria-label={reset}
        disabled={value === undefined}
        onClick={() => resetFields([key])}
      >
        <RotateCcw />
      </Button>
    </div>
  )
}

export function LayoutPresets() {
  const t = useTranslate()
  const presets = useSidebarLayout((s) => s.presets)
  const [name, setName] = useState('')
  const [json, setJson] = useState('')
  const [error, setError] = useState(false)
  const key = name.trim()
  function load() {
    try {
      if (json.length > 16384) {
        throw new Error('Layout is too large')
      }
      const data = JSON.parse(json)
      if (data.version !== 1) {
        throw new Error('Unsupported layout version')
      }
      applyLayout(parseLayout(data.layout))
      setError(false)
      setJson('')
    } catch {
      setError(true)
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          density="compact"
          maxLength={48}
          aria-label={t('sidebarLayout.presetName', 'Preset name')}
          placeholder={t('sidebarLayout.presetName', 'Preset name')}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          size="toolbar"
          disabled={!key || presets.some((p) => p.name === key)}
          onClick={() => {
            savePreset(key)
            setName('')
          }}
        >
          {t('sidebarLayout.save', 'Save')}
        </Button>
      </div>
      {presets.map((p) => (
        <div key={p.name} className="flex items-center gap-1">
          <Button
            variant="outline"
            size="toolbar"
            className="min-w-0 flex-1"
            onClick={() => applyLayout(p.layout)}
          >
            <span className="truncate">{p.name}</span>
          </Button>
          <Button variant="ghost" size="toolbar" onClick={() => savePreset(p.name, true)}>
            {t('sidebarLayout.delete', 'Delete')}
          </Button>
        </div>
      ))}
      <Textarea
        variant="code"
        aria-label={t('sidebarLayout.layoutJSON', 'Layout JSON')}
        maxLength={16384}
        placeholder={t(
          'sidebarLayout.pasteALayoutHereOrExportYours',
          'Paste a layout here or export yours'
        )}
        value={json}
        onChange={(e) => {
          setJson(e.target.value)
          setError(false)
        }}
        onFocus={(e) => e.currentTarget.select()}
      />
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {t('sidebarLayout.invalidLayoutJSON', 'Invalid layout JSON')}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          size="toolbar"
          variant="outline"
          onClick={() => {
            setJson(
              JSON.stringify({ version: 1, layout: useSidebarLayout.getState().layout }, null, 2)
            )
            setError(false)
          }}
        >
          {t('sidebarLayout.exportJSON', 'Export JSON')}
        </Button>
        <Button size="toolbar" variant="outline" disabled={!json.trim()} onClick={load}>
          {t('sidebarLayout.importJSON', 'Import JSON')}
        </Button>
      </div>
    </div>
  )
}
