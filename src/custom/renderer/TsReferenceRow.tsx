import React from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { cn } from '@/lib/class-names'
import type { TsReferenceFileGroup, TsReferenceItem } from './ts-references-store'

export type VisibleReferenceRow =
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

function renderHighlightedLine(lineText: string, symbolName: string): React.ReactNode {
  if (!lineText || !symbolName) {
    return <span className="truncate text-muted-foreground">{lineText}</span>
  }
  const idx = lineText.indexOf(symbolName)
  if (idx === -1) {
    return <span className="truncate text-muted-foreground">{lineText}</span>
  }
  const before = lineText.slice(0, idx)
  const match = lineText.slice(idx, idx + symbolName.length)
  const after = lineText.slice(idx + symbolName.length)
  return (
    <span className="flex min-w-0 flex-1 items-baseline overflow-hidden whitespace-pre">
      {before ? (
        <span className="shrink-0 whitespace-pre text-muted-foreground">{before}</span>
      ) : null}
      <span className="max-w-full shrink-0 truncate rounded-[2px] bg-annotation-highlight/30 px-0 text-foreground">
        {match}
      </span>
      {after ? (
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-pre text-muted-foreground">
          {after}
        </span>
      ) : null}
    </span>
  )
}

function optionRowClassName(selected: boolean, focused: boolean): string {
  return cn(
    'flex w-full cursor-default items-center rounded-sm text-left text-xs transition-colors',
    selected
      ? focused
        ? 'bg-foreground/10 text-foreground dark:bg-accent dark:text-accent-foreground'
        : 'bg-foreground/5 text-foreground dark:bg-accent/60'
      : 'hover:bg-foreground/5 dark:hover:bg-accent/50'
  )
}

export function TsReferenceRowView({
  row,
  rowIndex,
  isSelected,
  panelFocused,
  expanded,
  symbolName,
  setRowRef,
  onSelectGroup,
  onSelectItem
}: {
  row: VisibleReferenceRow
  rowIndex: number
  isSelected: boolean
  panelFocused: boolean
  expanded: boolean
  symbolName: string
  setRowRef: (key: string, el: HTMLButtonElement | null) => void
  onSelectGroup: (rowIndex: number, filePath: string) => void
  onSelectItem: (rowIndex: number, item: TsReferenceItem, shouldClose: boolean) => void
}): React.JSX.Element {
  if (row.kind === 'group') {
    const fileName = row.group.relativePath.split('/').at(-1) ?? row.group.relativePath
    const dirPart = row.group.relativePath.includes('/')
      ? row.group.relativePath.slice(0, row.group.relativePath.lastIndexOf('/'))
      : ''

    return (
      <div className={rowIndex > 0 ? 'pt-1' : undefined}>
        <button
          ref={(el) => setRowRef(row.key, el)}
          type="button"
          tabIndex={-1}
          role="treeitem"
          aria-expanded={expanded}
          aria-selected={isSelected}
          onClick={() => onSelectGroup(rowIndex, row.group.filePath)}
          className={cn(optionRowClassName(isSelected, panelFocused), 'h-6 gap-1.5 px-2')}
          title={row.group.relativePath}
        >
          {expanded ? (
            <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
          )}
          <FileTypeIcon
            filePath={row.group.relativePath}
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 shrink truncate text-foreground">{fileName}</span>
          {dirPart ? (
            <span className="min-w-0 flex-1 basis-0 truncate text-2xs text-muted-foreground">
              {dirPart}
            </span>
          ) : (
            <span className="flex-1" />
          )}
          <span className="shrink-0 pl-1.5 text-2xs tabular-nums text-muted-foreground">
            {row.group.items.length}
          </span>
        </button>
      </div>
    )
  }

  const maxLineDigits = String(
    row.group.items.reduce((max, item) => Math.max(max, item.line), 1)
  ).length

  return (
    <button
      ref={(el) => setRowRef(row.key, el)}
      type="button"
      tabIndex={-1}
      role="treeitem"
      aria-selected={isSelected}
      onClick={(event) => onSelectItem(rowIndex, row.item, event.shiftKey)}
      className={cn(optionRowClassName(isSelected, panelFocused), 'h-5 gap-1.5 pl-7 pr-2')}
      title={`${row.group.relativePath}:${row.item.line}:${row.item.column}`}
    >
      <span
        className="shrink-0 text-right text-2xs tabular-nums text-muted-foreground"
        style={{ minWidth: `${maxLineDigits}ch` }}
      >
        {row.item.line}
      </span>
      {renderHighlightedLine(row.item.lineText || `Line ${row.item.line}`, symbolName)}
    </button>
  )
}
