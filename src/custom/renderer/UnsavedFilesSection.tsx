import React, { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Circle } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'

export function UnsavedFilesSection({
  activeWorktreeId
}: {
  activeWorktreeId: string | null
}): React.JSX.Element | null {
  const [expanded, setExpanded] = useState(true)
  const openFiles = useAppStore((s) => s.openFiles)
  const activeFileId = useAppStore((s) => s.activeFileId)
  const setActiveFile = useAppStore((s) => s.setActiveFile)

  const dirtyFiles = useMemo(() => {
    if (!activeWorktreeId) {
      return []
    }
    const seen = new Set<string>()
    return openFiles.filter((file) => {
      if (!file.isDirty || file.worktreeId !== activeWorktreeId) {
        return false
      }
      const key = file.filePath.toLowerCase()
      if (seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })
  }, [openFiles, activeWorktreeId])

  if (dirtyFiles.length === 0) {
    return null
  }

  return (
    <div className="shrink-0 border-b border-border bg-muted/20">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex h-7 w-full items-center gap-1.5 px-2 text-left text-[11px] font-medium text-foreground hover:bg-accent/50"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        )}
        <Circle className="h-2 w-2 shrink-0 fill-amber-500 text-amber-500" />
        <span className="min-w-0 flex-1 truncate">Unsaved Changes</span>
        <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.25 text-[10px] font-medium text-amber-600 dark:text-amber-400">
          {dirtyFiles.length}
        </span>
      </button>
      {expanded && (
        <div className="max-h-40 overflow-y-auto pb-1">
          {dirtyFiles.map((file) => {
            const rel = file.relativePath || file.filePath
            const normalizedRel = rel.replace(/\\/g, '/')
            const fileName = normalizedRel.split('/').at(-1) ?? normalizedRel
            const dirPart = normalizedRel.includes('/')
              ? normalizedRel.slice(0, normalizedRel.lastIndexOf('/'))
              : ''
            const isActive = file.id === activeFileId
            return (
              <button
                key={file.id}
                type="button"
                onClick={() => setActiveFile(file.id)}
                title={rel}
                className={`flex w-full items-center gap-1.5 py-1 pl-5 pr-2 text-left text-xs transition-colors ${
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-foreground hover:bg-accent/60'
                }`}
              >
                <FileTypeIcon filePath={rel} className="size-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{fileName}</span>
                {dirPart && (
                  <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                    {dirPart}
                  </span>
                )}
                <Circle className="ml-auto h-1.5 w-1.5 shrink-0 fill-amber-500 text-amber-500" />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
