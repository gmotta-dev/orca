import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  ensureSidebarFocusShortcutInstalled,
  focusActiveMonacoEditor,
  TS_REFERENCES_PANEL_ATTR
} from './sidebar-focus-navigation'
import {
  openTsLocationInOrca,
  useTsReferencesStore,
  type TsReferenceItem
} from './ts-references-store'
import { TsReferenceRowView, type VisibleReferenceRow } from './TsReferenceRow'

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
      className="absolute inset-0 z-10 flex min-h-0 flex-col bg-sidebar outline-none"
    >
      <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-b border-border/50 px-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-2xs font-medium text-muted-foreground">
          <span className="shrink-0">References</span>
          {symbolName ? (
            <span className="min-w-0 truncate font-mono text-foreground">{symbolName}</span>
          ) : null}
          {!loading ? (
            <span className="shrink-0 tabular-nums">
              · {totalCount} in {groups.length} {groups.length === 1 ? 'file' : 'files'}
            </span>
          ) : null}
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
          className="size-5 text-muted-foreground hover:text-foreground"
        >
          <X className="size-3" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek px-2 py-1">
        {loading ? (
          <div className="flex h-6 items-center gap-1.5 px-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 shrink-0 animate-spin" />
            <span>Finding references…</span>
          </div>
        ) : groups.length === 0 || !worktreeId || !worktreePath ? (
          <div className="flex h-6 items-center px-2 text-xs text-muted-foreground">
            No references found{symbolName ? ` for "${symbolName}"` : ''}.
          </div>
        ) : (
          <div>
            {visibleRows.map((row, rowIndex) => (
              <TsReferenceRowView
                key={row.key}
                row={row}
                rowIndex={rowIndex}
                isSelected={rowIndex === effectiveSelectedIndex}
                panelFocused={panelFocused}
                expanded={!collapsedPaths.has(row.group.filePath)}
                symbolName={symbolName}
                setRowRef={(key, el) => {
                  if (el) {
                    rowRefs.current.set(key, el)
                  } else {
                    rowRefs.current.delete(key)
                  }
                }}
                onSelectGroup={(idx, filePath) => {
                  setSelectedIndex(idx)
                  toggleGroupCollapsed(filePath)
                  panelRef.current?.focus({ preventScroll: true })
                }}
                onSelectItem={(idx, item, shouldClose) => {
                  setSelectedIndex(idx)
                  openReference(item, shouldClose)
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
