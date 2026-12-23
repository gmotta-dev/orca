import type { Translate } from '@/i18n/use-translate'
export type Label = (t: Translate) => string
export type Layout = Record<string, string | number>
export type Field = {
  key: string
  label: Label
  initial: number
  min: number
  max: number
  unit: string
  step: number
  color?: string
}
function numberField(
  key: string,
  label: Label,
  initial: number,
  min: number,
  max: number,
  unit = 'px',
  step = 1
): Field {
  return { key, label, initial, min, max, unit, step }
}
function color(key: string, label: Label, token = '--worktree-sidebar-foreground'): Field {
  return { ...numberField(key, label, 0, 0, 0, ''), color: token }
}
const opacity = (key: string, initial = 100) =>
  numberField(key, (t) => t('sidebarLayout.opacity', 'Opacity'), initial, 0, 100, '%')
const radius = (key: string) =>
  numberField(key, (t) => t('sidebarLayout.cornerRadius', 'Corner radius'), 32, 0, 32)
const textFields = (prefix: string, size: number, weight: number) => [
  numberField(
    `${prefix}-size`,
    (t) => t('sidebarLayout.fontSize', 'Font size'),
    size,
    10,
    18,
    'px',
    0.5
  ),
  numberField(
    `${prefix}-weight`,
    (t) => t('sidebarLayout.weight', 'Weight'),
    weight,
    300,
    800,
    '',
    100
  ),
  color(`${prefix}-color`, (t) => t('sidebarLayout.text', 'Text'))
]
const fill: Label = (t) => t('sidebarLayout.background', 'Background')
const border: Label = (t) => t('sidebarLayout.border', 'Border')
const padding: Label = (t) => t('sidebarLayout.horizontalPadding', 'Horizontal padding')
const header = ':is([data-custom-project-header],[data-custom-group-header])'
const card = '[data-worktree-card-custom]'
const cardFields = [
  numberField('row-height', (t) => t('sidebarLayout.minHeight', 'Min. height'), 30, 24, 60),
  numberField('row-pad', padding, 8, 2, 20),
  radius('row-radius'),
  color('row-bg', fill, '--worktree-sidebar'),
  opacity('row-opacity'),
  color('row-border', border, '--worktree-sidebar-border')
]
const childFields = (fields: Field[]) =>
  fields.map((field) => ({ ...field, key: `child-${field.key}` }))
