import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, FileCode2, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import {
  ensureSidebarFocusShortcutInstalled,
  focusActiveMonacoEditor,
  TS_REFERENCES_PANEL_ATTR
} from './sidebar-focus-navigation'
import {
  openTsLocationInOrca,
  useTsReferencesStore,
  type TsReferenceFileGroup,
  type TsReferenceItem
} from './ts-references-store'

type VisibleReferenceRow =
  | {
      kind: 'group'
      key: string
      group: TsReferenceFileGroup
    }
  | {
      kind: 'item'
      key: string
      group: TsReferenceFileGroup
      item: TsReferenceItem
      parentGroupRowIndex: number
    }

export function TsReferencesPanel(): React.JSX.Element | null {
  const active = useTsReferencesStore((s) => s.active)
  const loading = useTsReferencesStore((s) => s.loading)
  const symbolName = useTsReferencesStore((s) => s.symbolName)
  const worktreeId = useTsReferencesStore((s) => s.worktreeId)
  const worktreePath = useTsReferencesStore((s) => s.worktreePath)
  const runtimeEnvironmentId = useTsReferencesStore((s) => s.runtimeEnvironmentId)
  const groups = useTsReferencesStore((s) => s.groups)
  const totalCount = useTsReferencesStore((s) => s.totalCount)
  const focusRequestSeq = useTsReferencesStore((s) => s.focusRequestSeq)
  const close = useTsReferencesStore((s) => s.close)

  const panelRef = useRef<HTMLDivElement | null>(null)
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(() => new Set())
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [panelFocused, setPanelFocused] = useState(false)

  useEffect(() => {
    ensureSidebarFocusShortcutInstalled()
  }, [])

  // Reset collapsed state and default selection to the first reference item whenever results update.
  useEffect(() => {
    setCollapsedPaths(new Set())
    setSelectedIndex(groups.length > 0 && groups[0].items.length > 0 ? 1 : 0)
  }, [groups])

  // Auto-focus the references panel when triggered via gr / Shift+F12.
  useEffect(() => {
    if (!active) {
      return
    }
    let innerRaf: number | null = null
    const outerRaf = window.requestAnimationFrame(() => {
      if (panelRef.current) {
        panelRef.current.focus({ preventScroll: true })
        return
      }
      innerRaf = window.requestAnimationFrame(() => {
        panelRef.current?.focus({ preventScroll: true })
      })
    })
    return () => {
      window.cancelAnimationFrame(outerRaf)
      if (innerRaf !== null) {
        window.cancelAnimationFrame(innerRaf)
      }
    }
  }, [active, focusRequestSeq])

  const visibleRows = useMemo<VisibleReferenceRow[]>(() => {
    const rows: VisibleReferenceRow[] = []
    for (const group of groups) {
      const groupRowIndex = rows.length
      rows.push({
        kind: 'group',
        key: `group:${group.filePath}`,
        group
      })
      if (!collapsedPaths.has(group.filePath)) {
        group.items.forEach((item, idx) => {
          rows.push({
            kind: 'item',
            key: `item:${item.filePath}:${item.line}:${item.column}:${idx}`,
            group,
            item,
            parentGroupRowIndex: groupRowIndex
          })
        })
      }
    }
    return rows
  }, [groups, collapsedPaths])

  const effectiveSelectedIndex =
    visibleRows.length > 0 ? Math.min(Math.max(0, selectedIndex), visibleRows.length - 1) : -1

  useEffect(() => {
    if (effectiveSelectedIndex < 0) {
      return
    }
    const row = visibleRows[effectiveSelectedIndex]
    if (!row) {
      return
    }
    rowRefs.current.get(row.key)?.scrollIntoView({ block: 'nearest' })
  }, [effectiveSelectedIndex, visibleRows])

  const toggleGroupCollapsed = useCallback((filePath: string) => {
    setCollapsedPaths((prev) => {
      const next = new Set(prev)
      if (next.has(filePath)) {
        next.delete(filePath)
      } else {
        next.add(filePath)
      }
      return next
    })
  }, [])

  const openReference = useCallback(
    (item: TsReferenceItem, shouldClose = false) => {
      if (!worktreeId || !worktreePath) {
        return
      }
      openTsLocationInOrca({
        filePath: item.filePath,
        worktreeId,
        worktreePath,
        runtimeEnvironmentId,
        line: item.line,
        column: item.column
      })
      if (shouldClose) {
        close()
      }
    },
    [worktreeId, worktreePath, runtimeEnvironmentId, close]
  )

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return
      }

      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        focusActiveMonacoEditor()
        return
      }

      if (event.key === 'q' || event.key === 'R') {
        event.preventDefault()
        event.stopPropagation()
        close()
        focusActiveMonacoEditor()
        return
      }

      if (visibleRows.length === 0) {
        return
      }

      const currentRow =
        effectiveSelectedIndex >= 0 ? visibleRows[effectiveSelectedIndex] : undefined

      switch (event.key) {
        case 'ArrowDown':
        case 'j': {
          event.preventDefault()
          event.stopPropagation()
          setSelectedIndex(Math.min(visibleRows.length - 1, effectiveSelectedIndex + 1))
          return
        }
        case 'ArrowUp':
        case 'k': {
          event.preventDefault()
          event.stopPropagation()
          setSelectedIndex(Math.max(0, effectiveSelectedIndex - 1))
          return
        }
        case 'Home': {
          event.preventDefault()
          event.stopPropagation()
          setSelectedIndex(0)
          return
        }
        case 'End': {
          event.preventDefault()
          event.stopPropagation()
          setSelectedIndex(visibleRows.length - 1)
          return
        }
        case 'ArrowRight':
        case 'l': {
          if (!currentRow || currentRow.kind !== 'group') {
            return
          }
          event.preventDefault()
          event.stopPropagation()
          if (collapsedPaths.has(currentRow.group.filePath)) {
            toggleGroupCollapsed(currentRow.group.filePath)
          } else if (currentRow.group.items.length > 0) {
            setSelectedIndex(Math.min(visibleRows.length - 1, effectiveSelectedIndex + 1))
          }
          return
        }
        case 'ArrowLeft':
        case 'h': {
          if (!currentRow) {
            return
          }
          event.preventDefault()
          event.stopPropagation()
          if (currentRow.kind === 'group') {
            if (!collapsedPaths.has(currentRow.group.filePath)) {
              toggleGroupCollapsed(currentRow.group.filePath)
            }
          } else {
            setSelectedIndex(currentRow.parentGroupRowIndex)
          }
          return
        }
        case 'Enter':
        case ' ': {
          if (!currentRow) {
            return
          }
          event.preventDefault()
          event.stopPropagation()
          if (currentRow.kind === 'group') {
            toggleGroupCollapsed(currentRow.group.filePath)
          } else {
            openReference(currentRow.item, event.shiftKey)
          }
        }
      }
    },
    [
      visibleRows,
      effectiveSelectedIndex,
      collapsedPaths,
      toggleGroupCollapsed,
      openReference,
      close
    ]
  )

  if (!active) {
    return null
  }

  return (
    <div
      ref={panelRef}
      tabIndex={0}
      role="tree"
      aria-label={`References${symbolName ? `: ${symbolName}` : ''}`}
      data-ignore-file-explorer-keys="true"
      {...{ [TS_REFERENCES_PANEL_ATTR]: 'true' }}
      onKeyDown={handleKeyDown}
      onFocus={() => setPanelFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPanelFocused(false)
        }
      }}
      className={cn(
        'absolute inset-0 z-10 flex min-h-0 flex-col bg-background outline-none',
        panelFocused && 'ring-1 ring-inset ring-ring/60'
      )}
    >
      <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-border px-2">
        <div className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
          References{symbolName ? `: ${symbolName}` : ''}
          {!loading && (
            <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
              ({totalCount} in {groups.length} {groups.length === 1 ? 'file' : 'files'})
            </span>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          tabIndex={-1}
          onClick={() => {
            close()
            focusActiveMonacoEditor()
          }}
          aria-label="Close references"
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Finding references...</span>
          </div>
        ) : groups.length === 0 || !worktreeId || !worktreePath ? (
          <div className="px-4 py-8 text-center text-xs text-muted-foreground">
            No references found{symbolName ? ` for "${symbolName}"` : ''}.
          </div>
        ) : (
          <div className="py-0.5">
            {visibleRows.map((row, rowIndex) => {
              const isSelected = rowIndex === effectiveSelectedIndex
              if (row.kind === 'group') {
                const expanded = !collapsedPaths.has(row.group.filePath)
                const fileName = row.group.relativePath.split('/').at(-1) ?? row.group.relativePath
                const dirPart = row.group.relativePath.includes('/')
                  ? row.group.relativePath.slice(0, row.group.relativePath.lastIndexOf('/'))
                  : ''

                return (
                  <button
                    key={row.key}
                    ref={(el) => {
                      if (el) {
                        rowRefs.current.set(row.key, el)
                      } else {
                        rowRefs.current.delete(row.key)
                      }
                    }}
                    type="button"
                    tabIndex={-1}
                    role="treeitem"
                    aria-expanded={expanded}
                    aria-selected={isSelected}
                    onClick={() => {
                      setSelectedIndex(rowIndex)
                      toggleGroupCollapsed(row.group.filePath)
                      panelRef.current?.focus({ preventScroll: true })
                    }}
                    className={cn(
                      'flex w-full items-center gap-1.5 border-t border-border/50 px-2 py-1 text-left text-xs first:border-t-0',
                      isSelected
                        ? panelFocused
                          ? 'bg-accent text-accent-foreground'
                          : 'bg-accent/60 text-foreground'
                        : 'hover:bg-accent/40'
                    )}
                    title={row.group.relativePath}
                  >
                    {expanded ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate font-medium text-foreground">{fileName}</span>
                    {dirPart && (
                      <span className="truncate text-[11px] text-muted-foreground">{dirPart}</span>
                    )}
                    <span className="ml-auto shrink-0 rounded bg-muted px-1.5 py-0.25 text-[10px] text-muted-foreground">
                      {row.group.items.length}
                    </span>
                  </button>
                )
              }

              return (
                <button
                  key={row.key}
                  ref={(el) => {
                    if (el) {
                      rowRefs.current.set(row.key, el)
                    } else {
                      rowRefs.current.delete(row.key)
                    }
                  }}
                  type="button"
                  tabIndex={-1}
                  role="treeitem"
                  aria-selected={isSelected}
                  onClick={(event) => {
                    setSelectedIndex(rowIndex)
                    openReference(row.item, event.shiftKey)
                  }}
                  className={cn(
                    'flex w-full items-baseline gap-2 py-0.5 pl-7 pr-2 text-left font-mono text-[11px]',
                    isSelected
                      ? panelFocused
                        ? 'bg-accent text-accent-foreground'
                        : 'bg-accent/60 text-foreground'
                      : 'hover:bg-accent/40'
                  )}
                  title={`${row.group.relativePath}:${row.item.line}:${row.item.column}`}
                >
                  <span className="w-8 shrink-0 text-right text-muted-foreground">
                    {row.item.line}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-foreground/90">
                    {row.item.lineText || `Line ${row.item.line}`}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
