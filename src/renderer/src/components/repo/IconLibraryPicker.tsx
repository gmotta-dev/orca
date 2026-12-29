import React from 'react'
import { Upload } from 'lucide-react'
import { toast } from 'sonner'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import {
  MAX_REPO_ICON_UPLOAD_BYTES,
  type RepoIcon
} from '../../../../shared/repository/appearance/repo-icon'
import { useMountedRef } from '@/hooks/useMountedRef'

const Library = lazyWithRetry(
  () => import('./LucideLibrary').then((m) => ({ default: m.LucideLibrary })),
  { reloadKey: 'repo-icon-library' }
)
type Picked = Extract<RepoIcon, { type: 'lucide' | 'image' }>
const formats = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']

async function normalizedIcon(file: File, fill: boolean): Promise<string> {
  if (!formats.includes(file.type) || file.size > MAX_REPO_ICON_UPLOAD_BYTES) {
    throw new Error('Unsupported icon')
  }
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    image.src = url
    await image.decode()
    const w = image.naturalWidth,
      h = image.naturalHeight
    if (!w || !h || w * h > 16777216) {
      throw new Error('Invalid dimensions')
    }
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Canvas unavailable')
    }
    const scale = 128 / (fill ? Math.min(w, h) : Math.max(w, h))
    context.drawImage(image, (128 - w * scale) / 2, (128 - h * scale) / 2, w * scale, h * scale)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function IconUpload({
  onPick,
  fill = false
}: {
  onPick: (icon: Picked) => void
  /** Uploads an avatar that covers the mark instead of an icon inside it. */
  fill?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const input = React.useRef<HTMLInputElement>(null)
  const mounted = useMountedRef()
  const upload = async (file?: File) => {
    if (!file) {
      return
    }
    try {
      const src = await normalizedIcon(file, fill)
      if (mounted.current) {
        onPick({ type: 'image', source: 'upload', src, label: file.name, ...(fill && { fill }) })
      }
    } catch {
      toast.error(t('railIcons.invalid', 'Choose a valid PNG, SVG, WebP or JPG up to 256 KB.'))
    }
  }
  return (
    <div
      className="space-y-1.5 rounded-md border border-dashed p-2 text-center"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void upload(e.dataTransfer.files[0])
      }}
    >
      <input
        type="file"
        ref={input}
        hidden
        accept={formats.join(',')}
        onChange={(e) => {
          void upload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
        <Upload className="size-3.5" />
        {t('railIcons.upload', 'Upload or drop an icon')}
      </Button>
      <p className="text-xs text-muted-foreground">PNG · SVG · WebP · JPG · 256 KB</p>
      {!fill && (
        <p className="text-xs text-muted-foreground">
          {t('railIcons.size', 'Recommended 128 × 128 px, displayed at 18 × 18 px')}
        </p>
      )}
    </div>
  )
}

export function IconLibraryPicker({
  selected,
  onPick
}: {
  selected?: string | null
  onPick: (icon: Picked) => void
}): React.JSX.Element {
  return (
    <div className="space-y-2">
      <React.Suspense fallback={<div className="h-48 animate-pulse rounded-md bg-muted" />}>
        <Library selected={selected} onChoose={(name) => onPick({ type: 'lucide', name })} />
      </React.Suspense>
      <IconUpload onPick={onPick} />
    </div>
  )
}