const childCard = `[data-layout-child] ${card}`
const rootCard = `[data-layout-root] ${card}`
export const sections = {
  project: {
    label: (t) => t('sidebarLayout.projectCard', 'Project card'),
    selector: header,
    fields: [
      numberField('project-height', (t) => t('sidebarLayout.height', 'Height'), 36, 30, 64),
      numberField('project-pad', padding, 4, 2, 16),
      radius('project-radius'),
      color('project-bg', fill, '--popover'),
      opacity('project-opacity'),
      color('project-border', border, '--sidebar-border'),
      numberField('project-stroke', (t) => t('sidebarLayout.borderWidth', 'Border width'), 1, 0, 3),
      color(
        'project-hover',
        (t) => t('sidebarLayout.hoverBackground', 'Hover background'),
        '--worktree-sidebar-accent'
      )
    ]
  },
  mark: {
    label: (t) => t('sidebarLayout.projectIcon', 'Project icon'),
    selector: '.custom-project-mark',
    fields: [
      numberField('mark-size', (t) => t('sidebarLayout.circleSize', 'Circle size'), 28, 16, 48),
      numberField('glyph-size', (t) => t('sidebarLayout.iconSize', 'Icon size'), 16, 10, 36),
      color('mark-bg', fill, '--primary'),
      opacity('mark-opacity', 16)
    ]
  },
  title: {
    label: (t) => t('sidebarLayout.projectName', 'Project name'),
    selector: '[data-layout-title]',
    fields: textFields('title', 13, 600)
  },
  count: {
    label: (t) => t('sidebarLayout.projectCount', 'Project count'),
    selector: '[data-layout-count]',
    fields: [
      ...textFields('count', 12, 400),
      numberField('count-gap', (t) => t('sidebarLayout.gap', 'Gap'), 6, 0, 20)
    ]
  },
  row: {
    label: (t) => t('sidebarLayout.worktreeCard', 'Worktree card'),
    selector: rootCard,
    fields: cardFields
  },
  childRow: {
    label: (t) => t('sidebarLayout.childCard', 'Child worktree card'),
    selector: childCard,
    fields: childFields(cardFields)
  },
  name: {
    label: (t) => t('sidebarLayout.worktreeName', 'Worktree name'),
    selector: `${rootCard} [data-worktree-title-inline-rename]`,
    fields: textFields('name', 13, 400)
  },
  childName: {
    label: (t) => t('sidebarLayout.childName', 'Child worktree name'),
    selector: `${childCard} [data-worktree-title-inline-rename]`,
    fields: textFields('child-name', 13, 400)
  },
  focus: {
    label: (t) => t('sidebarLayout.focusPath', 'Selection highlights'),
    selector: '',
    fields: [
      color('active-project', (t) => t('sidebarLayout.activeProject', 'Active project')),
      opacity('active-project-opacity', 7),
      color('active-parent', (t) => t('sidebarLayout.activeParent', 'Parent worktree')),
      opacity('active-parent-opacity', 5)
    ]
  },
  dot: {
    label: (t) => t('sidebarLayout.statusDot', 'Status dot'),
    selector: `${card} [data-custom-status-dot]`,
    fields: [
      numberField('dot-size', (t) => t('sidebarLayout.diameter', 'Diameter'), 6, 4, 12),
      color('working', (t) => t('sidebarLayout.working', 'Working'), '--agent-working'),
      color(
        'needs',
        (t) => t('sidebarLayout.needsAttention', 'Needs attention'),
        '--agent-question'
      ),
      color('done', (t) => t('sidebarLayout.done', 'Done'), '--status-success'),
      color('idle', (t) => t('sidebarLayout.idle', 'Idle'), '--muted-foreground'),
      color('none', (t) => t('sidebarLayout.empty', 'Empty'), '--muted-foreground')
    ]
  },
  agents: {
    label: (t) => t('sidebarLayout.aiIcons', 'AI icons'),
    selector: '[data-custom-worktree-chat-icons]',
    fields: [
      numberField('agent-size', (t) => t('sidebarLayout.size', 'Size'), 14, 10, 24),
      numberField('agent-gap', (t) => t('sidebarLayout.gap', 'Gap'), 5, 0, 16)
    ]
  },
  tree: {
    label: (t) => t('sidebarLayout.branchLines', 'Branch lines'),
    selector: '[data-custom-project-tree-row]',
    fields: [
      color('branch-color', (t) => t('sidebarLayout.lineColor', 'Line color')),
      opacity('branch-opacity', 26),
      numberField('branch-width', (t) => t('sidebarLayout.thickness', 'Thickness'), 1, 0, 3),
      numberField('curve', (t) => t('sidebarLayout.curve', 'Curve'), 6, 0, 12),
      numberField('indent', (t) => t('sidebarLayout.childIndent', 'Child indent'), 27, 18, 48)
    ]
  },
  spacing: {
    label: (t) => t('sidebarLayout.spacing', 'Spacing'),
    selector: '[data-worktree-custom-style]',
    fields: [
      numberField(
        'project-gap',
        (t) => t('sidebarLayout.beforeProject', 'Before project'),
        15,
        0,
        32
      ),
      numberField('first-gap', (t) => t('sidebarLayout.firstWorktree', 'First worktree'), 7, 0, 32),
      numberField(
        'row-gap',
        (t) => t('sidebarLayout.betweenWorktrees', 'Between worktrees'),
        4,
        0,
        24
      ),
      numberField('child-gap', (t) => t('sidebarLayout.firstChild', 'First child'), 4, 0, 24)
    ]
  }
} satisfies Record<string, { label: Label; selector: string; fields: Field[] }>
export type Section = keyof typeof sections
export const sectionKeys = Object.keys(sections).filter((key): key is Section =>
  Object.hasOwn(sections, key)
)
function stateFields(prefix: string, alpha: number) {
  return [
    color(
      `${prefix}-bg`,
      fill,
      prefix === 'hover' ? '--worktree-sidebar-accent' : '--worktree-sidebar-foreground'
    ),
    opacity(`${prefix}-opacity`, alpha),
    color(`${prefix}-border`, border, '--worktree-sidebar-border'),
    color(`${prefix}-text`, (t) => t('sidebarLayout.text', 'Text'))
  ]
}
export const rowStates = {
  normal: sections.row.fields,
  hover: stateFields('hover', 100),
  selected: stateFields('selected', 9)
}
export const childStates = {
  normal: sections.childRow.fields,
  hover: childFields(rowStates.hover),
  selected: childFields(rowStates.selected)
}
export type RowState = keyof typeof rowStates
const allFields = [
  ...Object.values(sections).flatMap((section) => section.fields),
  ...rowStates.hover,
  ...rowStates.selected,
  ...childStates.hover,
  ...childStates.selected
]
const byKey = new Map(allFields.map((field) => [field.key, field]))

export function parseLayout(input: unknown): Layout {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid layout')
  }
  const result: Layout = {}
  for (const [key, value] of Object.entries(input)) {
    const field = byKey.get(key)
    if (!field) {
      throw new Error('Unknown property')
    }
    if (field.color && typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      result[key] = value
    } else if (
      !field.color &&
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= field.min &&
      value <= field.max &&
      Number.isInteger(value / field.step)
    ) {
      result[key] = value
    } else {
      throw new Error('Invalid property')
    }
  }
  return result
}
export function layoutVariables(layout: Layout) {
  const vars: Record<string, string> = {}
  for (const [key, value] of Object.entries(layout)) {
    const field = byKey.get(key)
    if (field) {
      vars[`--sl-${key}`] = `${value}${field.color ? '' : field.unit}`
    }
  }
  return vars
}
export function layoutSizes(layout: Layout) {
  const size = (key: string) => Number(layout[key] ?? byKey.get(key)?.initial)
  return {
    header: size('project-height'),
    before: size('project-gap'),
    first: size('first-gap'),
    row: size('row-height'),
    childHeight: size('child-row-height'),
    childPad: size('child-row-pad'),
    gap: size('row-gap'),
    child: size('child-gap'),
    indent: size('indent'),
    pad: size('row-pad'),
    dot: size('dot-size'),
    mark: Math.min(size('mark-size'), size('project-height') - 2),
    projectPad: size('project-pad')
  }
}
export type LayoutSizes = ReturnType<typeof layoutSizes>
